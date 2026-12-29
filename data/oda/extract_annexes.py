#!/usr/bin/env python3
"""
Extract the lists of active loans from the annexes of the ODA Portfolio Reviews, 2006 to 2024.

This script creates annexes.json in the work folder, with two parts:
- loans: rows of the yearly loan lists, as printed
- financials: loan IDs and released amounts from Annexes 3-A and 3-B of 2023 and 2024

The source folder holds one folder per report year. Needs pdfplumber, openpyxl and pdftotext (poppler-utils).
Run build_loans.py next. The 2025 list has its own script, extract_2025.py.

Usage:
    python extract_annexes.py
    python extract_annexes.py --source-dir reports --work-dir work
"""

import argparse
import json
import logging
import re
import subprocess
import sys
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, NamedTuple, Optional, Tuple

import openpyxl
import pdfplumber

Row = Dict[str, Any]


class Line(NamedTuple):
    """A line of text and the height of its middle, in points from the top of the page."""
    top: float
    text: str


# The loan list of each report. Reports from 2023 on come as one ZIP file of annexes.
LIST_FILES = {
    2006: 'Annex-1-B*', 2007: 'Annex-1-B*', 2008: 'Annex-1-B*', 2009: 'Annex-1-B*', 2010: 'Annex-3-A*',
    2011: 'Annex-3-A*', 2012: 'Annex-2-A*', 2013: 'Annex-2-C*', 2014: 'Annex-2-C*', 2015: '*Annexes.pdf',
    2019: 'Annex-2-F*', 2020: 'Annex-2-F*', 2021: 'Annex-2-G*', 2022: 'Annex-2-A*',
}
YEARS = [*LIST_FILES, 2023, 2024]

# Left edge of each column, in points, for lists without cell borders. Unused columns mark where the others end.
COLUMN_EDGES = {
    2006: {'id': 0, 'title': 92, 'partner': 345, 'agency': 390, 'effective': 455, 'closing': 508,
           'revised_closing': 556, 'amount': 603, 'cancelled': 645, 'net': 705},
    2007: {'id': 0, 'title': 102, 'partner': 327, 'agency': 370, 'effective': 440, 'closing': 488,
           'revised_closing': 531, 'amount': 575, 'cancelled': 640, 'net': 685},
    2008: {'id': 0, 'title': 66, 'partner': 305, 'agency': 355, 'effective': 402, 'closing': 456,
           'revised_closing': 506, 'amount': 565, 'cancelled': 615, 'net': 675},
    2009: {'id': 0, 'title': 80, 'partner': 305, 'agency': 355, 'effective': 405, 'closing': 465,
           'revised_closing': 530, 'amount': 590, 'cancelled': 645, 'net': 698},
    2010: {'number': 0, 'id': 55.5, 'title': 91, 'partner': 325, 'agency': 374, 'signed': 412, 'effective': 460,
           'closing': 508, 'revised_closing': 555, 'amount': 602, 'cancelled': 655, 'net': 705},
    2011: {'number': 0, 'id': 57, 'title': 99, 'agency': 338, 'signed': 378, 'effective': 429, 'closing': 481,
           'revised_closing': 532, 'amount': 583, 'cancelled': 645, 'net': 690},
    2020: {'number': 0, 'id': 106, 'title': 196, 'signed': 396, 'effective': 492, 'closing': 592,
           'revised_closing': 692, 'net': 800},
    2021: {'number': 0, 'id': 74, 'title': 138, 'agency': 285, 'regions': 345, 'signed': 425, 'effective': 495,
           'closing': 565, 'revised_closing': 640, 'net': 715},
    2022: {'number': 0, 'id': 44, 'title': 80, 'description': 212, 'covid': 438, 'agency': 462, 'regions': 541,
           'signed': 602, 'effective': 657, 'closing': 713, 'net': 770},
    2023: {'id': 0, 'title': 60, 'description': 127, 'agency': 358, 'regions': 408, 'signed': 464, 'effective': 510,
           'closing': 556, 'revised_closing': 600, 'net': 645, 'status': 698},
    2024: {'number': 0, 'title': 31, 'description': 132, 'agency': 308, 'regions': 364, 'signed': 410,
           'effective': 465, 'closing': 526, 'revised_closing': 582, 'latest_closing': 636, 'grant_element': 688,
           'net': 716, 'status': 768},
}
UNUSED_COLUMNS = {'number', 'amount', 'cancelled', 'covid', 'latest_closing', 'grant_element'}

# Columns of the lists that have cell borders or are Excel files.
TABLE_COLUMNS = ['id', 'title', 'partner', 'agency', 'net', 'signed', 'effective', 'closing', 'revised_closing']

