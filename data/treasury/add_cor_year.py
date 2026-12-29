#!/usr/bin/env python3
"""
Add or replace one year in cor_data.csv from a wide CSV of the Cash
Operations Report (COR), for years the Treasury has published only as a PDF.

The input has one row per report line, in report order:
  category, subcategory, line_item, Jan ... Dec, Total

Every row must add up to its printed total, and the parent rows must equal
the sum of their parts, so a mistyped figure stops the import.

Run:
  python3 add_cor_year.py COR-Summary_Monthly_2025.csv 2025
  python3 create_alltime_aggregates.py
"""

import csv
import re
import shutil
import sys
from pathlib import Path

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
          "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
FIELDS = ["year", "month", "category", "subcategory", "line_item", "value"]
# The report rounds each figure to the nearest million.
ROUNDING = 7


def strip_footnotes(label):
    """'Fees and Charges*' and 'Fees and Charges' are the same line item."""
    return re.sub(r"\s*\*+$", "", label)


def check(rows):
    """Raise if the figures do not add up."""
    def compare(name, found, expected):
        for column, a, b in zip(MONTHS + ["Total"], found, expected):
            if abs(a - b) > ROUNDING:
                raise ValueError(f"{name}, {column}: parts add up to {a}, report says {b}")

    def total(keys):
        return [sum(column) for column in zip(*(rows[key] for key in keys))]

    for key, values in rows.items():
        compare(key, [sum(values[:12])], [values[12]])

    for key, values in rows.items():
        category, subcategory, line_item = key
        if line_item or category == "Financing" and subcategory:
            continue
        # Skip "BIR - Tax Expenditures" and the like, which are part of BIR.
        parts = [k for k in rows if k[0] == category and k != key and " - " not in k[2]
                 and (k[1] == subcategory if subcategory
                      else bool(k[1]) != bool(k[2]))]
        if parts:
            compare(key, total(parts), values)

    for side in ("External", "Domestic"):
        parent = ("Financing", f"{side} (Net)", "")
        gross = rows[(*parent[:2], f"{side} (Gross)")]
        paid = rows[(*parent[:2], "Less: Amortization")]
        compare(parent, [a - b for a, b in zip(gross, paid)], rows[parent])

    revenues, expenditures, surplus, financing, cash = (
        rows[(name, "", "")] for name in
        ("Revenues", "Expenditures", "Surplus/Deficit", "Financing", "Budgetary Change-In-Cash"))
    compare("Surplus/Deficit", [a - b for a, b in zip(revenues, expenditures)], surplus)
    compare("Budgetary Change-In-Cash", [a + b for a, b in zip(surplus, financing)], cash)


def main():
    if len(sys.argv) != 3:
        sys.exit("Usage: python3 add_cor_year.py INPUT.csv YEAR")
    source, year = Path(sys.argv[1]), sys.argv[2]
    here = Path(__file__).resolve().parent
    data_csv = here / "cor_data.csv"
    public_csv = here.parents[1] / "public" / "data" / "treasury" / "cor_data.csv"

    with open(source, newline="", encoding="utf-8") as f:
        rows = {
            (r["category"], r["subcategory"], strip_footnotes(r["line_item"])):
                [int(r[column]) for column in MONTHS + ["Total"]]
            for r in csv.DictReader(f)
        }
    check(rows)

    new = [dict(zip(FIELDS, (year, month, *key, values[i])))
           for key, values in rows.items() for i, month in enumerate(MONTHS)]
    with open(data_csv, newline="", encoding="utf-8") as f:
        kept = [r for r in csv.DictReader(f) if r["year"] != year]
    for row in kept:
        row["line_item"] = strip_footnotes(row["line_item"])

    # Newest year first, with the rows of each year in report order.
    merged = sorted(kept + new, key=lambda r: -int(r["year"]))
    with open(data_csv, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(merged)
    shutil.copyfile(data_csv, public_csv)
    print(f"Added {len(new)} rows for {year}; {len(merged)} rows in {data_csv.name}")


if __name__ == "__main__":
    main()
