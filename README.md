# Mirro
Run: `npm install && EVAL=1 SECRET=<long-random> ANTHROPIC_API_KEY=<key> npm start`, then open http://localhost:3000

Deploy (Render/Railway): build `npm install`, start `npm start`, set the variables above, attach a persistent disk and set DATA to its path.

- Conflicts: each object is a Y.Map; edits to different fields both survive, and concurrent edits to one field converge on one value.
- Storage: every update is appended to a log; every 200 updates it is compacted to a snapshot and a version.
- AI undo: each job's edit has its own transaction origin and server-side UndoManager, so any editor can undo it.
- Offline: an open tab keeps edits, caches them locally and sends its state on reconnect.

Not yet done: workspaces, mention notifications, automated tests, export, templates, spatial index, Redis scaling.

## Screenshot
![Mirro board](docs/screenshot.png)

Windows demo: extract the zip, then double-click start.bat.
