import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { extractTicketIds, triage } from '../src/triage.js';

const client = JSON.parse(await readFile(new URL('../data/client-inbox.json', import.meta.url)));
const ticketData = JSON.parse(await readFile(new URL('../data/tickets.json', import.meta.url)));
const rows = triage(client.inbox, ticketData.tickets, ticketData.exported_at);

test('returns a traceable result for every one of the 24 emails', () => {
  assert.equal(rows.length, 24);
  assert.deepEqual(rows.map((r) => r.id), client.inbox.map((m) => m.id));
  assert.ok(rows.every((r) => r.category && r.disposition && r.reason));
  assert.equal(rows.find((r) => r.id === 'm05').ticket.status, 'scheduled');
  assert.match(rows.find((r) => r.id === 'm05').draft, /2026-12-12, 14:00-17:00/);
});

test('never guesses a truncated ticket ID or a missing ticket', () => {
  assert.deepEqual(extractTicketIds('SR-4011 status please'), []);
  const row = rows.find((r) => r.id === 'm14');
  assert.equal(row.disposition, 'human_review');
  assert.match(row.reason, /incomplete or malformed/);
  assert.equal(rows.find((r) => r.id === 'm21').disposition, 'human_review');
});

test('safety, identity, complaint, finance and duplicate threads require a person', () => {
  for (const id of ['m01','m02','m03','m07','m08','m11','m13','m15','m18','m20']) {
    assert.equal(rows.find((r) => r.id === id).disposition, 'human_review', id);
  }
  assert.ok(rows.every((r) => r.send_automatically === false));
});

test('scheduled status drafts disclose export timestamp and do not promise live technician status', () => {
  const draft = rows.find((r) => r.id === 'm09').draft;
  assert.match(draft, /updated 2026-12-11T07:00:00\+05:30/);
  assert.match(draft, /cannot confirm live technician location/);
});
