#!/bin/bash

# Configure MeiliSearch index for ODA loans
# This script sets up searchable, filterable, and sortable attributes

set -e

# Load environment variables
if [ -f ../../.env ]; then
    export $(cat ../../.env | grep -v '^#' | xargs)
elif [ -f ../.env ]; then
    export $(cat ../.env | grep -v '^#' | xargs)
fi

MEILISEARCH_HOST=${VITE_MEILISEARCH_HOST:-http://localhost:7700}
MEILISEARCH_API_KEY=${VITE_MEILISEARCH_API_KEY:-}
INDEX_NAME=${1:-oda}

echo "Configuring MeiliSearch index: $INDEX_NAME"
echo "Host: $MEILISEARCH_HOST"
echo ""

# Configure index settings
curl --fail-with-body -X PATCH "${MEILISEARCH_HOST}/indexes/${INDEX_NAME}/settings" \
  ${MEILISEARCH_API_KEY:+-H "Authorization: Bearer ${MEILISEARCH_API_KEY}"} \
  -H 'Content-Type: application/json' \
  --data-binary @- << EOF
{
  "searchableAttributes": [
    "title",
    "loan_id",
    "partner",
    "agency",
    "regions",
    "description"
  ],
  "filterableAttributes": [
    "year",
    "partner",
    "agency",
    "kind",
    "status",
    "regions",
    "sector"
  ],
  "sortableAttributes": [
    "year",
    "net",
    "signed"
  ],
  "rankingRules": [
    "words",
    "typo",
    "proximity",
    "attribute",
    "sort",
    "exactness",
    "net:desc"
  ]
}
EOF

echo ""
echo "✓ Index configuration sent"
echo ""
echo "Configured attributes:"
echo "  - Searchable: title, loan_id, partner, agency, regions, description"
echo "  - Filterable: year, partner, agency, kind, status, regions, sector"
echo "  - Sortable: year, net, signed"
