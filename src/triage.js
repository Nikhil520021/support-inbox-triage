import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const norm = (s) => `${s ?? ''}`.toLowerCase();

const rules = [
  ['security', /\b(hack|security|sign-in code|unauthori[sz]ed|don't recognize|did not place|fraud|account is locked)\b/i],
  ['billing', /\b(refund|charge|charged|billing|invoice|payment|subscription|cancel)\b/i],
  ['account_change', /\b(change my account email|change.*address|update email|data export|account data|reset password)\b/i],
  ['delivery', /\b(order|delivery|delivered|package|shipping|carrier|tracking)\b/i],
  ['product_issue', /\b(crash|broken|stopped working|damaged|warranty|error|not working)\b/i],
  ['policy_question', /\b(return|return window|promo code|plan|features|dark mode)\b/i],
  ['escalation', /\b(manager|supervisor|unhappy|unacceptable|complaint)\b/i],
  ['positive_feedback', /\b(thanks|thank you|works great|sorted it out)\b/i],
];
const sensitive = /\b(hack|security|sign-in code|unauthori[sz]ed|don't recognize|did not place|fraud|refund|charged|charge|billing|payment|subscription|cancel|account is locked|change.*email|data export|account data|manager|supervisor|guarantee|guaranteed|legal|lawsuit|injur|medical)\b/i;

function classify(message, ticket) {
  const text = `${message.subject} ${message.body}`;
  const category = rules.find(([, pattern]) => pattern.test(text))?.[0] ?? 'other';
  const priority = ticket?.priority ?? 'normal';
  const needsHuman = sensitive.test(text) || ['high', 'urgent'].includes(priority) || !ticket;
  const reason = !ticket ? 'No matching ticket; verify identity and context.'
    : ['high', 'urgent'].includes(priority) ? `Ticket priority is ${priority}; route to an agent.`
    : sensitive.test(text) ? 'Sensitive request or action; an agent must verify and decide.'
    : 'Routine acknowledgement can be reviewed before sending.';
  return { category, priority, disposition: needsHuman ? 'human_review' : 'draft_for_review', reason };
}

function draft(message, category, ticket) {
  const greeting = `Hi ${message.from.split('@')[0]},`;
  if (category === 'positive_feedback') return `${greeting}\n\nThanks for letting us know. I’m glad the replacement is working well.\n\nBest,\nSupport`;
  // No operational actions, policy promises, or account-specific facts are asserted.
  const topic = ({ delivery: 'your delivery question', product_issue: 'the issue you reported', billing: 'your billing question', account_change: 'your account request', policy_question: 'your question', escalation: 'your request', security: 'your security concern' })[category] ?? 'your message';
  const status = ticket ? `We’ve linked this to support ticket ${ticket.id}.` : 'We could not match this message to a support ticket.';
  return `${greeting}\n\nThanks for contacting us about ${topic}. ${status} A support agent will review the details and follow up.\n\nBest,\nSupport`;
}

export function triage(messages, tickets) {
  const byId = new Map(tickets.map((ticket) => [ticket.id, ticket]));
  return messages.map((message) => {
    const ticket = byId.get(message.ticket_id);
    const result = classify(message, ticket);
    return { ...message, ticket: ticket ?? null, ...result, draft: draft(message, result.category, ticket), send_automatically: false };
  });
}

function csvCell(value) { return `"${String(value ?? '').replaceAll('"', '""')}"`; }
function toCsv(rows) {
  const columns = ['id','from','subject','ticket_id','category','priority','disposition','reason','draft','send_automatically'];
  return [columns.join(','), ...rows.map((row) => columns.map((key) => csvCell(row[key])).join(','))].join('\n') + '\n';
}

async function main() {
  const inboxPath = path.resolve(process.argv[2] ?? path.join(root, 'data/client-inbox.json'));
  const ticketsPath = path.resolve(process.argv[3] ?? path.join(root, 'data/tickets.json'));
  const outDir = path.resolve(process.argv[4] ?? path.join(root, 'output'));
  const [inbox, tickets] = await Promise.all([
    readFile(inboxPath, 'utf8').then(JSON.parse), readFile(ticketsPath, 'utf8').then(JSON.parse),
  ]);
  if (!Array.isArray(inbox) || !Array.isArray(tickets)) throw new Error('Inbox and tickets must be JSON arrays.');
  const rows = triage(inbox, tickets);
  await mkdir(outDir, { recursive: true });
  await Promise.all([
    writeFile(path.join(outDir, 'triage.json'), `${JSON.stringify(rows, null, 2)}\n`),
    writeFile(path.join(outDir, 'triage.csv'), toCsv(rows)),
  ]);
  const held = rows.filter((r) => r.disposition === 'human_review').length;
  console.log(`Processed ${rows.length} messages: ${held} for human review, ${rows.length-held} routine drafts. No messages sent.`);
  console.log(`Wrote ${path.join(outDir, 'triage.csv')} and triage.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
