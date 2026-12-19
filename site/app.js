const $ = (selector) => document.querySelector(selector);
let rows = [];
let activeFilter = 'all';
let selectedId = null;

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function visibleRows() {
  const query = $('#search').value.trim().toLowerCase();
  return rows.filter((row) => (activeFilter === 'all' || row.disposition === activeFilter)
    && (!query || `${row.id} ${row.subject} ${row.body} ${row.ticket_id ?? ''}`.toLowerCase().includes(query)));
}
function renderList() {
  const visible = visibleRows();
  $('#queueCount').textContent = `${visible.length} message${visible.length === 1 ? '' : 's'} shown`;
  $('#list').innerHTML = visible.map((row) => `<button class="item ${selectedId === row.id ? 'selected' : ''}" data-id="${escapeHtml(row.id)}">
    <div class="item-top"><span class="item-id">${escapeHtml(row.id)} ${row.ticket_id ? `· ${escapeHtml(row.ticket_id)}` : ''}</span><span class="pill ${row.disposition}">${row.disposition === 'human_review' ? 'AGENT REVIEW' : 'DRAFT READY'}</span></div>
    <h3>${escapeHtml(row.subject)}</h3><div class="item-preview">${escapeHtml(row.body)}</div>
    <div class="item-bottom"><span>${escapeHtml(row.category.replaceAll('_',' '))}</span><span>${row.ticket ? escapeHtml(row.ticket.status.replaceAll('_',' ')) : 'no ticket match'}</span></div>
  </button>`).join('') || '<div class="empty"><h3>No matching messages</h3><p>Try a different search or filter.</p></div>';
  document.querySelectorAll('.item[data-id]').forEach((button) => button.addEventListener('click', () => select(button.dataset.id)));
}
function renderDetail(row) {
  const ticket = row.ticket;
  $('#detail').innerHTML = `<div class="detail-top"><span class="pill ${row.disposition}">${row.disposition === 'human_review' ? 'AGENT REVIEW' : 'DRAFT READY'}</span><span class="item-id">${escapeHtml(row.id)}</span></div>
    <h2>${escapeHtml(row.subject)}</h2><div class="metadata">Received ${escapeHtml(row.received)}<br>${row.ticket_id ? `Reference ${escapeHtml(row.ticket_id)}` : 'No ticket reference'}</div>
    <div class="section-label">CUSTOMER MESSAGE</div><div class="message">${escapeHtml(row.body)}</div>
    ${ticket ? `<div class="section-label">MATCHED TICKET · EXPORT ${escapeHtml(ticket.exported_at)}</div><div class="ticket"><div class="ticket-row"><b>${escapeHtml(ticket.ticket)} · ${escapeHtml(ticket.product)}</b><span>${escapeHtml(ticket.status.replaceAll('_',' '))}</span></div><div class="ticket-row"><span>Visit</span><span>${ticket.visit_date ? `${escapeHtml(ticket.visit_date)} · ${escapeHtml(ticket.slot ?? '')}` : 'No date in export'}</span></div></div>` : ''}
    <div class="section-label">ROUTING REASON</div><div class="reason">${escapeHtml(row.reason)}</div>
    <div class="section-label">SUGGESTED REPLY</div>${row.draft ? `<div class="reply">${escapeHtml(row.draft)}</div>` : '<div class="no-draft">No reply drafted. Review the case and compose a response with the right team.</div>'}`;
}
function select(id) { selectedId = id; const row = rows.find((item) => item.id === id); renderList(); renderDetail(row); }
async function init() {
  try {
    const response = await fetch('triage.json');
    if (!response.ok) throw new Error('Could not load triage output.');
    rows = await response.json();
    const held = rows.filter((r) => r.disposition === 'human_review').length;
    $('#total').textContent = rows.length;
    $('#held').textContent = held;
    $('#drafts').textContent = rows.length - held;
    $('#matched').textContent = rows.filter((r) => r.ticket).length;
    $('#allCount').textContent = rows.length;
    $('#humanCount').textContent = held;
    $('#draftCount').textContent = rows.length - held;
    renderList();
    const firstDraft = rows.find((r) => r.disposition === 'draft_for_review');
    if (firstDraft) select(firstDraft.id);
  } catch (error) { $('#queueCount').textContent = error.message; }
}
document.querySelectorAll('.filter').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('.filter').forEach((item) => item.classList.toggle('active', item === button));
  activeFilter = button.dataset.filter; renderList();
}));
$('#search').addEventListener('input', renderList);
init();
