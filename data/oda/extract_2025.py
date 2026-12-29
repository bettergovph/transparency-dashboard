#!/usr/bin/env python3
"""
Extract the 2025 loan list from the annexes of the ODA Portfolio Review.

This script creates loans_2025.csv from Annexes 3-A and 3-B, with descriptions and sectors from Annex 2-A,
and compares it with the count and total printed in the report. Run build_loans.py next.

Usage:
    python extract_2025.py
    python extract_2025.py --source-dir reports --work-dir work --output-file loans_2025.csv
"""

import argparse
import csv
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Tuple

import pdfplumber

from extract_annexes import clean, find_annex

YEAR = 2025
REPORT_COUNT, REPORT_TOTAL = 112, 39708.79

# Annex 3-B: the text of adjacent cells overlaps for these loans, so the title and partner are retyped from the page.
OVERLAPPING_ROWS = {
    'L0740A': ('Facility for Accelerating Studies for Infrastructure Project', 'AIIB'),
    'PHL-27': ('Laguna Lakeshore Road Network Project, Phase I, Stage 1', 'Korea'),
}
# Annex 2-A: table detection misses these loans. Sector and grant element are read from the page text.
MISSED_ROWS = {'L0740A': ('INFRA', 40.16), 'PH-P284': ('INFRA', 69.41)}

PARTNERS = {'GOJ-JICA': 'Japan (JICA)', 'WB': 'World Bank'}
REGIONS = 'NCR CAR NIR I II III IV-A IV-B V VI VII VIII IX X XI XII XIII BARMM'.split()


def read_rows(file: Path, width: int) -> Iterator[Tuple[int, List[str]]]:
    """Yield the page number and cells of each numbered row in an annex."""
    with pdfplumber.open(file) as pdf:
        for number, page in enumerate(pdf.pages, 1):
            for table in page.extract_tables():
                for cells in table:
                    row = [clean(cell) for cell in cells]
                    if not row[0].isdigit():
                        continue
                    if len(row) != width:
                        print(f"✗ {file.name}, page {number}: expected {width} columns, found {len(row)}")
                        sys.exit(1)
                    yield number, row


def parse_number(text: str) -> Optional[float]:
    return float(text.replace(',', '')) if re.fullmatch(r'[\d,]*\.?\d+', text) else None


def parse_date(text: str) -> Optional[str]:
    """Convert a printed date to YYYY-MM-DD, or None if it is not a date."""
    for date_format in ('%d-%b-%y', '%d-%b-%Y'):
        try:
            return datetime.strptime(text, date_format).date().isoformat()
        except ValueError:
            pass
    return None


def parse_regions(text: str) -> str:
    """Convert a printed list of regions to codes separated by semicolons."""
    if re.search(r'nationwide|all regions', text, re.I):
        exception = re.search(r'\bexcept\b(.*)', text, re.I)
        if not exception:
            return 'Nationwide'
        left_out = parse_regions(exception[1]).split(';')
        return ';'.join(region for region in REGIONS if region not in left_out)
    text = re.sub(r'-\s+', '-', re.sub('CARAGA', 'XIII', text, flags=re.I))
    text = text.replace('BARM M', 'BARMM').replace('CA R', 'CAR')
    parts = [part.strip() for part in re.split(r'[,;]|\band\b', text)]
    return ';'.join(dict.fromkeys(part for part in parts if part))


def parse_sector(text: str) -> str:
    """Return the abbreviation of a sector: "Infrastructure (INFRA)" is "INFRA"."""
    match = re.search(r'\(([^)]*)\)', text)
    return match[1].replace(' ', '') if match else text


def read_descriptions(file: Path) -> Dict[str, Dict[str, Any]]:
    """Read the description, sector and grant element of each loan from Annex 2-A."""
    details = {}
    for _, row in read_rows(file, 15):
        grant_element = parse_number(row[12])
        details[row[1]] = {
            'description': row[3],
            'sector': parse_sector(row[5]),
            'grant_element_pct': grant_element,
            'grant_element_note': row[12] if grant_element is None else None,
        }
    for loan_id, (sector, grant_element) in MISSED_ROWS.items():
        details.setdefault(loan_id, {'sector': sector, 'grant_element_pct': grant_element})
    return details


def read_loans(file: Path, annex: str, loan_type: str, details: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Read the loans of Annex 3-A or 3-B."""
    loans = []
    for page, row in read_rows(file, 21):
        loan_id = row[1]
        title, partner = OVERLAPPING_ROWS.get(loan_id, (row[2], row[3]))
        detail = details.get(loan_id, {})
        loans.append({
            'id': f'{YEAR}-{loan_id}',
            'report_year': YEAR,
            'loan_id': loan_id,
            'title': title,
            'description': detail.get('description'),
            'loan_type': loan_type,
            'status': row[20],
            'development_partner': PARTNERS.get(partner, partner),
            'partner_type': row[4],
            'main_agency': row[5],
            'implementing_agencies': row[6],
            'sector': detail.get('sector'),
            'regions': parse_regions(row[7]),
            'regions_raw': row[7],
            'signing_date': parse_date(row[8]),
            'effectivity_date': parse_date(row[9]),
            'original_closing_date': parse_date(row[10]),
            'revised_closing_date': parse_date(row[11]),
            'latest_closing_date': parse_date(row[12]),
            'net_commitment_usd_m': parse_number(row[13]),
            'target_disbursement_usd_m': parse_number(row[14]),
            'actual_disbursement_usd_m': parse_number(row[15]),
            'disbursement_rate_pct': parse_number(row[16]),
            'cumulative_availment_usd_m': parse_number(row[17]),
            'utilization_rate_pct': parse_number(row[18]),
            'time_elapsed_pct': parse_number(row[19]),
            'grant_element_pct': detail.get('grant_element_pct'),
            'grant_element_note': detail.get('grant_element_note'),
            'source': f'CY{YEAR} Annex {annex}',
            'source_page': page,
        })
    return loans


def main():
    parser = argparse.ArgumentParser(description=f'Extract the {YEAR} loan list from the ODA Portfolio Review')
    parser.add_argument(
        '--source-dir',
        default='reports',
        help='Folder with one folder of reports per year (default: reports)'
    )
    parser.add_argument(
        '--work-dir',
        default='work',
        help='Folder to unpack the annexes in (default: work)'
    )
    parser.add_argument(
        '--output-file',
        default=f'loans_{YEAR}.csv',
        help=f'Output CSV file (default: loans_{YEAR}.csv)'
    )
    args = parser.parse_args()

    # Resolve paths
    script_dir = Path(__file__).parent
    source_dir = script_dir / args.source_dir
    work_dir = script_dir / args.work_dir
    output_file = script_dir / args.output_file

    print(f"Extracting the {YEAR} loan list...")
    details = read_descriptions(find_annex(source_dir, work_dir, YEAR, '2-A'))
    loans = []
    for annex, loan_type in (('3-A', 'program'), ('3-B', 'project')):
        loans += read_loans(find_annex(source_dir, work_dir, YEAR, annex), annex, loan_type, details)

    total = sum(loan['net_commitment_usd_m'] or 0 for loan in loans)
    matches = len(loans) == REPORT_COUNT and abs(total - REPORT_TOTAL) < 0.05
    print(f"  {'✓' if matches else '⚠'} {len(loans)} of {REPORT_COUNT} loans, US${total:,.2f} of {REPORT_TOTAL:,.2f} million")

    with open(output_file, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, loans[0].keys())
        writer.writeheader()
        writer.writerows(loans)
    print(f"✓ Saved {output_file}")


if __name__ == '__main__':
    main()
