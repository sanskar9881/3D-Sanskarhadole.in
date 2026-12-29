'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data.db');
const PUBLIC = path.join(__dirname, 'public');

const db = new DatabaseSync(DB_PATH);
db.exec(`
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, pass_hash TEXT);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER);
CREATE TABLE IF NOT EXISTS documents (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER, title TEXT, content TEXT, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS shares (doc_id INTEGER, user_id INTEGER, role TEXT, PRIMARY KEY(doc_id,user_id));
`);
const hash = (p) => crypto.createHash('sha256').update('ajaia-demo-salt:' + p).digest('hex');
const SEED = [
  ['Sanskar Hadole', 'sanskar@demo'],
  ['Priya Sharma', 'priya@demo'],
  ['Rahul Verma', 'rahul@demo'],
];
for (const [name, email] of SEED) {
  db.prepare('INSERT OR IGNORE INTO users(name,email,pass_hash) VALUES(?,?,?)').run(name, email, hash('demo123'));
}
// Seed a sample shared doc once
if (!db.prepare('SELECT id FROM documents LIMIT 1').get()) {
  const sanskar = db.prepare('SELECT id FROM users WHERE email=?').get('sanskar@demo');
  const priya = db.prepare('SELECT id FROM users WHERE email=?').get('priya@demo');
  const now = new Date().toISOString();
  const r = db.prepare('INSERT INTO documents(owner_id,title,content,created_at,updated_at) VALUES(?,?,?,?,?)')
    .run(sanskar.id, 'Welcome to Ajaia Docs',
      '<h1>Welcome</h1><p>This is a <b>seeded</b> document shared with Priya as <i>editor</i>.</p><ul><li>Try bold, italic, underline</li><li>Make headings and lists</li><li>Upload a .txt, .md or .docx file</li></ul>',
      now, now);
  db.prepare('INSERT INTO shares(doc_id,user_id,role) VALUES(?,?,?)').run(Number(r.lastInsertRowid), priya.id, 'editor');
}

