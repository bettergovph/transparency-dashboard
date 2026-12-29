#!/usr/bin/env python3
"""
Clean the extracted ODA loan lists and write the JSON files behind /loans.

This script creates:
- loans.json: one row per loan per yearly list
- descriptions.json: project descriptions
- aggregates/yearly_totals.json: loan count and net commitment stated in each report

Run extract_annexes.py first. README.md lists what is corrected and what the source does not say.

Usage:
    python build_loans.py
    python build_loans.py --work-dir work --loans-2025 loans_2025.csv --output-dir ../../public/data/oda
"""

import argparse
import csv
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Dict, List, Optional

Loan = Dict[str, Any]

# Columns of loans.json, in order.
FIELDS = [
    'year', 'loan_id', 'key', 'title', 'project', 'partner', 'agency', 'kind', 'status', 'regions', 'sector',
    'signed', 'effective', 'closing', 'revised_closing', 'net', 'availed',
]

# Loan count and net commitment (USD millions) as stated in each report.
REPORT_TOTALS = {
    2001: (202, 13200), 2002: (204, 11900), 2003: (189, 10900), 2004: (177, 10700), 2005: (162, 10200),
    2006: (141, 9506.27), 2007: (130, 9746.49), 2008: (119, 10036.89), 2009: (106, 9637.21), 2010: (93, 10062.76),
    2011: (80, 8600), 2012: (80, 8821), 2013: (77, 9089.02), 2014: (76, 11181.54), 2015: (73, 12660),
    2016: (66, 12210), 2017: (70, 12300), 2018: (76, 14460), 2019: (84, 19980), 2020: (106, 29000),
    2021: (107, 30150), 2022: (106, 30202.54), 2023: (113, 35070), 2024: (111, 37220), 2025: (112, 39710),
}

DATE_FORMATS = ('%d-%b-%y', '%d-%b-%Y', '%m/%d/%Y', '%Y-%m-%d')

# Development partners, by a pattern in the partner column.
MULTILATERAL_PARTNERS = [
    ('adb|asian dev', 'ADB'), ('aiib|asian infra', 'AIIB'), ('goj|jica|japan|jbic|jexim', 'Japan'),
    ('^wb|world bank|ibrd', 'World Bank'),
]
OTHER_PARTNERS = [
    ('china|chn', 'China'), ('france|rench|afd|bnp|natixis', 'France'), ('korea|edcf|kexim', 'Korea'),
    ('ifad|international fund', 'IFAD'), ('opec|ofid', 'OFID'), ('germany|kfw|bmz', 'Germany'), ('ital', 'Italy'),
    ('austria', 'Austria'), ('spain', 'Spain'), ('netherl', 'Netherlands'), ('kuwait|kfaed', 'Kuwait'),
    ('saudi|sfd', 'Saudi Arabia'), ('ndf|nordic', 'NDF'), ('finland', 'Finland'), ('belgi', 'Belgium'),
    ('sida|swed', 'Sweden'), ('uk|united k', 'United Kingdom'), ('denmark', 'Denmark'), ('australia', 'Australia'),
    ('ctf|clean tech', 'Clean Technology Fund'),
]
# Partners by the form of the loan ID, for lists that do not name the partner.
PARTNERS_BY_LOAN_ID = OTHER_PARTNERS + [
    ('^jexim', 'Japan'), (r'^phl-?\d', 'Korea'), (r'^chi-?\d', 'China'), ('^(1224|1225|1446)p', 'OFID'),
    (r'^((a|ai|bmz|kfw)-?\d|200[67])', 'Germany'), ('^ph2003', 'Netherlands'), ('^(749|767)', 'IFAD'),
]

