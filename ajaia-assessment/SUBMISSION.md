# Submission — Sanskar Arvind Hadole

**Assignment:** Lightweight collaborative document editor (Google Docs inspired)

## Contents of this folder
| Item | Description |
|---|---|
| `server.js`, `public/`, `package.json` | Source code (zero npm dependencies, Node 22+) |
| `test/api.test.js` | Automated tests — run `npm test` |
| `README.md` | Setup/run/test instructions + seeded credentials |
| `ARCHITECTURE.md` | Architecture note, decisions, limitations |
| `AI_WORKFLOW.md` | AI-Native Workflow Note |
| `render.yaml` | One-click Render deployment config |
| `LIVE_URL.txt` | Deployed app URL |
| `VIDEO_URL.txt` | Walkthrough video URL |
| `screenshots/` | UI screenshots (login, editor, sharing) |
| `docs/index.html` | Static demo build (demo mode, localStorage) |
| `walkthrough.mp4` | 4m16s walkthrough video (in Drive folder) |
| `VIDEO_SCRIPT.md` | Walkthrough narration script |

## Live demo & source
- **Live demo (demo mode):** https://htmlpreview.github.io/?https://github.com/sanskar9881/3D-Sanskarhadole.in/blob/main/ajaia-assessment/docs/index.html
  Static build mirroring the app client-side — localStorage persistence, seeded users, sharing simulated
  in-browser. Clearly labelled demo mode in the UI.
- **Source:** https://github.com/sanskar9881/3D-Sanskarhadole.in/tree/main/ajaia-assessment
- **Full server:** `node server.js` (Node 22+, zero dependencies) or Render via `render.yaml`.
  This is the real implementation: SQLite persistence, server-enforced editor/viewer permissions.

## Seeded test users
Password for all: **`demo123`** — `sanskar@demo`, `priya@demo`, `rahul@demo`.
A sample document owned by Sanskar is pre-shared with Priya (editor) so sharing is visible immediately.

## What works
- Create / rename / edit / delete / reopen documents, with autosave and save-status indicator
- Rich text: bold, italic, underline, Heading 1–3, bulleted + numbered lists, undo/redo
- File upload import: **.txt, .md, .docx** → new editable document (formatting preserved);
  unsupported types / >5 MB rejected with clear errors
- Sharing: owner grants editor/viewer access by email; "My documents" vs "Shared with me"
  clearly separated with owner + role labels; viewers read-only (server-enforced)
- Persistence: SQLite — documents, formatting and shares survive refresh and restart
- Search documents by title; validation + error toasts throughout
- 5 automated tests passing (`npm test`)

## Incomplete / deliberately out of scope
- Real-time co-editing (currently last-write-wins autosave)
- Real signup/auth (seeded mocked users, as allowed by the brief)
- `.docx` tables/images import, comments, version history

## If I had another 2–4 hours
1. Real-time collaboration with Yjs (CRDT) + presence indicators (~2 hrs)
2. Version history with restore (~1 hr)
3. `.docx` table import + export document back to .md/.docx (~1 hr)

## Run it yourself
```bash
node server.js        # then open http://localhost:3000
npm test              # automated tests
```