# Lines that head a group of loans: a partner, a loan type or a status, often with a subtotal.
HEADING = re.compile(
    r'^(?:\d+\s+)?('
    r'total|grand total|adb|asian development bank|goj-jbic|goj-jica|jica|japan|goj|wb|world bank|'
    r'others?(?: sources)?|china(?:-exim)?|france(?: ?\(afd\))?|italy|korea(?: ?\(kexim-edcf\))?|austria|aiib|'
    r'asian infrastructure investment bank|ifad|international fund for agricultural development|ofid|'
    r'opec fund for international development|prog ?ram(?: loans?)?|project(?: loans?)?|closed|ongoing|'
    r'newly[- ]?(?:signed|effective)|fully-? ?availed|cancelled'
    r')(?:\s+[\d,.()\- ]+)?$', re.I)
COLUMN_TITLE = re.compile(r'\b(Date|date|USD\)|\(US\$M\)|Closing|Commitment|Title|title|Amount|Element|Status)\b'
                          r'|USD|coverage|Coverage')
AMOUNT = re.compile(r'^\(?[\d,]*\.?\d+\)?$')


def clean(text: Any) -> str:
    """Collapse whitespace."""
    return re.sub(r'\s+', ' ', str(text or '')).strip()


def find_annex(source_dir: Path, work_dir: Path, year: int, annex: str = '2-A') -> Path:
    """Return the file of an annex, unpacking the report's ZIP file into the work folder if it has one."""
    if year in LIST_FILES:
        pattern, folder = LIST_FILES[year], source_dir / str(year)
        files = folder.glob(pattern)
    else:
        pattern, folder = f'Annex {annex}*.pdf', work_dir / f'annexes-{year}'
        if not folder.exists():
            archive = next((source_dir / str(year)).glob('*ANNEXES.zip'), None)
            if archive:
                zipfile.ZipFile(archive).extractall(folder)
        files = (file for file in folder.rglob(pattern) if '__MACOSX' not in file.parts)
    file = next(files, None)
    if not file:
        print(f"✗ File not found: {pattern} for {year} in {source_dir}")
        sys.exit(1)
    return file


# --- Lists without cell borders ---------------------------------------------

def middle(char: Row) -> float:
    return (char['top'] + char['bottom']) / 2


def read_lines(chars: List[Row]) -> List[Line]:
    """Cluster characters into lines of text, from top to bottom."""
    clusters: List[List[Row]] = []
    for char in sorted(chars, key=middle):
        if not clusters or middle(char) - middle(clusters[-1][0]) > max(1.8, char['size'] * 0.35):
            clusters.append([])
        clusters[-1].append(char)

    lines = []
    for cluster in clusters:
        cluster.sort(key=lambda char: char['x0'])
        text, right = '', None
        for char in cluster:
            if right is not None and char['x0'] - right > char['size'] * 0.13:
                text += ' '
            text += char['text']
            right = char['x1']
        lines.append(Line(sum(map(middle, cluster)) / len(cluster), clean(text)))
    return lines


def find_bands(page: Any, year: int) -> List[Tuple[float, float]]:
    """Split a page at its horizontal rules. Lists before 2020 have none, so the page is one band."""
    edges = {0, page.height}
    if year >= 2020:
        for shape in page.rects + page.lines:
            if shape['width'] > 100:
                edges |= {shape['top'], shape['bottom']}
    kept: List[float] = []
    for edge in sorted(edges):
        if not kept or edge - kept[-1] > 3:
            kept.append(edge)
    return list(zip(kept, kept[1:]))


def apply_heading(context: Row, heading: str) -> None:
    """Update the partner, loan type and status that apply to the rows below a heading."""
    if 'total' in heading:
        return
    if re.match('closed|ongoing|newly|fully|cancelled', heading):
        context['status_heading'] = heading
        return
    context.pop('status_heading', None)
    if re.match('prog ?ram', heading):
        context['kind'] = 'Program'
    elif heading.startswith('project'):
        context['kind'] = 'Project'
    else:
        context['partner_heading'] = heading


def find_rows(band: Dict[str, List[Line]]) -> List[float]:
    """Return the height of each loan in a band: an amount with a date, or an agency and an ID, beside it."""
    def beside(column: str, top: float) -> bool:
        return any(abs(line.top - top) < 6 for line in band.get(column, []))

    tops = []
    for top, text in band['net']:
        text = text.replace(' ', '')
        if (AMOUNT.match(text) or text == '-') and (
                beside('signed', top) or beside('effective', top) or beside('closing', top)
                or beside('agency', top) and beside('id', top)):
            tops.append(top)
    return tops