# Loan IDs that one yearly list prints cut off or mistyped.
LOAN_ID_FIXES = {
    (2010, 'A-2001659'): 'A-200165951',
    (2010, 'A-2005658'): 'A-200565887',
    (2010, 'A-2006651'): 'A-200665109',
    (2010, 'AI-2001 65'): 'AI-2001 65 951',
    (2010, 'BMZ-20016'): 'BMZ-200165960',
    (2010, 'France B15'): 'France B150A',
    (2010, 'PH2003090'): 'PH20030908',
    (2011, 'A-2006651'): 'A-200665109',
    (2011, 'PH2003090'): 'PH20030908',
    (2019, '90220-PH'): '9022-PH',
    (2022, 'PHL-'): 'PHL-21',
}

# One loan that the lists print under two IDs. Partner, signing or effectivity date and amount agree.
SAME_LOAN_KEYS = {
    'a-2005658': 'a-200565887',
    'a-200196951': 'a-200165951',
    'a-2007': 'a-200665109',
    'ai-200165': 'ai-200165951',
    'franceb150a1': 'franceb150a',
    'g1-g3219588-1': 'g1-g3219588',
    'korea-01': 'phl-8',
    'ofid-0000': 'ofid-1225',
    'saudi-1-43': 'saudi-1-433',
}

# Titles that the PDF text garbles, by loan ID, with the lists they apply to.
SPOTS_TITLE = 'Solar Power Technology Support to Agrarian Reform Communities (SPOTS) Phase II'
TITLE_FIXES = {
    'PH-7058': ('Metro Manila Urban Transport Integration Project', (2008, 2009)),
    'PH-7147': ('Kapit-Bisig Laban sa Kahirapan Comprehensive and Integrated Delivery of Social Services Project',
                (2008, 2009)),
    'Spain-7': (SPOTS_TITLE, (2008, 2009)),
    'A-200165951': ('Credit Line for Solid Waste Management Project', (2010,)),
    'A-200565887': ('Local Government Units Investment Programme', (2010,)),
    'A-200665109': ('Health Sector Reform Project', (2010,)),
    'BMZ-200165960': ('Micro, Small and Medium Enterprise Program', (2010,)),
    'France B150A': ('Philippine Rural Electrification Service Project', (2010,)),
}

# Lists whose titles wrap across rows, with the lists that print the same titles cleanly.
WRAPPED_TITLES = {2008: (2009, 2007), 2010: (2011, 2009), 2006: (2007,)}

AGENCY_FIXES = {
    'DPWH -': 'DPWH', 'ASFPD- FMO': 'ASFPD-FMO', 'Lanao del Norte': 'PGLDN', 'Lanao del Norte Pro': 'PGLDN',
}

STATUSES = {
    'closed': 'Closed', 'ongoing': 'Ongoing', 'fully-availed': 'Fully availed', 'cancelled': 'Cancelled',
    'canceled': 'Cancelled', 'new': 'New',
}

REGIONS = [
    'NCR', 'CAR', 'NIR', 'I', 'II', 'III', 'IV-A', 'IV-B', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII',
    'BARMM',
]
REGION_NAMES = {
    'CARAGA': 'XIII', 'ARMM': 'BARMM', 'METROMANILA': 'NCR', 'CALABARZON': 'IV-A', 'MIMAROPA': 'IV-B',
    'IV': 'IV-A', 'IVA': 'IV-A', 'IVB': 'IV-B',
}


# --- Values -----------------------------------------------------------------

def parse_date(text: Optional[str]) -> Optional[str]:
    """Convert a printed date to YYYY-MM-DD, or None if it is not a date."""
    for date_format in DATE_FORMATS:
        try:
            date = datetime.strptime((text or '').strip(), date_format).date()
        except ValueError:
            continue
        # Two-digit years from 61 on belong to the last century.
        return (date.replace(year=date.year - 100) if date.year > 2060 else date).isoformat()
    return None


def parse_amount(text: str) -> Optional[float]:
    """Convert a CSV amount to a number, or None if it is empty."""
    return round(float(text), 2) if text else None


def parse_status(text: Optional[str]) -> Optional[str]:
    """Convert a printed loan status to one of the portal's statuses."""
    text = (text or '').lower().strip()
    if text.startswith('newly'):
        return 'New'
    if text.startswith('fully'):
        return 'Fully availed'
    return STATUSES.get(text)