function sanitize(html) {
  if (typeof html !== 'string') return '';
  return html.slice(0, 500000)
    .replace(/<\s*(script|style|iframe|object|embed|form)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1="#"');
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function mdToHtml(md) {
  const lines = md.split(/\r?\n/); let html = '', inUl = false, inOl = false;
  const inline = (t) => esc(t)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>')
    .replace(/__([^_]+)__/g, '<b>$1</b>').replace(/_([^_]+)_/g, '<i>$1</i>');
  for (const line of lines) {
    const h = line.match(/^(#{1,3})\s+(.*)/);
    const ul = line.match(/^\s*[-*]\s+(.*)/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)/);
    if (!ul && inUl) { html += '</ul>'; inUl = false; }
    if (!ol && inOl) { html += '</ol>'; inOl = false; }
    if (h) html += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
    else if (ul) { if (!inUl) { html += '<ul>'; inUl = true; } html += `<li>${inline(ul[1])}</li>`; }
    else if (ol) { if (!inOl) { html += '<ol>'; inOl = true; } html += `<li>${inline(ol[1])}</li>`; }
    else if (line.trim()) html += `<p>${inline(line)}</p>`;
  }
  if (inUl) html += '</ul>'; if (inOl) html += '</ol>';
  return html || '<p></p>';
}
function txtToHtml(txt) {
  return txt.split(/\r?\n/).map(l => l.trim() ? `<p>${esc(l)}</p>` : '').join('') || '<p></p>';
}
// Minimal ZIP reader (docx = zip) using zlib inflate
function unzipEntry(buf, wanted) {
  // find End of Central Directory
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i > buf.length - 66000; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Invalid .docx (not a zip file)');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    if (name === wanted) {
      const lNameLen = buf.readUInt16LE(localOff + 26);
      const lExtraLen = buf.readUInt16LE(localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const comp = buf.subarray(dataStart, dataStart + compSize);
      if (method === 0) return comp;
      if (method === 8) return zlib.inflateRawSync(comp);
      throw new Error('Unsupported .docx compression');
    }
    off += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error('Invalid .docx (word/document.xml not found)');
}
function docxToHtml(buf) {
  const xml = unzipEntry(buf, 'word/document.xml').toString('utf8');
  const paras = xml.split(/<w:p[\s>]/).slice(1);
  let html = '';
  for (const p of paras) {
    const style = (p.match(/<w:pStyle w:val="([^"]+)"/) || [])[1] || '';
    const runs = [...p.matchAll(/<w:r[\s>]([\s\S]*?)<\/w:r>/g)];
    let inner = '';
    if (!runs.length) {
      inner = [...p.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(m => esc(m[1])).join('');
    }
    for (const r of runs) {
      const text = [...r[1].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(m => esc(m[1])).join('');
      if (!text) continue;
      let t = text;
      if (/<w:b[\s/>]/.test(r[1])) t = `<b>${t}</b>`;
      if (/<w:i[\s/>]/.test(r[1])) t = `<i>${t}</i>`;
      if (/<w:u[\s/>]/.test(r[1])) t = `<u>${t}</u>`;
      inner += t;
    }
    if (!inner.trim()) continue;
    const hm = style.match(/Heading([1-3])/i);
    html += hm ? `<h${hm[1]}>${inner}</h${hm[1]}>` : `<p>${inner}</p>`;
  }
  return html || '<p></p>';
}

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 8 * 1024 * 1024) reject(new Error('File/body too large (max 8 MB)')); else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch { reject(new Error('Invalid JSON body')); } });
    req.on('error', reject);
  });
}
function authUser(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  return db.prepare('SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?').get(token) || null;
}
function docAccess(docId, userId) {
  const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(docId);
  if (!doc) return null;
  if (doc.owner_id === userId) return { doc, role: 'owner' };
  const s = db.prepare('SELECT role FROM shares WHERE doc_id=? AND user_id=?').get(docId, userId);
  return s ? { doc, role: s.role } : { doc, role: null };
}
function docView(doc, role) {
  const owner = db.prepare('SELECT name,email FROM users WHERE id=?').get(doc.owner_id);
  const shares = db.prepare('SELECT u.name,u.email,s.role FROM shares s JOIN users u ON u.id=s.user_id WHERE s.doc_id=?').all(doc.id);
  return { id: doc.id, title: doc.title, content: doc.content, role, owner, shares, updated_at: doc.updated_at, created_at: doc.created_at };
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (p === '/api/login' && req.method === 'POST') {
      const { email, password } = await readBody(req);
      if (!email || !password) return send(res, 400, { error: 'Email and password are required' });
      const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(email).trim().toLowerCase());
      if (!u || u.pass_hash !== hash(password)) return send(res, 401, { error: 'Invalid email or password' });
      const token = crypto.randomBytes(24).toString('hex');
      db.prepare('INSERT INTO sessions(token,user_id) VALUES(?,?)').run(token, u.id);
      return send(res, 200, { token, user: { id: u.id, name: u.name, email: u.email } });
    }
    if (p.startsWith('/api/')) {
      const user = authUser(req);
      if (!user) return send(res, 401, { error: 'Please log in first' });
      if (p === '/api/me') return send(res, 200, { user });
      if (p === '/api/users') return send(res, 200, { users: db.prepare('SELECT name,email FROM users ORDER BY name').all() });
      if (p === '/api/docs' && req.method === 'GET') {
        const owned = db.prepare('SELECT * FROM documents WHERE owner_id=? ORDER BY updated_at DESC').all(user.id)
          .map(d => docView(d, 'owner'));
        const shared = db.prepare('SELECT d.*,s.role FROM documents d JOIN shares s ON s.doc_id=d.id WHERE s.user_id=? ORDER BY d.updated_at DESC').all(user.id)
          .map(d => docView(d, d.role));
        return send(res, 200, { owned, shared });
      }
      if (p === '/api/docs' && req.method === 'POST') {
        const { title, content } = await readBody(req);
        const t = String(title || 'Untitled document').trim().slice(0, 200) || 'Untitled document';
        const now = new Date().toISOString();
        const r = db.prepare('INSERT INTO documents(owner_id,title,content,created_at,updated_at) VALUES(?,?,?,?,?)')
          .run(user.id, t, sanitize(content || '<p></p>'), now, now);
        const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(Number(r.lastInsertRowid));
        return send(res, 201, { doc: docView(doc, 'owner') });
      }
      if (p === '/api/upload' && req.method === 'POST') {
        const { filename, dataBase64 } = await readBody(req);
        if (!filename || !dataBase64) return send(res, 400, { error: 'Choose a file to upload' });
        const ext = path.extname(filename).toLowerCase();
        if (!['.txt', '.md', '.docx'].includes(ext))
          return send(res, 400, { error: `Unsupported file type "${ext || 'unknown'}". Supported: .txt, .md, .docx` });
        const buf = Buffer.from(dataBase64, 'base64');
        if (buf.length > 5 * 1024 * 1024) return send(res, 400, { error: 'File too large (max 5 MB)' });
        let content;
        if (ext === '.txt') content = txtToHtml(buf.toString('utf8'));
        else if (ext === '.md') content = mdToHtml(buf.toString('utf8'));
        else content = docxToHtml(buf);
        const title = path.basename(filename, ext).slice(0, 200) || 'Imported document';
        const now = new Date().toISOString();
        const r = db.prepare('INSERT INTO documents(owner_id,title,content,created_at,updated_at) VALUES(?,?,?,?,?)')
          .run(user.id, title, sanitize(content), now, now);
        const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(Number(r.lastInsertRowid));
        return send(res, 201, { doc: docView(doc, 'owner') });
      }
      const m = p.match(/^\/api\/docs\/(\d+)(\/share)?$/);
      if (m) {
        const id = Number(m[1]);
        const acc = docAccess(id, user.id);
        if (!acc) return send(res, 404, { error: 'Document not found' });
        if (!acc.role) return send(res, 403, { error: 'You do not have access to this document' });
        if (m[2] === '/share' && req.method === 'POST') {
          if (acc.role !== 'owner') return send(res, 403, { error: 'Only the owner can share this document' });
          const { email, role } = await readBody(req);
          if (!['editor', 'viewer'].includes(role)) return send(res, 400, { error: 'Role must be editor or viewer' });
          const target = db.prepare('SELECT * FROM users WHERE email=?').get(String(email || '').trim().toLowerCase());
          if (!target) return send(res, 404, { error: `No user found with email ${email}. Try a seeded user (see login screen).` });
          if (target.id === user.id) return send(res, 400, { error: 'You already own this document' });
          db.prepare('INSERT INTO shares(doc_id,user_id,role) VALUES(?,?,?) ON CONFLICT(doc_id,user_id) DO UPDATE SET role=excluded.role')
            .run(id, target.id, role);
          return send(res, 200, { doc: docView(acc.doc, 'owner') });
        }
        if (req.method === 'GET') return send(res, 200, { doc: docView(acc.doc, acc.role) });
        if (req.method === 'PUT') {
          if (acc.role === 'viewer') return send(res, 403, { error: 'Viewers cannot edit this document' });
          const { title, content } = await readBody(req);
          const t = title !== undefined ? (String(title).trim().slice(0, 200) || 'Untitled document') : acc.doc.title;
          const c = content !== undefined ? sanitize(content) : acc.doc.content;
          db.prepare('UPDATE documents SET title=?,content=?,updated_at=? WHERE id=?').run(t, c, new Date().toISOString(), id);
          const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(id);
          return send(res, 200, { doc: docView(doc, acc.role) });
        }
        if (req.method === 'DELETE') {
          if (acc.role !== 'owner') return send(res, 403, { error: 'Only the owner can delete this document' });
          db.prepare('DELETE FROM shares WHERE doc_id=?').run(id);
          db.prepare('DELETE FROM documents WHERE id=?').run(id);
          return send(res, 200, { ok: true });
        }
      }
      return send(res, 404, { error: 'Not found' });
    }
    // static
    const file = p === '/' ? 'index.html' : p.slice(1);
    const full = path.join(PUBLIC, file);
    if (!full.startsWith(PUBLIC) || !fs.existsSync(full)) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'text/plain' });
    res.end(fs.readFileSync(full));
  } catch (e) {
    send(res, 400, { error: e.message || 'Something went wrong' });
  }
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Ajaia Docs running at http://localhost:${PORT}`));
}
module.exports = { server, sanitize, mdToHtml, txtToHtml, docxToHtml };
