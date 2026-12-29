'use strict';
const $ = (id) => document.getElementById(id);
let token = localStorage.getItem('ajaia_token') || '';
let me = null, current = null, saveTimer = null;

function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  setTimeout(() => t.className = '', 3200);
}
async function api(method, path, body) {
  const r = await fetch(path, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || ('Request failed (' + r.status + ')'));
  return data;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const SEED = ['sanskar@demo', 'priya@demo', 'rahul@demo'];
$('seedBtns').innerHTML = SEED.map(e => `<button type="button" data-email="${e}">${e}</button>`).join('');
$('seedBtns').addEventListener('click', (e) => {
  const em = e.target.dataset && e.target.dataset.email;
  if (em) { $('email').value = em; $('password').value = 'demo123'; }
});

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const d = await api('POST', '/api/login', { email: $('email').value, password: $('password').value });
    token = d.token; me = d.user; localStorage.setItem('ajaia_token', token);
    showApp();
  } catch (err) { toast(err.message, true); }
});
$('logout').addEventListener('click', () => {
  token = ''; me = null; current = null; localStorage.removeItem('ajaia_token');
  $('appView').hidden = true; $('loginView').hidden = false;
});

async function showApp() {
  $('loginView').hidden = true; $('appView').hidden = false;
  $('who').textContent = me.name + ' (' + me.email + ')';
  await loadDocs();
}
function docItem(d) {
  const when = new Date(d.updated_at).toLocaleString();
  const sub = d.role === 'owner' ? 'Owned by me' : `Shared by ${esc(d.owner.name)} · ${d.role}`;
  return `<div class="docItem ${current && current.id === d.id ? 'active' : ''}" data-id="${d.id}">
    <div class="t">${esc(d.title)}</div><div class="m">${sub} · ${when}</div></div>`;
}
let allDocs = { owned: [], shared: [] };
async function loadDocs() {
  try {
    allDocs = await api('GET', '/api/docs');
    renderLists();
  } catch (err) { toast(err.message, true); }
}
function renderLists() {
  const q = $('search').value.trim().toLowerCase();
  const f = (arr) => arr.filter(d => d.title.toLowerCase().includes(q));
  const owned = f(allDocs.owned), shared = f(allDocs.shared);
  $('ownedList').innerHTML = owned.length ? owned.map(docItem).join('') : '<div class="empty">No documents yet</div>';
  $('sharedList').innerHTML = shared.length ? shared.map(docItem).join('') : '<div class="empty">Nothing shared with you yet</div>';
}
$('search').addEventListener('input', renderLists);
document.querySelector('aside').addEventListener('click', (e) => {
  const el = e.target.closest('.docItem');
  if (el) openDoc(Number(el.dataset.id));
});

async function openDoc(id) {
  try {
    const { doc } = await api('GET', '/api/docs/' + id);
    current = doc;
    $('emptyState').hidden = true; $('editorPane').hidden = false;
    $('docTitle').value = doc.title;
    $('editor').innerHTML = doc.content;
    $('roleBadge').textContent = doc.role === 'owner' ? 'Owner' : (doc.role === 'editor' ? 'Editor' : 'Viewer');
    const canEdit = doc.role !== 'viewer';
    $('editor').contentEditable = canEdit;
    $('docTitle').disabled = !canEdit;
    $('toolbar').style.display = canEdit ? '' : 'none';
    $('shareBtn').style.display = doc.role === 'owner' ? '' : 'none';
    $('deleteBtn').style.display = doc.role === 'owner' ? '' : 'none';
    $('sharePanel').hidden = true;
    $('saveStatus').textContent = canEdit ? 'Saved' : 'Read-only';
    renderShareList(); renderLists();
  } catch (err) { toast(err.message, true); }
}
function renderShareList() {
  if (!current) return;
  const rows = [`<div>👑 ${esc(current.owner.name)} (${esc(current.owner.email)}) — owner</div>`]
    .concat(current.shares.map(s => `<div>• ${esc(s.name)} (${esc(s.email)}) — ${s.role}</div>`));
  $('shareList').innerHTML = rows.join('');
}

$('newDoc').addEventListener('click', async () => {
  try {
    const { doc } = await api('POST', '/api/docs', { title: 'Untitled document', content: '<p></p>' });
    await loadDocs(); await openDoc(doc.id);
    $('docTitle').focus(); $('docTitle').select();
  } catch (err) { toast(err.message, true); }
});
$('fileInput').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  if (!/\.(txt|md|docx)$/i.test(file.name)) return toast('Unsupported file type. Supported: .txt, .md, .docx', true);
  if (file.size > 5 * 1024 * 1024) return toast('File too large (max 5 MB)', true);
  try {
    const buf = await file.arrayBuffer();
    let bin = ''; const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    const { doc } = await api('POST', '/api/upload', { filename: file.name, dataBase64: btoa(bin) });
    toast('Imported "' + doc.title + '"');
    await loadDocs(); await openDoc(doc.id);
  } catch (err) { toast(err.message, true); }
});

function queueSave() {
  if (!current || current.role === 'viewer') return;
  $('saveStatus').textContent = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 700);
}
async function save() {
  if (!current) return;
  try {
    const { doc } = await api('PUT', '/api/docs/' + current.id,
      { title: $('docTitle').value, content: $('editor').innerHTML });
    current = doc; $('saveStatus').textContent = 'Saved ✓';
    loadDocs();
  } catch (err) { $('saveStatus').textContent = 'Save failed'; toast(err.message, true); }
}
$('editor').addEventListener('input', queueSave);
$('docTitle').addEventListener('input', queueSave);

$('toolbar').addEventListener('click', (e) => {
  const cmd = e.target.closest('button') && e.target.closest('button').dataset.cmd;
  if (!cmd) return;
  document.execCommand(cmd, false, null);
  $('editor').focus(); queueSave();
});
$('blockSel').addEventListener('change', (e) => {
  document.execCommand('formatBlock', false, e.target.value);
  $('editor').focus(); queueSave();
});

$('shareBtn').addEventListener('click', () => { $('sharePanel').hidden = !$('sharePanel').hidden; });
$('doShare').addEventListener('click', async () => {
  const email = $('shareEmail').value.trim();
  if (!email) return toast('Enter the email of a seeded user, e.g. priya@demo', true);
  try {
    const { doc } = await api('POST', `/api/docs/${current.id}/share`, { email, role: $('shareRole').value });
    current = doc; renderShareList();
    toast(`Shared with ${email} as ${$('shareRole').value}`);
    $('shareEmail').value = '';
  } catch (err) { toast(err.message, true); }
});
$('deleteBtn').addEventListener('click', async () => {
  if (!confirm('Delete "' + current.title + '" permanently?')) return;
  try {
    await api('DELETE', '/api/docs/' + current.id);
    current = null; $('editorPane').hidden = true; $('emptyState').hidden = false;
    toast('Document deleted'); loadDocs();
  } catch (err) { toast(err.message, true); }
});

// restore session
(async () => {
  if (!token) return;
  try { const d = await api('GET', '/api/me'); me = d.user; showApp(); }
  catch { token = ''; localStorage.removeItem('ajaia_token'); }
})();