def parse_partner(text: Optional[str], loan_id: str) -> Optional[str]:
    """Name the development partner from its column or, failing that, from the form of the loan ID."""
    text = (text or '').lower().strip()
    for pattern, name in MULTILATERAL_PARTNERS + OTHER_PARTNERS:
        if re.search(pattern, text):
            return name
    for pattern, name in PARTNERS_BY_LOAN_ID:
        if re.search(pattern, loan_id.lower()):
            return name
    return text.title() or None


def parse_regions(text: Optional[str], year: int) -> List[str]:
    """Convert a printed list of areas to region codes, in the order of REGIONS."""
    if not text:
        return []
    if re.search('nation|all region', text, re.I):
        exception = re.search(r'\bexcept\b(.*)', text, re.I | re.S)
        if not exception:
            return ['Nationwide']
        left_out = parse_regions(exception[1], year)
        if year < 2024:
            left_out.append('NIR')  # the Negros Island Region was re-created in 2024
        return [region for region in REGIONS if region not in left_out]

    # Join names that the PDF breaks across lines, such as "BAR MM" and "IV - A".
    text = re.sub(r'-\s+', '-', text).upper()
    for name in ('BARMM', 'CARAGA', 'CAR'):
        text = re.sub(r'\s*'.join(name), name, text)
    text = re.sub(r'IV\s*-\s*([AB])', r'IV-\1', text).replace('REGION', '')
    text = re.sub(r'PAGE \d+', '', text)

    regions = set()
    for part in re.split(r'[,;/&]|\bAND\b', text):
        part = re.sub(r'\s+', '', part.strip(' .'))
        region = REGION_NAMES.get(part, part)
        if region in REGIONS:
            regions.add(region)
        elif region:
            print(f"  ⚠ Unknown region in {year}: {part!r} in {text!r}")
    return sorted(regions, key=REGIONS.index)


def loan_key(loan_id: str, partner: Optional[str]) -> str:
    """Return an ID that is the same in every yearly list, however the list prints the loan ID."""
    key = printed_loan_key(loan_id, partner)
    return SAME_LOAN_KEYS.get(key, key)


def printed_loan_key(loan_id: str, partner: Optional[str]) -> str:
    """Convert a printed loan ID to a key, following the numbering of its partner."""
    compact = re.sub(r'\s+', '', loan_id or '').upper()
    if partner == 'ADB':
        match = re.match(r'(\d{4})-?PHI?(\(SF\))?', compact)
        if match:
            return f'adb-{match[1]}' + ('-sf' if match[2] else '')
    if partner == 'World Bank':
        # Trust fund loans: TF017646, TA17646-PH and 017646-PH are one loan, as are TFA2129-PH and A2129-PH.
        match = re.match(r'(?:T[AF]+|A|(?=0))0*(\d{4,6})(?:-PH)?$', compact)
        if match:
            return f'wb-tf{match[1]}'
        # Some lists add a zero to the four-digit loan number: 97430-PH is 9743-PH.
        match = re.match(r'(?:PH-?)?(\d{4})0?(?:-PH)?(?:\((\d)\))?$', compact)
        if match:
            return f'wb-{match[1]}' + (f'-{match[2]}' if match[2] else '')
    if partner in ('IFAD', 'OFID'):
        match = re.search(r'(\d{10}|\d{3,4})', compact)
        if match:
            return f'{partner.lower()}-{match[1]}'
    return re.sub(r'[^a-z0-9]+', '-', compact.lower()).strip('-')


# --- Comparing loans --------------------------------------------------------

def normalize_title(title: str) -> str:
    """Reduce a title to lowercase words, so that two printings can be compared."""
    title = title.lower().replace("dev't", 'development').replace('mgt.', 'management')
    return re.sub(r'[^a-z0-9]+', ' ', title).strip()


def similarity(title: str, other: str) -> float:
    """Compare two titles, from 0 (nothing in common) to 1 (the same)."""
    return SequenceMatcher(None, normalize_title(title), normalize_title(other)).ratio()


