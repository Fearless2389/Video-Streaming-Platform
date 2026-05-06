# CLAUDE.md — Project conventions and pitfalls

This file is for future Claude / agent sessions opening this repository. Read it before making changes.

## What this is

A YouTube-style video platform — Advanced-tier course assignment. Stack is fixed by the assignment and **not negotiable**:

- MongoDB (Mongoose)
- Express.js + Node 20
- React (Vite + React Router 6 + Tailwind)
- Node + FFmpeg + BullMQ for transcoding
- **JSP on Tomcat 10** for the public embed page (do not rewrite this in Node — JSP is required)

The user is a learner on Windows. Native services only — **Docker is intentionally not part of this build**. See README "Future Work".

## Phases

- ✅ Phase 1 — auth, chunked upload, FFmpeg → HLS, custom React HLS player, basic feed
- ✅ Phase 2 — comments, likes, subs, channel page, JSP embed, view tracking
- ✅ Phase 3 — analytics ingestion + Recharts dashboards, recommendation algorithm, Socket.IO realtime (live viewers + notifications), search autocomplete, trending cron

All three phases are scaffolded in the codebase. Remaining work is iterative polish, debugging real-world runs, and adding tests.

## Where things live

```
server/            Express API + queue producer + (entry point for) worker
worker/            Thin launcher; package.json's dev script cd's into server/ and runs worker-runner.js
web/               Vite + React frontend
embed/             Maven JSP project — outputs target/embed.war for Tomcat
storage/           Local file storage (gitignored) — videos and thumbs end up here
scripts/           PowerShell launchers for the dev stack
```

The transcode worker code is in `server/src/queues/`, **not** in `worker/`. The `worker/` directory is just a thin launcher that delegates to `server/`. This is on purpose — they share Mongoose models and config without npm workspaces.

## Code style and conventions

### Backend (`server/`, `worker/`)
- **CommonJS** (`require` / `module.exports`). Don't switch to ESM — the test runner and tooling assume CJS.
- Files start with `'use strict';`.
- Validation: zod schemas in the controllers, parsed at the top of each handler. There's a `middleware/validate.js` helper if you want the schema declared at route level instead.
- Errors: throw `AppError.notFound(...)` / `.badRequest(...)` / etc. The central `errorHandler` formats them as `{ error: { code, message, details? } }`.
- Logging: `pino`. Pass structured fields, not concatenated strings: `logger.info({ videoId }, 'transcode start')`.
- Mongoose: denormalize counts (`viewCount`, `commentCount`, `subscriberCount`) onto parent docs for fast reads. Update them with `$inc` in the same call as the source-of-truth row insert/delete.
- ObjectIds: routes accept strings; convert with `new mongoose.Types.ObjectId(str)` when comparing or building filters.

### Frontend (`web/`)
- **ESM** (Vite default). Always use `.jsx` for files containing JSX.
- React Router 6.
- Axios via `web/src/api/client.js` — has auth interceptor + refresh-on-401. Don't import `axios` directly in components.
- Tailwind classes only; no styled-components / emotion. Color palette is in `tailwind.config.js`: `bg`, `surface`, `surface2`, `border`, `muted`, `accent`.
- React state: prefer local component state; use `AuthContext` for auth, no other global stores yet.

### JSP (`embed/`)
- **Jakarta** namespace (`jakarta.servlet.*`), not `javax.servlet.*`. Tomcat 10 dropped `javax`.
- Java 17 source/target.
- The servlet must not talk to MongoDB. It calls Express over HTTP. Single source of truth.
- JSTL taglib URI is `jakarta.tags.core` (not the old `http://java.sun.com/jsp/jstl/core`).

## Running the dev stack

The user runs everything natively. The required services on Windows:

| Process | How to start | Port |
|---|---|---|
| MongoDB | Windows service named `MongoDB` | 27017 |
| Memurai (Redis) | Windows service named `Memurai` | 6379 |
| API | `cd server && npm run dev` | 4000 |
| Worker | `cd worker && npm run dev` (delegates to server) | n/a |
| Web | `cd web && npm run dev` | 5173 |
| Tomcat | `%TOMCAT_HOME%\bin\startup.bat` | 8081 |

Or run `scripts/start-dev.ps1` to launch all four windows.

**You cannot run the dev stack from this agent context** — MongoDB/Redis/FFmpeg must be installed on the user's host. Don't try to `npm run dev` and wait for output; it will sit there. Edit code, then ask the user to run.

## Things that look like bugs but aren't