def nearest(tops: List[float], top: float, choices: Optional[List[int]] = None) -> int:
    """Return the index of the row nearest to a line."""
    return min(range(len(tops)) if choices is None else choices, key=lambda i: abs(tops[i] - top))


def find_title_row(tops: List[float], titles: List[Line], top: float) -> int:
    """Return the row that a line of a wrapped title belongs to, where titles are not aligned with their rows."""
    row = nearest(tops, top)
    if abs(tops[row] - top) <= 3:
        return row
    titled = [any(abs(line.top - row_top) < 3 for line in titles) for row_top in tops]
    untitled = [i for i in range(len(tops)) if not titled[i]]
    close = [i for i in untitled if abs(tops[i] - top) < 8]
    if close:
        return nearest(tops, top, close)
    if titled[row]:
        above = [i for i in range(len(tops)) if tops[i] < top]
        if above and titled[above[-1]]:
            return above[-1]
        if untitled:
            return nearest(tops, top, untitled)
    return row


def is_stray(column: str, distance: float) -> bool:
    """Tell whether a line is too far from any row to belong to it, in lists without rules between rows."""
    return distance > {'id': 4, 'number': 4, 'title': 12}.get(column, 5.5)


def add_text(row: Row, column: str, text: str) -> None:
    row[column] = f"{row.get(column, '')} {text}".strip()


def continue_row(row: Row, band: Dict[str, List[Line]]) -> None:
    """Add a band without an amount to the loan above it, which continues from the previous page."""
    text = ' '.join(line.text for column in ('number', 'id', 'title') for line in band.get(column, []))
    if not band.get('description') and len(text) < 60 and not re.match('Annex|Page|CY ', text):
        return  # a heading
    for column in ('title', 'description', 'regions', 'agency', 'id'):
        for line in band.get(column, []):
            if not re.match(r'Page \d|Annex', line.text):
                add_text(row, column, line.text)


def read_band(year: int, band: Dict[str, List[Line]], tops: List[float]) -> List[Row]:
    """Assign each line of a band to its loan."""
    rows: List[Row] = [{'top': top} for top in tops]
    for column, lines in band.items():
        for line in lines:
            if column == 'title' and year in (2006, 2007, 2009, 2011):
                i = find_title_row(tops, lines, line.top)
            else:
                i = nearest(tops, line.top)
            if year < 2020 and is_stray(column, abs(tops[i] - line.top)):
                continue
            add_text(rows[i], column, line.text.replace(' ', '') if column == 'net' else line.text)
    return [row for row in rows if row.get('agency') or row.get('id')]


def read_page(page: Any, year: int, rows: List[Row], context: Row) -> None:
    """Add the loans of a page to rows. The context holds the headings that apply from the previous page."""
    chars = [char for char in page.chars if char['text'].strip()]
    headings = []
    for line in read_lines(chars):
        match = HEADING.match(line.text)
        if match:
            headings.append(Line(line.top, match[1].lower()))
            chars = [char for char in chars if abs(middle(char) - line.top) > 1.7]

    edges = COLUMN_EDGES[year]
    by_column: Dict[str, List[Row]] = {column: [] for column in edges}
    for char in chars:
        by_column[[column for column in edges if edges[column] <= char['x0'] + 0.5][-1]].append(char)
    lines = {column: read_lines(column_chars) for column, column_chars in by_column.items()}

    # The table starts below the last column title in the top third of the page.
    start = 2 + max((line.top for column in lines if column not in ('title', 'description', 'regions')
                     for line in lines[column]
                     if line.top < page.height * 0.36 and COLUMN_TITLE.search(line.text)), default=0)
    page_rows = []
    for upper, lower in find_bands(page, year):
        band = {column: [line for line in lines[column] if max(upper, start) <= line.top < lower] for column in lines}
        tops = find_rows(band)
        if tops:
            page_rows += read_band(year, band, tops)
        elif year >= 2020 and rows + page_rows:
            continue_row((rows + page_rows)[-1], band)

    for row in page_rows:
        top = row.pop('top')
        row_context = dict(context)
        for heading in headings:
            if heading.top < top:
                apply_heading(row_context, heading.text)
        row.update(row_context)
    for heading in headings:
        apply_heading(context, heading.text)
    rows += page_rows


def read_columns(file: Path, year: int) -> List[Row]:
    """Read a PDF list by the position of its text."""
    rows: List[Row] = []
    context: Row = {}
    with pdfplumber.open(file) as pdf:
        for page in pdf.pages:
            read_page(page, year, rows, context)
    return [{column: value for column, value in row.items() if column not in UNUSED_COLUMNS} for row in rows]