def match_score(loan: Loan, other: Loan) -> float:
    """Score how likely two rows of different lists are the same loan. 1.4 and up is a match."""
    score = similarity(loan['title'], other['title'])
    score += 0.6 if other['signed'] == loan['signed'] else 0
    score += 0.3 if abs((other['net'] or 0) - (loan['net'] or 0)) < 0.02 else 0
    score += 0.15 if other['partner'] == loan['partner'] else 0
    return score


def group_by(loans: List[Loan], field: str) -> Dict[Any, List[Loan]]:
    """Group loans by the value of a field, keeping their order."""
    groups = defaultdict(list)
    for loan in loans:
        groups[loan[field]].append(loan)
    return groups


# --- Reading the lists ------------------------------------------------------

def join_hyphens(text: str) -> str:
    """Join words that the PDF breaks after a hyphen: "multi- year" is "multi-year"."""
    return re.sub(r'(\w)- (?=[a-z])', r'\1-', text)


def read_annex_row(year: int, row: Dict[str, Any]) -> Loan:
    """Convert a row of extract_annexes.py to a loan."""
    loan_id = row.get('id', '').strip()
    loan_id = LOAN_ID_FIXES.get((year, loan_id), loan_id)
    title = re.sub(r'\s+', ' ', row['title']).strip()
    agency = re.sub(r'\s+\d+$', '', row.get('agency', '')).strip()

    # Quirks of single lists.
    if year == 2011:
        title = re.sub('/OFID$', '', title)
    if year == 2014 and not re.search(r'(Subprogram|Phase|Component) 1$', title):
        title = re.sub(r'\s+1$', '', title)  # a footnote mark
    if year == 2020:
        # The title column ends with the agency: "Title / DPWH".
        suffix = re.search(r'\s*/\s*([^/]+)$', title)
        if suffix:
            agency, title = suffix[1].strip(), title[:suffix.start()]
    if year == 2022:
        loan_id = re.sub(r'- (?=PH)', '-', loan_id)
        loan_id = re.sub(r'(?<=[A-Z\d]) (?=\d\d-PH$)', '', loan_id)

    return {
        'year': year,
        'loan_id': loan_id,
        'title': join_hyphens(title),
        'partner': parse_partner(row.get('partner') or row.get('partner_heading'), loan_id),
        'agency': agency or None,
        'kind': row.get('kind'),
        'status': parse_status(row.get('status') or row.get('status_heading')),
        'regions': parse_regions(row.get('regions'), year),
        'sector': None,
        'signed': parse_date(row.get('signed')),
        # The 2015 column headed "Effectivity Date" holds revised closing dates.
        'effective': None if year == 2015 else parse_date(row.get('effective')),
        'closing': parse_date(row.get('closing')),
        'revised_closing': parse_date(row.get('revised_closing')),
        'net': round(row['net'], 2),
        'availed': None,
        'description': join_hyphens(row.get('description', '')).strip() or None,
    }


def read_2025_row(row: Dict[str, str]) -> Loan:
    """Convert a row of loans_2025.csv to a loan."""
    return {
        'year': 2025,
        'loan_id': row['loan_id'],
        'title': row['title'],
        'partner': parse_partner(row['development_partner'], row['loan_id']),
        'agency': row['main_agency'] or row['implementing_agencies'],
        'kind': row['loan_type'].title(),
        'status': parse_status(row['status']),
        'regions': parse_regions(row['regions'], 2025),
        'sector': row['sector'] or None,
        'signed': row['signing_date'] or None,
        'effective': row['effectivity_date'] or None,
        'closing': row['original_closing_date'] or None,
        'revised_closing': row['revised_closing_date'] or None,
        'net': parse_amount(row['net_commitment_usd_m']),
        'availed': parse_amount(row['cumulative_availment_usd_m']),
        'description': row['description'] or None,
    }


# --- Corrections ------------------------------------------------------------