1. **Worker is in `server/src/queues/`, not `worker/src/`.** The `worker/` package.json has a single line that `cd ../server && npm run dev:worker`. This is intentional to share Mongoose models without npm workspaces.
2. **`videoId` is a 24-hex Mongo ObjectId, not the 20-char nanoid.** The 20-char `id20()` is for `uploadId` only. Don't confuse them.
3. **Chunk uploads use raw octet-stream**, not multer/multipart. The route reads `req` directly as a stream and pipes it to a file. `express.json()` doesn't fire because the content-type doesn't match.
4. **Auth registration always assigns `role: 'creator'`.** Every signup gets creator perms; admins are seeded manually. This was a deliberate simplification.
5. **Rate limiters skip in test mode.** `process.env.NODE_ENV === 'test'` short-circuits the rate-limit middleware. The test setup file sets that env var.
6. **The `worker/` install** is empty by design. Run `npm install` in `server/`, not `worker/`. Worker reuses server's `node_modules`.
7. **`Subscription` index is unique on `(subscriberId, channelId)`.** Re-subscribing throws E11000 — controller handles it as idempotent success.
8. **Refresh tokens carry a `v` field**. Bumping `User.refreshTokenVersion` invalidates all outstanding refresh tokens. Logout uses this.
9. **Socket.IO `/views` namespace lives in the API process, not the worker.** Live viewer counts are an in-memory room-size on the API. If you ever scale to multiple API replicas, add `@socket.io/redis-adapter` so room membership is shared.
10. **Cross-process new-video notifications go through BullMQ events, not Redis pub/sub.** `notify-on-transcode.js` subscribes to `QueueEvents` for `completed` and fans out to subscribers. Worker just marks the job done — it doesn't talk to Socket.IO directly.
11. **Trending cron lives in the worker process** (`queues/cron.js`), not the API. If you stop the worker, trending stops updating but the API still serves the last-computed scores.
12. **`useLiveViewers` and `useNotifications` use module-level singleton sockets** so component remounts on the same page don't reconnect. Disconnect happens on logout (notifications) or page leave (views).
13. **Analytics events have a 90-day TTL index** on `timestamp`. Old raw events get purged automatically — aggregations should be cached or warmed if you need older history.
14. **`AnalyticsEvent.metadata.duration` is in seconds**, not minutes. The watch-time chart converts to minutes for display only.

## Common pitfalls

- **FFmpeg not on PATH** is the #1 cause of "transcode silently fails" — check the worker logs for `Cannot find ffmpeg`. Add `C:\ffmpeg\bin` (or wherever) to system PATH and restart the worker terminal.
- **Helmet's `crossOriginResourcePolicy`** blocks the React app from fetching HLS segments by default. We've set it to `cross-origin` in `index.js` — don't remove that unless you also deploy the API and CDN to the same origin.
- **Vite proxy paths**. `/api`, `/storage`, and `/socket.io` are proxied to `:4000`. If you add a new top-level path on the server, also add it to `vite.config.js`.
- **Tomcat default port is 8080**. We document 8081 to avoid clashes (with anything else the user might have on 8080). Edit `conf/server.xml` to change the connector port.
- **Maven Jakarta artifacts** — when bumping versions, both `jakarta.servlet-api` and `jakarta.servlet.jsp.jstl-api` must stay in the 6.x / 3.x range for Tomcat 10. Tomcat 11 uses different versions.
- **`mongodb-memory-server` first run** downloads a binary — first `npm test` may take 30–60 s.
- **The `crypto.randomUUID()`** call in `VideoPage.jsx` is fine on modern browsers and on http://localhost. On non-secure origins (http on a real IP), it's `undefined`; we have a fallback.

## When extending this codebase

### Adding a new endpoint
1. Pick (or create) the right `controller` in `server/src/controllers/`.
2. Define a zod schema for the request body/query at the top of the controller function.
3. Create the route in `server/src/routes/` with a JSDoc `@openapi` block — Swagger picks it up automatically.
4. If the route writes data, mount `requireAuth` middleware. Use `optionalAuth` if anonymous reads are allowed.
5. If touching shared counts (likeCount/viewCount/etc.), use `$inc` to keep the denormalized count in sync.

### Adding a new frontend page
1. Add a file under `web/src/pages/`.
2. Register the route in `web/src/App.jsx`. Wrap with `<RequireAuth>` if logged-in only.
3. Use `api` from `web/src/api/client.js` for HTTP — never import `axios` directly.
4. For loading skeletons, reuse `components/Skeleton.jsx`.

### Adding a new schema
1. Mongoose model in `server/src/models/`.
2. Add indexes in the schema (`.index({ ... })`). For text search use `weights`.
3. Add a `toPublic()` method if the doc is returned to clients — keeps sensitive fields out by default.

### Touching the JSP embed
1. Edit Java/JSP under `embed/src/main/`.
2. `mvn package` to rebuild `target/embed.war`.
3. Copy the new WAR into `%TOMCAT_HOME%/webapps/` (Tomcat will hot-redeploy).

## What NOT to do

- Don't add Docker / docker-compose. The user explicitly opted out for now. It's listed in README's Future Work.
- Don't switch the embed page from JSP to React or Express templates. JSP is an assignment requirement.
- Don't introduce TypeScript anywhere — the project is JS for cognitive simplicity (it's a learning project).
- Don't add npm workspaces. The current `worker/` shim is intentional.
- Don't use multer for chunk uploads. The raw-stream pattern is intentional and avoids buffering 5 MB chunks in memory.
- Don't hardcode `localhost:4000` in JSP — read from `EXPRESS_API_URL` (system prop / env / context-param).

## Tests

```
cd server && npm test
```

Uses `mongodb-memory-server` so no external mongod is required. Tests live in `server/tests/`. Add tests for new endpoints; the existing `auth.test.js` is a template.

Frontend tests live in `web/src/**/*.test.jsx` and run with `npm test` (Vitest). Currently sparse — please add coverage for the VideoPlayer when extending it.

## Plan file

The original implementation plan lives at `C:\Users\ruthv\.claude\plans\build-a-comprehensive-video-floating-finch.md`. It documents the full three-phase scope, locked decisions, and verification plan. Update it if scope changes materially.
