#!/usr/bin/env node
/**
 * ODA loans data test
 *
 * Checks the files behind /loans, which data/oda/build_loans.py writes:
 *   1. Each year's loan count and net commitment match the figures stated in its report.
 *   2. No yearly list holds the same loan twice.
 *   3. No loan appears under two keys, which would count it twice across years.
 *
 * Usage: node scripts/test-loans-data.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => JSON.parse(fs.readFileSync(new URL('../public/data/oda/' + file, import.meta.url), 'utf8'));
const { metadata, data } = read('loans.json');
const loans = data.map(row => Object.fromEntries(metadata.fields.map((field, i) => [field, row[i]])));
const totals = read('aggregates/yearly_totals.json').data;

assert.equal(loans.length, metadata.total_count);
for (const { year, count, net, listed } of totals) {
  const rows = loans.filter(loan => loan.year === year);
  assert.equal(rows.length, listed, `${year}: loans listed`);
  assert.equal(new Set(rows.map(loan => loan.key)).size, rows.length, `${year}: a loan is listed twice`);
  // The 2015 list is four loans short, and the 2014 list has no usable amounts (see data/oda/README.md).
  if (!listed || year === 2015) continue;
  assert.equal(rows.length, count, `${year}: loan count in the report`);
  if (year === 2014) continue;
  const sum = rows.reduce((total, loan) => total + loan.net, 0);
  // Some reports round their total to the nearest US$10 million.
  assert.ok(Math.abs(sum - net) <= 6, `${year}: loans add up to ${sum.toFixed(2)}, the report says ${net}`);
}

// One loan has one partner, signing date and project. Two loans signed together share at least one yearly list.
const byKey = new Map();
for (const loan of loans) byKey.set(loan.key, [...byKey.get(loan.key) ?? [], loan]);
const overlap = (a, b) => [...a].some(value => b.has(value));
const entries = [...byKey].map(([key, rows]) => ({
  key, project: rows[0].project, partner: rows.at(-1).partner,
  years: new Set(rows.map(row => row.year)),
  signed: new Set(rows.map(row => row.signed).filter(Boolean)),
}));
for (const [i, a] of entries.entries()) {
  for (const b of entries.slice(i + 1)) {
    const same = a.partner === b.partner && a.project === b.project
      && overlap(a.signed, b.signed) && !overlap(a.years, b.years);
    assert.ok(!same, `${a.key} and ${b.key} look like the same loan (${a.project})`);
  }
}

console.log(`OK: ${loans.length} yearly records, ${byKey.size} loans, ${new Set(loans.map(loan => loan.project)).size} projects`);