def repair_wrapped_titles(by_year: Dict[int, List[Loan]]) -> None:
    """Take titles that wrap across rows from the neighbouring year's list."""
    for year, neighbours in WRAPPED_TITLES.items():
        for loan in by_year[year]:
            key = loan_key(loan['loan_id'], loan['partner'])
            for neighbour in neighbours:
                same = next((other for other in by_year[neighbour]
                             if other['loan_id'] and loan_key(other['loan_id'], other['partner']) == key), None)
                if same:
                    if similarity(same['title'], loan['title']) < 0.93:
                        loan['title'] = same['title']
                    break


def add_2023_availments(loans: List[Loan], financials: List[Dict[str, Any]]) -> None:
    """Add released amounts from Annexes 3-A and 3-B, where the printed rate confirms the columns."""
    for row in financials:
        amounts = row['amounts']
        if len(amounts) not in (4, 5) or not amounts[0] or abs(amounts[1] / amounts[0] * 100 - amounts[3]) >= 0.2:
            continue
        loan_id = re.match(r'(\d{4,5}-PHI?|PH-?[PC]\d+|PHL-\d+|L\d{4}A)', row['loan'])
        if not loan_id:
            continue
        matches = [loan for loan in loans
                   if loan['loan_id'].replace(' ', '') == loan_id[1] and abs(loan['net'] - amounts[0]) < 0.02]
        if len(matches) == 1:
            matches[0]['availed'] = amounts[1]


def add_2024_loan_ids(loans: List[Loan], financials: List[Dict[str, Any]]) -> None:
    """Take loan IDs, partners and released amounts from Annexes 3-A and 3-B: Annex 2-A prints no IDs."""
    unused = []
    for row in financials:
        head = re.match(r'(CPH \d+ \d\d ?R?|PD 0023-PHL|(?:GCL|PBC)\d{11}|\S+(?: \(\d\))?)\s*(.*)', row['loan'])
        unused.append({
            'loan_id': head[1],
            'title': head[2],
            'partner': parse_partner(row['partner'], head[1]),
            'signed': parse_date(row['signed']),
            'amounts': row['amounts'],
        })

    def score(loan: Loan, row: Dict[str, Any]) -> float:
        # The annex cuts titles short, so compare only as much as it prints.
        points = similarity(loan['title'][:len(row['title']) + 3], row['title'])
        points += 0.6 if row['signed'] == loan['signed'] else 0
        points += 0.6 if row['amounts'] and abs(row['amounts'][0] - loan['net']) < 0.02 else 0
        # Two partners can lend the same amount for one project on the same day.
        points += 0.1 if row['partner'] == loan['partner'] else 0
        return points

    for loan in loans:
        best = max(unused, key=lambda row: score(loan, row))
        if score(loan, best) < 1.2:
            loan['loan_id'] = ''
            print(f"  ⚠ No loan ID in 2024: {loan['title']}")
            continue
        if best['partner'] != loan['partner']:
            print(f"  ⚠ {best['loan_id']} is listed under {loan['partner']}, not {best['partner']}, in 2024")
        unused.remove(best)
        loan['loan_id'], loan['partner'] = best['loan_id'], best['partner']
        amounts = best['amounts']
        if (len(amounts) == 7 and amounts[0] and abs(amounts[0] - loan['net']) < 0.02
                and abs(amounts[4] / amounts[0] * 100 - amounts[5]) < 0.2):
            loan['availed'] = amounts[4]
    for row in unused:
        print(f"  ⚠ Unused 2024 loan ID: {row['loan_id']}")


def match_2021_loan_ids(loans: List[Loan], candidates: List[Loan]) -> None:
    """Take loan IDs from the 2020 and 2022 lists: Annex 2-G prints them beside the wrong titles."""
    for loan in loans:
        loan['loan_id'] = ''
    pairs = sorted((
        (match_score(loan, other), i, j)
        for i, loan in enumerate(loans) for j, other in enumerate(candidates)
        if loan['signed'] == other['signed'] or similarity(loan['title'], other['title']) > 0.5
    ), reverse=True)
    taken = set()
    for score, i, j in pairs:
        loan, other = loans[i], candidates[j]
        key = loan_key(other['loan_id'], other['partner'])
        if score >= 1.4 and not loan['loan_id'] and key not in taken:
            loan['loan_id'] = other['loan_id']
            taken.add(key)
    for loan in loans:
        if not loan['loan_id']:
            print(f"  ⚠ No loan ID in 2021: {loan['title']}")


