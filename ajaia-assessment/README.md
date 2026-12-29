# Ajaia Docs — Collaborative Document Editor

A lightweight Google Docs–inspired editor built for the AJAIA AI-Native Assessment.
Zero npm dependencies: plain Node.js (>= 22) server, built-in SQLite (`node:sqlite`),
vanilla JS frontend with a `contenteditable` rich-text editor.

## Features
- **Documents:** create, rename (edit title inline), edit, delete, reopen; autosave (700 ms debounce) with save status; search by title.
- **Rich text:** bold, italic, underline, Heading 1/2/3 + normal text, bulleted and numbered lists, undo/redo.
- **Upload / import:** `.txt`, `.md`, `.docx` files are converted into a new editable document
  (Markdown headings/bold/italic/lists and Word heading/bold/italic/underline styles are preserved).
  Unsupported types and files over 5 MB are rejected with a clear error.
- **Sharing:** every document has an owner. The owner can grant **editor** or **viewer** access by email.
  The sidebar clearly separates **My documents** from **Shared with me**, with owner name and your role shown.
  Viewers are read-only (enforced on the server, not just in the UI).
- **Persistence:** SQLite database (`data.db`) — documents, formatting and shares survive refresh and server restart.
- **Validation / errors:** login, upload type/size, unknown share email, permission denials all return clear messages shown as toasts.

## Seeded test users (mocked auth)
Password for all users: **`demo123`**

| Name | Email |
|---|---|
| Sanskar Hadole | `sanskar@demo` |
| Priya Sharma | `priya@demo` |
| Rahul Verma | `rahul@demo` |

A sample document ("Welcome to Ajaia Docs") is seeded, owned by Sanskar and shared with Priya as editor,
so sharing is demonstrable immediately: log in as Priya to see it under "Shared with me".

## Run locally
```bash
# Requires Node.js 22+ (uses built-in node:sqlite). No npm install needed — zero dependencies.
node server.js
# open http://localhost:3000
```
Optional env vars: `PORT` (default 3000), `DB_PATH` (default `./data.db`).

## Run tests
```bash
npm test
```
5 automated tests (Node's built-in test runner) cover: auth rejection/acceptance,
create/edit/persistence of formatting, sharing roles (editor can edit, viewer cannot,
stranger gets 403, non-owner cannot share/delete), txt/md upload + unsupported-type rejection,
and Markdown conversion / HTML sanitizing.

## Live demo
**Demo (static build, demo mode):** https://htmlpreview.github.io/?https://github.com/sanskar9881/3D-Sanskarhadole.in/blob/main/ajaia-assessment/docs/index.html
The demo mirrors the app client-side: data persists in your browser (localStorage), seeded users
`sanskar@demo` / `priya@demo` / `rahul@demo` (password `demo123`), sharing simulated between them.
The full server version below is the real implementation (SQLite + server-enforced permissions).
Source: https://github.com/sanskar9881/3D-Sanskarhadole.in/tree/main/ajaia-assessment

## Deploy
The app is a single Node process with a local SQLite file, so it deploys anywhere Node runs:
- **Render:** push this folder to GitHub, create a Web Service from the repo — `render.yaml` is included
  (build: none, start: `node server.js`). Note: on Render's free tier the disk is ephemeral, so the
  database resets on redeploy/restart; seeded users and the sample doc are recreated automatically.
- **Railway / Fly.io / any VPS:** start command `node server.js`, set `PORT` if required by the platform.
- Serverless platforms (e.g. Vercel functions) are **not** suitable as-is because SQLite needs a persistent
  local file; a hosted Postgres would be the change needed there (see ARCHITECTURE.md).

## Project structure
```
server.js          API + static server + import converters (txt/md/docx) + sanitizer
public/index.html  UI shell (login, sidebar, editor, share panel)
public/app.js      frontend logic (auth, autosave, toolbar, sharing, upload)
public/style.css   styling
test/api.test.js   automated API tests
render.yaml        Render deployment config
```
