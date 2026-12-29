# AI-Native Workflow Note

I built this submission using an AI coding assistant as my pair programmer, and I want to be
transparent about how the work was divided.

## How I used AI
- I gave the assistant the assignment requirements and the constraints I cared about:
  it must actually run with minimal setup, depth over breadth, sharing and persistence
  demonstrable end-to-end, and at least one meaningful automated test.
- The assistant scaffolded the app (Node server, SQLite schema, REST API, vanilla-JS editor UI),
  drafted the import converters for `.txt`/`.md`/`.docx`, and wrote the first version of the tests and docs.
- I used it to iterate quickly: when the test command failed on a path issue, and when I wanted the
  permission rules tightened (viewer read-only enforced server-side, non-owner cannot share/delete),
  the assistant proposed the changes and I reviewed them before accepting.

## Decisions I kept for myself
- **Stack:** a single zero-dependency Node.js app with built-in SQLite instead of a heavier
  React + hosted-database setup. With a timed assessment, I prioritised something a reviewer can
  run in one command over framework familiarity.
- **Scope cuts:** no real-time co-editing, no signup flow (seeded users, as the brief allows),
  `.docx` import limited to paragraphs/headings/basic formatting. I chose a working core over
  stretch features that might break.
- **Security basics I insisted on:** server-side authorization on every document request and
  HTML sanitization on save, since shared documents are an obvious script-injection path.

## How I verified the output (not just trusted it)
- Ran the automated test suite (`npm test`): 5 tests covering auth, create/edit/persistence,
  sharing roles and permission denials, upload import + rejection, and sanitizing — all passing.
- Exercised the running server directly: logged in as a seeded user, listed documents, and
  imported a real `.docx` file to confirm heading/bold conversion came through correctly.
- Checked the failure paths deliberately: wrong password, sharing with an unknown email,
  viewer attempting to edit, uploading an unsupported file type — each returns a clear error.

## What I'd do next with more time
Real-time collaboration (Yjs/CRDT), proper auth with signup and bcrypt, version history,
and `.docx` table/image import — in that order.