def fix_loan(loan: Loan) -> None:
    """Correct single loans whose ID, title, agency or partner is garbled, and assign the key."""
    title, years = TITLE_FIXES.get(loan['loan_id'], (None, ()))
    if loan['year'] in years:
        loan['title'] = title

    if not loan['loan_id'] and loan['title'].startswith('Davao City Bypass Construction Project (Southern'):
        loan['loan_id'] = 'PH-P261'
    loan['loan_id'] = re.sub(r'\s*-\s*(?=\w)', '-', loan['loan_id'])
    if re.match(r'BMZ-2001659|BMZ-20016596', loan['loan_id']):
        loan['loan_id'] = 'BMZ-200165969'
        if loan['year'] < 2010:
            loan['title'] = 'SME Financing Program'

    if loan['title'] == 'Covid-19 Active Response and':
        loan['title'], loan['agency'] = 'Covid-19 Active Response and Expenditure Support Program', 'DOF'
    if loan['title'].endswith('(S'):
        loan['title'] = SPOTS_TITLE
    if loan['title'].endswith('Natural Disasters Sub-') and '9312' in loan['loan_id']:
        loan['title'] += 'Program 3'
    title = re.sub(r'- (?=[A-Z][a-z]+ River)', '-', loan['title'])
    title = re.sub(r'(Contract Package \d)\)$', r'\1', title)
    loan['title'] = re.sub(r'^(/|\d(?=[A-Z][a-z]|SME))', '', title).strip()  # a stray footnote mark

    if loan['year'] == 2024 and loan['title'].startswith('Value Chain Innovation'):
        loan['loan_id'], loan['partner'] = '2000005019 2000005020', 'IFAD'
    loan['agency'] = AGENCY_FIXES.get(loan['agency'], loan['agency'])
    if loan['sector'] == 'IT&T':
        loan['sector'] = 'ITT'

    loan['key'] = loan_key(loan['loan_id'], loan['partner']) if loan['loan_id'] else ''
    # The 2013 list prints 8238-PH, the loan it supplements, for the supplemental financing 8328-PH.
    if loan['key'] == 'wb-8238' and 'Supplemental' in loan['title']:
        loan['loan_id'], loan['key'] = '8328-PH', 'wb-8328'
    if not loan['key']:
        loan['key'] = 'no-id-' + project_title(loan['title']).replace(' ', '-')[:50]


def fill_gaps(loans: List[Loan]) -> None:
    """Give a loan without an area, sector or type the one from the nearest list, later lists first."""
    for same_loan in group_by(sorted(loans, key=lambda loan: loan['year']), 'key').values():
        for field in ('regions', 'sector', 'kind'):
            stated = [(loan['year'], loan[field]) for loan in same_loan if loan[field]]
            for loan in same_loan:
                if stated and not loan[field]:
                    year = loan['year']
                    loan[field] = min(stated, key=lambda item: (item[0] < year, abs(item[0] - year)))[1]


# --- Projects ---------------------------------------------------------------

def project_title(title: str) -> str:
    """Reduce a title to what the loans of one project share: no acronym or financing suffix."""
    title = re.sub(r'\s*\((?![IVX]+\))[A-Z][A-Za-z-]*[A-Z]\)', '', title)
    title = title.replace('&', 'and').replace('Institution Development', 'Institutional Development')
    title = re.sub(r'^(philippines?|the) ', '', normalize_title(title))
    return re.sub(r'\b(second )?additional financing( for)?\b|\bcomponent \d( program| project)?$|\baiib\b', '',
                  title).strip()


