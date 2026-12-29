# Walkthrough Video Script — Ajaia Docs

Duration: ~4 minutes 16 seconds (1280×720). Narration in first person as Sanskar Hadole.

## Intro

Hi, I'm Sanskar Hadole, and this is Ajaia Docs, the lightweight collaborative document editor I built for this assignment. In the next few minutes I'll walk through the main flow, what works end to end, what I deliberately deprioritised, and how I used AI tools while keeping engineering judgment with me.

## Login — seeded users

The app starts with a login screen. Authentication is mocked with three seeded users, as the brief allows: Sanskar, Priya and Rahul, all with the password demo one two three. The credentials are shown right on the login screen and in the README, so a reviewer can sign in immediately without any setup. A wrong password is rejected with a clear error message.

## Editor — rich text & autosave

After logging in, the sidebar separates my documents from documents shared with me, each labelled with the owner and my role. I can create a document, rename it inline, and edit rich text: bold, italic, underline, three heading levels, bulleted and numbered lists, plus undo and redo. Editing autosaves after a short pause, and the save status tells me exactly when my work is stored. There is also search by title, so finding a document stays fast as the list grows.

## Upload — txt/md/docx

File upload is a first-class flow. I can import a text file, a Markdown file, or a Word document, and each becomes a new editable document. Markdown headings, bold, italic and lists are converted to rich text, and for Word files I parse the document XML directly to preserve headings and run-level formatting. Unsupported file types and files over five megabytes are rejected with a clear error instead of failing silently.

## Sharing — editor/viewer roles

Sharing is where the product model matters. Every document has an owner, and only the owner can grant access, either as editor or as viewer, using the other person's email. Priya can edit the welcome document because she is an editor, while a viewer gets a genuinely read-only document. That rule is enforced on the server, not just hidden in the interface, so a viewer cannot modify content even by calling the API directly. A stranger with no share gets a permission error.

## Architecture & persistence

Under the hood this is deliberately simple: a zero-dependency Node.js server using the built-in SQLite database, and a vanilla JavaScript frontend. Documents, formatting and shares persist in SQLite, so everything survives a refresh and a server restart. The static demo link mirrors the same behaviour in the browser with local storage, clearly labelled as demo mode, while the full server in the repository is the real implementation. I chose this stack because it runs anywhere Node runs, with no install step and no paid services for reviewers.

## Trade-offs & AI workflow

What did I deprioritise? Real-time co-editing, comments and version history. Autosave is currently last-write-wins, which is the honest trade-off for this scope; with another two to four hours I would add CRDT-based collaboration with presence, then version history. On AI workflow: I used an AI assistant to scaffold code and draft converters, but I kept the decisions. I rejected heavier frameworks, kept permissions server-enforced, and verified everything with five automated tests covering authentication, persistence, sharing roles, upload import and sanitizing, plus manual end-to-end checks of the main flows.

## Closing

To summarise: create, edit, format, upload, share with roles, and persist, all working end to end, with tests and setup instructions in the submission folder. Thank you for reviewing Ajaia Docs. The seeded logins are in the README, so please try sharing a document between Sanskar and Priya to see the roles in action.

