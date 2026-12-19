import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const normalize = (s) => String(s ?? '').toLowerCase();

export function extractTicketIds(text) {
  return [...new Set([...String(text).matchAll(/\bSR[-\s]?(\d{5})\b/gi)].map((m) => `SR-${m[1]}`))];
}

const patterns = [
  ['safety', /burning|smell|smoke|spark|shock|fire|unsafe/i],
  ['complaint', /consumer forum|rude|behaviour|third visit|third mail|very disappointed|again/i],
  ['refund', /refund|money back|returned/i],
  ['cancel_request', /cancel my service|cancel.*ticket/i],
  ['account_or_identity', /aadhaar|identity|personal data/i],
  ['payment_vendor', /invoice .*overdue|payment reminder|arrange payment/i],
  ['sales_or_partnership', /partnership|15 minutes|platform/i],
  ['service_status', /status|when.*visit|when.*service|technician|kab aayega|kab hoga|service date|confirm.*tomorrow|scheduled/i],
  ['installation', /installation|install/i],
];

function classify(message) {
  const text = `${message.subject}\n${message.body}`;
  return patterns.find(([, pattern]) => pattern.test(text))?.[0] ?? 'other';
}

function needsAgent(category, message, ticket, duplicateCount, matchingIds) {
  if (category === 'safety') return 'Safety concern: urgent agent review; do not give a safety assurance.';
  if (category === 'complaint') return 'Complaint or repeated contact: route to a person for investigation and response.';
  if (category === 'refund' || category === 'cancel_request') return 'Financial or service change requested; export cannot authorize the action.';
  if (category === 'account_or_identity') return 'Sensitive identity information: use an approved secure process; do not repeat or request ID by email.';
  if (category === 'payment_vendor' || category === 'sales_or_partnership') return 'Not a routine customer service request; route to the appropriate team.';
  if (matchingIds.length > 1) return 'Multiple ticket references found; confirm which ticket the customer means.';
  if (matchingIds.length === 0 && /SR[-\s]?\d/i.test(message.body)) return 'Ticket reference is incomplete or malformed; do not guess a match.';
  if (!ticket) return 'No matching ticket in this export; verify before replying with account-specific information.';
  if (duplicateCount > 1) return `Repeated contact on ${ticket.ticket}; prioritize a human follow-up.`;
  if (category !== 'service_status') return 'Intent is outside the status workflow or needs policy information.';
  if (!['scheduled', 'awaiting_part', 'unassigned', 'awaiting_documents', 'closed'].includes(ticket.status)) return 'Ticket status needs interpretation by an agent.';
  return '';
}

function makeDraft(message, category, ticket, holdReason) {
  if (holdReason) return '';
  if (category !== 'service_status' || !ticket) return '';
  const greeting = 'Hello,';
  if (ticket.status === 'scheduled' && ticket.visit_date && ticket.slot) {
    return `${greeting}\nOur field-service export (updated ${ticket.exported_at}) shows ticket ${ticket.ticket} for ${ticket.product} scheduled on ${ticket.visit_date}, ${ticket.slot}. This is the latest status in that export; we cannot confirm live technician location from it.\n\nPlease reply if this appointment no longer works for you.\nSupport`;
  }
  if (ticket.status === 'awaiting_part') {
    return `${greeting}\nThe latest export shows ticket ${ticket.ticket} for ${ticket.product} is awaiting a part. It does not include an estimated visit date. Our team will need to confirm the next update.\n\nSupport`;
  }
  if (ticket.status === 'unassigned') {
    return `${greeting}\nThe latest export shows ticket ${ticket.ticket} for ${ticket.product} has not yet been assigned a technician. We are asking the service team to confirm the next step.\n\nSupport`;
  }
  return '';
}

export function triage(inbox, tickets, exportedAt) {
  const byTicket = new Map(tickets.map((ticket) => [ticket.ticket, { ...ticket, exported_at: exportedAt }]));
  const counts = new Map();
  const found = inbox.map((message) => extractTicketIds(`${message.subject}\n${message.body}`));
  for (const ids of found) for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return inbox.map((message, index) => {
    const ids = found[index];
    const category = classify(message);
    const ticket = ids.length === 1 ? byTicket.get(ids[0]) ?? null : null;
    const holdReason = needsAgent(category, message, ticket, ticket ? counts.get(ticket.ticket) : 0, ids);
    return {
      id: message.id, received: message.received, subject: message.subject, body: message.body,
      category, ticket_id: ticket?.ticket ?? ids[0] ?? null, ticket: ticket ?? null,
      disposition: holdReason ? 'human_review' : 'draft_for_review', reason: holdReason || 'Routine service-status request matched to a ticket; verify the export is still current.',
      draft: makeDraft(message, category, ticket, holdReason), send_automatically: false,
    };
  });
}

function csvCell(value) { return `"${String(value ?? '').replaceAll('"', '""')}"`; }
function toCsv(rows) {
  const columns = ['id','received','subject','body','category','ticket_id','disposition','reason','draft','send_automatically'];
  return [columns.join(','), ...rows.map((row) => columns.map((key) => csvCell(row[key])).join(','))].join('\n') + '\n';
}

async function main() {
  const inboxPath = path.resolve(process.argv[2] ?? path.join(root, 'data/client-inbox.json'));
  const ticketsPath = path.resolve(process.argv[3] ?? path.join(root, 'data/tickets.json'));
  const outDir = path.resolve(process.argv[4] ?? path.join(root, 'output'));
  const [clientData, ticketData] = await Promise.all([
    readFile(inboxPath, 'utf8').then(JSON.parse), readFile(ticketsPath, 'utf8').then(JSON.parse),
  ]);
  const messages = Array.isArray(clientData) ? clientData : clientData.inbox;
  const tickets = Array.isArray(ticketData) ? ticketData : ticketData.tickets;
  const exportedAt = ticketData.exported_at ?? ticketData.open_tickets_export?.exported_at ?? 'unknown';
  if (!Array.isArray(messages) || !Array.isArray(tickets)) throw new Error('Inbox and tickets must contain JSON arrays.');
  const rows = triage(messages, tickets, exportedAt);
  await mkdir(outDir, { recursive: true });
  await Promise.all([
    writeFile(path.join(outDir, 'triage.json'), `${JSON.stringify(rows, null, 2)}\n`),
    writeFile(path.join(outDir, 'triage.csv'), toCsv(rows)),
    writeFile(path.join(root, 'site/triage.json'), `${JSON.stringify(rows, null, 2)}\n`),
  ]);
  const held = rows.filter((r) => r.disposition === 'human_review').length;
  console.log(`Processed ${rows.length} messages: ${held} for human review, ${rows.length-held} drafts for review. No messages sent.`);
  console.log(`Wrote ${path.join(outDir, 'triage.csv')} and triage.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