def group_projects(loans: List[Loan]) -> List[List[Loan]]:
    """Group loans that share a key or a title, directly or through another loan."""
    parents: Dict[str, str] = {}

    def find(node: str) -> str:
        while parents.setdefault(node, node) != node:
            node = parents[node]
        return node

    for loan in loans:
        parents[find('title:' + project_title(loan['title']))] = find('key:' + loan['key'])
    parents[find('key:wb-8328')] = find('key:wb-8238')  # supplemental financing of the same project

    projects = defaultdict(list)
    for loan in loans:
        projects[find('key:' + loan['key'])].append(loan)
    return list(projects.values())


def assign_project_slugs(projects: List[List[Loan]]) -> None:
    """Name each project after its latest title and give it a unique slug."""
    slugs = set()
    for loans in projects:
        latest = max(loans, key=lambda loan: (loan['year'], -len(loan['title'])))
        name = re.sub(r'\s*[-(]?\s*(Second )?Additional Financing\)?$', '', latest['title']).strip()
        base = re.sub(r'[^a-z0-9]+', '-', name.lower())[:80].strip('-')
        slug, number = base, 2
        while slug in slugs:
            slug, number = f'{base}-{number}', number + 1
        slugs.add(slug)
        for loan in loans:
            loan['project'] = slug


# --- Checks -----------------------------------------------------------------

def check_loans(loans: List[Loan]) -> None:
    """Print loans to look at by hand: repeated, renamed, or listed under two keys."""
    print("\nChecking loans...")
    for year, listed in group_by(loans, 'year').items():
        for key, count in Counter(loan['key'] for loan in listed).items():
            if count > 1:
                print(f"  ⚠ Listed {count} times in {year}: {key}")

    by_key = group_by(loans, 'key')
    for key, rows in by_key.items():
        titles = sorted({(row['year'], row['title']) for row in rows})
        for (year, title), (next_year, next_title) in zip(titles, titles[1:]):
            if similarity(title, next_title) < 0.55:
                print(f"  ⚠ Title of {key} changes from {title!r} ({year}) to {next_title!r} ({next_year})")
        partners = {row['partner'] for row in rows}
        if len(partners) > 1:
            print(f"  ⚠ {key} has more than one partner: {', '.join(sorted(map(str, partners)))}")

        years = {row['year'] for row in rows}
        for other_key, other_rows in by_key.items():
            if (other_key <= key or rows[0]['partner'] != other_rows[0]['partner']
                    or years & {row['year'] for row in other_rows}):
                continue
            if any(row[field] and row[field] == other[field] and similarity(row['title'], other['title']) > 0.6
                   for field in ('signed', 'effective') for row in rows for other in other_rows):
                print(f"  ⚠ {key} and {other_key} may be one loan: {rows[-1]['title']}")


def compare_with_reports(loans: List[Loan]) -> None:
    """Print each list's count and total beside the figures stated in its report."""
    print("\nComparing with the reports (loans, USD millions)...")
    for year, listed in sorted(group_by(loans, 'year').items()):
        count, net = REPORT_TOTALS[year]
        total = sum(loan['net'] or 0 for loan in listed)
        matches = len(listed) == count and abs(total - net) < max(1, net * 0.0006)
        print(f"  {'✓' if matches else '⚠'} {year}: {len(listed)} of {count} loans, {total:,.2f} of {net:,.2f}")


# --- Output -----------------------------------------------------------------

def write_json(path: Path, metadata: Dict[str, Any], data: Any) -> None:
    """Write a file in the portal's { metadata, data } format, on one line to keep it small."""
    content = json.dumps({'metadata': metadata, 'data': data}, ensure_ascii=False, separators=(',', ':'))
    path.write_text(content + '\n', encoding='utf-8')
    print(f"  ✓ {path.name} ({len(data)} items)")


def create_descriptions(loans: List[Loan]) -> Dict[str, str]:
    """Return the latest description of each loan, by project and loan key."""
    return {f"{loan['project']}|{loan['key']}": loan['description'] for loan in loans if loan['description']}


