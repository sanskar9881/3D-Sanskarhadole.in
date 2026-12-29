# Architecture Note

## Shape
One Node.js process serves both the static frontend and a small REST API.
No build step and no npm dependencies — everything uses Node built-ins
(`http`, `node:sqlite`, `crypto`, `zlib`). This keeps setup to a single command
(`node server.js`) and removes dependency/install failure modes during review.

```
Browser (vanilla JS, contenteditable editor)
   │  fetch + Bearer token
   ▼
server.js ── REST API ── SQLite (data.db)
   │                      users / sessions / documents / shares
   └── static files (public/)
```

## Data model
- `users(id, name, email UNIQUE, pass_hash)` — seeded demo users; passwords stored as salted SHA-256.
- `sessions(token, user_id)` — opaque random tokens issued at login, persisted so refresh keeps you logged in.
- `documents(id, owner_id, title, content HTML, created_at, updated_at)`
- `shares(doc_id, user_id, role)` — role is `editor` or `viewer`; ownership is implicit via `owner_id`.

## Key decisions
1. **Authorization on the server, every request.** A single `docAccess()` helper resolves
   owner/editor/viewer/none for each document; viewers get 403 on write, non-owners get 403 on
   share/delete, users with no access get 403 on read. The UI also hides controls, but never relies on that.
2. **Content stored as sanitized HTML.** The editor is `contenteditable` + `execCommand`
   (bold/italic/underline/lists/formatBlock). HTML is sanitized server-side on every save
   (script/style/iframe stripped, inline event handlers and `javascript:` URLs removed),
   so shared documents cannot inject script into another user's browser.
3. **Autosave with debounce.** Edits save after 700 ms idle with a visible Saving/Saved status —
   no explicit save button to forget, matching the Google Docs feel.
4. **Import converters server-side.** `.txt` → paragraphs; `.md` → headings/bold/italic/lists;
   `.docx` → the file is a ZIP, so I read `word/document.xml` with a small built-in ZIP reader
   (`zlib.inflateRawSync`) and map heading styles and bold/italic/underline runs to HTML.
   No external parser dependency needed for this scope.
5. **SQLite over a hosted DB.** The brief explicitly allows SQLite/local storage, and it makes
   persistence (refresh + restart) demonstrable with zero setup. Trade-off: single-instance only,
   and serverless hosts don't fit. The data-access code is small and isolated, so swapping to
   Postgres later means changing the queries in `server.js`, not the API or UI.

## API summary
| Method | Route | Who |
|---|---|---|
| POST | `/api/login` | anyone (seeded users) |
| GET | `/api/docs` | logged in → `{owned, shared}` |
| POST | `/api/docs` | logged in |
| GET/PUT/DELETE | `/api/docs/:id` | owner/editor read+write, viewer read, delete owner-only |
| POST | `/api/docs/:id/share` | owner only |
| POST | `/api/upload` | logged in (`.txt`/`.md`/`.docx`, ≤5 MB) |

## Known limitations / next steps
- No real-time co-editing (last-write-wins on autosave); operational transform/CRDT (e.g. Yjs) is the natural next step.
- Auth is seeded/mocked by design; production would need signup, password hashing with bcrypt/argon2, and email verification.
- `.docx` import covers paragraphs, headings and basic run formatting; tables/images in Word files are not imported yet.
- No version history or comments.
