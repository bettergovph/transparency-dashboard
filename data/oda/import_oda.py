#!/usr/bin/env python3
"""
Import the ODA loans behind /loans into MeiliSearch, for the search on the home page.

Each loan is one record, taken from the most recent list that includes it, as on the Browse loans page.

Usage:
    python import_oda.py
    python import_oda.py --data-dir ../../public/data/oda --index-name oda
"""

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any, Dict, List

from dotenv import load_dotenv
from meilisearch import Client

# Load environment variables from .env file
load_dotenv()

# Get MeiliSearch configuration from environment
MEILISEARCH_HOST = os.getenv('VITE_MEILISEARCH_HOST', 'http://localhost:7700')
MEILISEARCH_API_KEY = os.getenv('VITE_MEILISEARCH_API_KEY', '')

# Same names as areaNames in src/components/loans/loansData.ts.
REGION_NAMES = {
    'Nationwide': 'Nationwide', 'NCR': 'Metro Manila (NCR)', 'CAR': 'Cordillera (CAR)', 'NIR': 'Negros Island (NIR)',
    'I': 'Ilocos (Region I)', 'II': 'Cagayan Valley (Region II)', 'III': 'Central Luzon (Region III)',
    'IV-A': 'Calabarzon (Region IV-A)', 'IV-B': 'Mimaropa (Region IV-B)', 'V': 'Bicol (Region V)',
    'VI': 'Western Visayas (Region VI)', 'VII': 'Central Visayas (Region VII)',
    'VIII': 'Eastern Visayas (Region VIII)', 'IX': 'Zamboanga Peninsula (Region IX)',
    'X': 'Northern Mindanao (Region X)', 'XI': 'Davao Region (Region XI)', 'XII': 'Soccsksargen (Region XII)',
    'XIII': 'Caraga (Region XIII)', 'BARMM': 'Bangsamoro (BARMM)',
}


def read_loans(data_dir: Path) -> List[Dict[str, Any]]:
    """One record per loan, from the most recent list that includes it."""
    file = json.loads((data_dir / 'loans.json').read_text(encoding='utf-8'))
    descriptions = json.loads((data_dir / 'descriptions.json').read_text(encoding='utf-8'))['data']
    fields = file['metadata']['fields']

    latest: Dict[str, Dict[str, Any]] = {}
    for row in file['data']:
        loan = dict(zip(fields, row))
        key = f"{loan['project']}|{loan['key']}"
        if key not in latest or latest[key]['year'] <= loan['year']:
            latest[key] = loan

    return [{
        **loan,
        'id': key.replace('|', '--'),
        'regions': [REGION_NAMES[region] for region in loan['regions']],
        'description': descriptions.get(key),
    } for key, loan in latest.items()]


def main():
    parser = argparse.ArgumentParser(description='Import ODA loans into MeiliSearch')
    parser.add_argument(
        '--data-dir',
        default='../../public/data/oda',
        help='Folder with loans.json and descriptions.json (default: ../../public/data/oda)'
    )
    parser.add_argument('--index-name', default='oda', help='MeiliSearch index name (default: oda)')
    args = parser.parse_args()

    loans = read_loans(Path(__file__).parent / args.data_dir)
    print(f"✓ Loaded {len(loans):,} loans")

    print(f"Connecting to MeiliSearch at {MEILISEARCH_HOST}...")
    client = Client(MEILISEARCH_HOST, MEILISEARCH_API_KEY)

    print(f"Recreating MeiliSearch index: {args.index_name}...")
    client.delete_index(args.index_name)  # Has no effect if there is no such index yet
    client.create_index(args.index_name, {'primaryKey': 'id'})

    # MeiliSearch imports in the background, so wait to know whether it worked.
    task = client.index(args.index_name).add_documents(loans)
    result = client.wait_for_task(task.task_uid, timeout_in_ms=60000)
    if result.status != 'succeeded':
        print(f"✗ Import failed: {result.error}")
        sys.exit(1)
    print(f"✓ Imported {len(loans):,} loans into '{args.index_name}' index")


if __name__ == '__main__':
    main()