def create_yearly_totals(loans: List[Loan]) -> List[Dict[str, Any]]:
    """Return the figures stated in each report, with the number of loans in its published list."""
    listed = Counter(loan['year'] for loan in loans)
    return [{'year': year, 'count': count, 'net': net, 'listed': listed[year]}
            for year, (count, net) in REPORT_TOTALS.items()]


def main():
    parser = argparse.ArgumentParser(description='Clean the extracted ODA loan lists and write the JSON files')
    parser.add_argument(
        '--work-dir',
        default='work',
        help='Output folder of extract_annexes.py (default: work)'
    )
    parser.add_argument(
        '--loans-2025',
        default='loans_2025.csv',
        help='The 2025 list from extract_2025.py (default: loans_2025.csv)'
    )
    parser.add_argument(
        '--output-dir',
        default='../../public/data/oda',
        help='Output directory for JSON files (default: ../../public/data/oda)'
    )
    args = parser.parse_args()

    # Resolve paths
    script_dir = Path(__file__).parent
    work_dir = script_dir / args.work_dir
    loans_2025 = script_dir / args.loans_2025
    output_dir = script_dir / args.output_dir

    print("\n" + "=" * 60)
    print("ODA Loans Generator")
    print("=" * 60 + "\n")

    for path in (work_dir / 'annexes.json', loans_2025):
        if not path.exists():
            print(f"✗ File not found: {path}")
            sys.exit(1)

    annexes = json.loads((work_dir / 'annexes.json').read_text(encoding='utf-8'))
    financials = annexes['financials']
    loans = [read_annex_row(int(year), row) for year, rows in annexes['loans'].items() for row in rows]
    with open(loans_2025, newline='', encoding='utf-8') as f:
        loans += [read_2025_row(row) for row in csv.DictReader(f)]
    print(f"✓ Loaded {len(loans):,} rows\n")

    # The order matters: loan IDs for 2021 come from the 2022 list, and keys and projects need corrected titles.
    print("Correcting loans...")
    by_year = group_by(loans, 'year')
    repair_wrapped_titles(by_year)
    add_2023_availments(by_year[2023], financials['2023'])
    add_2024_loan_ids(by_year[2024], financials['2024'])
    match_2021_loan_ids(by_year[2021], by_year[2022] + by_year[2020])
    for loan in loans:
        fix_loan(loan)
    check_loans(loans)

    projects = group_projects(loans)
    assign_project_slugs(projects)
    fill_gaps(loans)
    compare_with_reports(loans)

    loans.sort(key=lambda loan: (loan['year'], -(loan['net'] or 0)))
    for loan in loans:
        if loan['year'] == 2014:
            loan['net'] = None  # Annex 2-C prints the amounts beside the wrong loans

    print("\nWriting JSON files...")
    (output_dir / 'aggregates').mkdir(parents=True, exist_ok=True)
    write_json(output_dir / 'loans.json', {
        'source': 'DEPDev (formerly NEDA) ODA Portfolio Review annexes',
        'currency': 'USD',
        'unit': 'millions',
        'fields': FIELDS,
        'total_count': len(loans),
    }, [[loan[field] for field in FIELDS] for loan in loans])
    write_json(output_dir / 'descriptions.json', {
        'source': 'DEPDev ODA Portfolio Review annexes, CY 2022 to CY 2025',
        'key': 'project|loan key',
    }, create_descriptions(loans))
    write_json(output_dir / 'aggregates' / 'yearly_totals.json', {
        'source': 'DEPDev ODA Portfolio Reviews, CY 2001 to CY 2025',
        'currency': 'USD',
        'unit': 'millions',
        'note': 'count and net are the totals stated in the report; listed is the number of loans in its published list',
    }, create_yearly_totals(loans))

    print(f"\n{'=' * 60}")
    print(f"✓ {len(loans):,} rows, {len({loan['key'] for loan in loans})} loans, {len(projects)} projects")
    print(f"✓ Output directory: {output_dir}")
    print(f"{'=' * 60}\n")


if __name__ == '__main__':
    main()