# --- Lists with cell borders, and Excel files -------------------------------

def read_tables(file: Path, year: int) -> List[Row]:
    """Read a PDF list by its cell borders."""
    columns = ['number', *TABLE_COLUMNS] if year == 2019 else TABLE_COLUMNS
    rows = []
    with pdfplumber.open(file) as pdf:
        # The 2015 file holds all annexes. The list of active loans is on pages 6 to 10.
        for page in pdf.pages[5:10] if year == 2015 else pdf.pages:
            for table in page.extract_tables():
                if len(table[0]) != len(columns):
                    continue
                for cells in table:
                    row = dict(zip(columns, map(clean, cells)))
                    row.pop('number', None)
                    if (re.fullmatch(r'[\d,.]+', row['net'].replace(' ', ''))
                            and row['title'] and (row['id'] or row['partner'])):
                        rows.append(row)
    return rows


def read_workbook(file: Path) -> List[Row]:
    """Read an Excel list."""
    rows = []
    for values in openpyxl.load_workbook(file, data_only=True).active.iter_rows(max_col=9, values_only=True):
        row = dict(zip(TABLE_COLUMNS, (value.strftime('%Y-%m-%d') if isinstance(value, datetime) else clean(value)
                                       for value in values)))
        if isinstance(values[4], (int, float)) and row['title'] and row['partner']:
            rows.append(row)
    return rows


# --- Annexes 3-A and 3-B ----------------------------------------------------

def read_financials(file: Path) -> List[Row]:
    """Read the loan ID and title, partner, signing date and closing amounts of each line."""
    text = subprocess.run(['pdftotext', '-layout', file, '-'], capture_output=True, text=True, check=True).stdout
    rows = []
    for line in text.splitlines():
        match = re.match(r'\s*\d{1,3}\s+(\S.*?)\s+(\S+)\s+(?:Multilateral|Bilateral)\s+(.*)$', line)
        if not match:
            continue
        loan, partner, rest = match.groups()
        dates = list(re.finditer(r'\d{1,2}-[A-Z][a-z]{2}-\d\d|N/A|TBD', rest))
        amounts = re.findall(r'-?\d[\d,]* ?\d*\.?\d*(?=\s|$|%)', rest[dates[-1].end():])
        rows.append({
            'loan': loan,
            'partner': partner,
            'signed': dates[0].group(),
            'amounts': [float(amount.replace(',', '').replace(' ', '')) for amount in amounts],
        })
    return rows


def read_list(file: Path, year: int) -> List[Row]:
    """Read the loan list of a year and convert its net commitments to numbers."""
    if year in COLUMN_EDGES:
        rows = read_columns(file, year)
    elif year in (2013, 2014):
        rows = read_workbook(file)
    else:
        rows = read_tables(file, year)
    for row in rows:
        row['net'] = float(re.sub(r'[,() ]', '', row['net']).replace('-', '0'))
    print(f"  ✓ {year}: {len(rows)} loans, {sum(row['net'] for row in rows):,.2f}")
    return rows


def main():
    parser = argparse.ArgumentParser(description='Extract the loan lists from the ODA Portfolio Reviews')
    parser.add_argument(
        '--source-dir',
        default='reports',
        help='Folder with one folder of reports per year (default: reports)'
    )
    parser.add_argument(
        '--work-dir',
        default='work',
        help='Output folder, also used to unpack annexes (default: work)'
    )
    args = parser.parse_args()

    # Resolve paths
    script_dir = Path(__file__).parent
    source_dir = script_dir / args.source_dir
    work_dir = script_dir / args.work_dir
    if not source_dir.exists():
        print(f"✗ Folder not found: {source_dir}")
        sys.exit(1)
    work_dir.mkdir(parents=True, exist_ok=True)
    logging.getLogger('pdfminer').setLevel(logging.ERROR)

    print("Extracting loan lists (net commitment in USD millions)...")
    annexes = {
        'loans': {year: read_list(find_annex(source_dir, work_dir, year), year) for year in YEARS},
        'financials': {year: [row for annex in ('3-A', '3-B')
                              for row in read_financials(find_annex(source_dir, work_dir, year, annex))]
                       for year in (2023, 2024)},
    }
    output = work_dir / 'annexes.json'
    output.write_text(json.dumps(annexes, ensure_ascii=False), encoding='utf-8')
    print(f"✓ Saved {output}")


if __name__ == '__main__':
    main()
