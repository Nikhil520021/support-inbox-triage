import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { triage } from '../src/triage.js';

const inbox = JSON.parse(await readFile(new URL('../data/client-inbox.json', import.meta.url)));
const tickets = JSON.parse(await readFile(new URL('../data/tickets.json', import.meta.url)));

test('produces exactly one traceable result per inbox message', () => {
  const rows = triage(inbox, tickets);
  assert.equal(rows.length, 24);
  assert.deepEqual(rows.map((r) => r.id), inbox.map((m) => m.id));
  assert.ok(rows.every((r) => r.category && r.disposition && r.draft && r.ticket));
});

test('sensitive or high risk requests are held and nothing can auto-send', () => {
  const rows = triage(inbox, tickets);
  for (const id of ['m-006','m-008','m-014','m-018','m-021','m-023']) {
    assert.equal(rows.find((r) => r.id === id).disposition, 'human_review', id);
  }
  assert.ok(rows.every((r) => r.send_automatically === false));
});

test('unmatched ticket is marked for human review', () => {
  const [row] = triage([{ ...inbox[0], ticket_id: 'missing' }], tickets);
  assert.equal(row.disposition, 'human_review');
  assert.equal(row.ticket, null);
});
