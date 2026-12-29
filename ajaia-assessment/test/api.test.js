'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');

process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ajaia-')), 'test.db');
const { server, mdToHtml, sanitize } = require('../server.js');

let base;
before(async () => { await new Promise(r => server.listen(0, r)); base = 'http://127.0.0.1:' + server.address().port; });
after(() => server.close());

async function call(method, p, token, body) {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
async function login(email) {
  const r = await call('POST', '/api/login', null, { email, password: 'demo123' });
  assert.equal(r.status, 200, 'login ' + email);
  return r.data.token;
}

test('auth: bad password rejected, seeded login works', async () => {
  assert.equal((await call('POST', '/api/login', null, { email: 'sanskar@demo', password: 'wrong' })).status, 401);
  assert.equal((await call('GET', '/api/docs', null)).status, 401);
  await login('sanskar@demo');
});

test('create, edit, persistence of formatting', async () => {
  const t = await login('sanskar@demo');
  const c = await call('POST', '/api/docs', t, { title: 'Test Doc', content: '<h1>Hi</h1><p><b>bold</b></p>' });
  assert.equal(c.status, 201);
  const id = c.data.doc.id;
  const u = await call('PUT', '/api/docs/' + id, t, { title: 'Renamed', content: '<p><i>italic</i></p><ul><li>one</li></ul>' });
  assert.equal(u.status, 200);
  const g = await call('GET', '/api/docs/' + id, t);
  assert.equal(g.data.doc.title, 'Renamed');
  assert.match(g.data.doc.content, /<i>italic<\/i>/);
  assert.match(g.data.doc.content, /<li>one<\/li>/);
});

test('sharing: editor can edit, viewer cannot, stranger denied', async () => {
  const owner = await login('sanskar@demo');
  const priya = await login('priya@demo');
  const rahul = await login('rahul@demo');
  const c = await call('POST', '/api/docs', owner, { title: 'Shared Doc', content: '<p>x</p>' });
  const id = c.data.doc.id;
  // stranger denied before sharing
  assert.equal((await call('GET', '/api/docs/' + id, rahul)).status, 403);
  // share as editor to priya, viewer to rahul
  assert.equal((await call('POST', `/api/docs/${id}/share`, owner, { email: 'priya@demo', role: 'editor' })).status, 200);
  assert.equal((await call('POST', `/api/docs/${id}/share`, owner, { email: 'rahul@demo', role: 'viewer' })).status, 200);
  // appears under shared, not owned, for priya
  const list = await call('GET', '/api/docs', priya);
  assert.ok(list.data.shared.some(d => d.id === id && d.role === 'editor'));
  assert.ok(!list.data.owned.some(d => d.id === id));
  // editor can edit, viewer cannot, non-owner cannot share/delete
  assert.equal((await call('PUT', '/api/docs/' + id, priya, { content: '<p>edited by priya</p>' })).status, 200);
  assert.equal((await call('PUT', '/api/docs/' + id, rahul, { content: '<p>nope</p>' })).status, 403);
  assert.equal((await call('POST', `/api/docs/${id}/share`, priya, { email: 'rahul@demo', role: 'editor' })).status, 403);
  assert.equal((await call('DELETE', '/api/docs/' + id, priya)).status, 403);
  // unknown share target gives clear error
  const bad = await call('POST', `/api/docs/${id}/share`, owner, { email: 'nobody@demo', role: 'editor' });
  assert.equal(bad.status, 404); assert.match(bad.data.error, /No user found/);
});

test('upload: txt/md import works, unsupported type rejected', async () => {
  const t = await login('sanskar@demo');
  const md = Buffer.from('# Title\n\nSome **bold** text\n\n- a\n- b\n').toString('base64');
  const r = await call('POST', '/api/upload', t, { filename: 'notes.md', dataBase64: md });
  assert.equal(r.status, 201);
  assert.equal(r.data.doc.title, 'notes');
  assert.match(r.data.doc.content, /<h1>Title<\/h1>/);
  assert.match(r.data.doc.content, /<b>bold<\/b>/);
  const bad = await call('POST', '/api/upload', t, { filename: 'x.pdf', dataBase64: md });
  assert.equal(bad.status, 400); assert.match(bad.data.error, /Supported: .txt, .md, .docx/);
});

test('unit: markdown conversion and HTML sanitizing', () => {
  assert.match(mdToHtml('## Head\n1. first\n2. second'), /<h2>Head<\/h2>[\s\S]*<ol>/);
  const clean = sanitize('<p onclick="x()">hi</p><script>alert(1)</script>');
  assert.ok(!clean.includes('script') && !clean.includes('onclick'));
});
