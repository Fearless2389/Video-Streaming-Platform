# VidStream — Video Streaming Platform

A YouTube-style video platform with chunked uploads, FFmpeg-based HLS transcoding (144/360/720/1080p), a custom adaptive React player, social features (comments, likes, subscriptions), and a JSP-rendered public embed page for shareable links.

> Built as an Advanced-tier project assignment. Tech: **MongoDB · Express.js · React (Vite) · Node.js · JSP/Tomcat**.

---

## Table of contents

- [Architecture](#architecture)
- [Features](#features)
- [Stack](#stack)
- [Repository layout](#repository-layout)
- [Prerequisites (Windows)](#prerequisites-windows)
- [First-time setup](#first-time-setup)
- [Daily development](#daily-development)
- [How a video flows through the system](#how-a-video-flows-through-the-system)
- [API reference](#api-reference)
- [Frontend pages](#frontend-pages)
- [Custom video player](#custom-video-player)
- [JSP embed page](#jsp-embed-page)
- [Storage layout](#storage-layout)
- [Tests](#tests)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)

---

## Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                            Browser (React)                              │
│  Vite dev server :5173                                                  │
└───────────────┬────────────────────────────┬────────────────────────────┘
                │ /api                       │ /storage  (HLS playlist + segments)
                ▼                            ▼
        ┌───────────────┐            ┌──────────────────┐
        │  Express API  │            │  Express static  │
        │  :4000        │◀──────────▶│  /storage/...    │
        └─────┬───────┬─┘            └──────────────────┘
              │       │
              ▼       ▼
       ┌──────────┐  ┌──────────┐
       │ MongoDB  │  │  Redis   │  (BullMQ queue + cache)
       │ :27017   │  │ :6379    │
       └──────────┘  └─────┬────┘
                            │ pulls jobs
                            ▼
                     ┌──────────────────┐
                     │ Transcode worker │
                     │ Node + FFmpeg    │
                     └──────────────────┘
                            │ writes
                            ▼
                     ┌──────────────────┐
                     │ ./storage/videos │
                     │   /{id}/hls/*    │
                     │   /{id}/thumbs/* │
                     └──────────────────┘

Public embeds                                    JSP/Tomcat :8081
  Browser ────▶ /v/{videoId} ─▶ EmbedServlet ─HTTP─▶ Express API
                                       └─▶ embed.jsp ─▶ HLS.js + <video>
```

The video file bytes never go through MongoDB — Mongo holds metadata, the disk holds the bits. Express serves them as static files with proper cache headers; the React `<video>` element fetches the HLS master playlist and pulls segments directly via byte-range requests.

## Features

### ✅ Phase 1 — MVP
- JWT auth (access + refresh, bcrypt cost 12, role-based middleware)
- Chunked upload with resume (5 MB chunks, raw octet-stream, progress UI)
- FFmpeg transcode pipeline → HLS at up to 4 resolutions + 3 thumbnails
- Custom HLS.js player with quality selector, playback rate, keyboard shortcuts, hover-thumb preview
- Personalized feed (recent / trending / most viewed) with cursor pagination + infinite scroll
- Full-text search on title/description/tags

### ✅ Phase 2 — Social + JSP embed
- Nested comment threads (replies up to N deep, soft-delete, like-on-comment)
- Like / dislike toggle (separate `Like` collection with unique index)
- Subscribe / unsubscribe with denormalized `subscriberCount`
- Channel page (banner, avatar, subscribe button, video grid)
- Server-side debounced view tracking (one increment per `(user|sessionId, video)` per 30 min)
- **JSP-based public embed page** at `http://localhost:8081/v/{videoId}` (Tomcat 10)
- Share dialog with copy-to-clipboard for direct link and iframe snippet

### ✅ Phase 3 — Analytics, recommendations, realtime, search
- Analytics event ingestion (`POST /api/analytics/events`, batched, with TTL on raw rows)
- Creator Studio with Recharts: overview KPIs, views/watch-time/subscribers timeseries, audience-retention area chart per video, traffic-sources pie
- Personalized "For you" feed — score = `0.4 × subscription recency + 0.3 × tag overlap with watch history + 0.2 × trending + 0.1 × randomness`
- "Subscriptions" feed filter
- Trending recompute cron in the worker (every 10 min, views in last 72 h / log₂(age))
- Socket.IO `/views` namespace: live "N watching now" badge on VideoPage
- Socket.IO `/notifications` namespace: new-video pings to subscribers, new-comment pings to video owners
- NotificationBell in the header with unread badge
- Search autocomplete dropdown (title prefix + tag prefix matches)
- Search results page with sort + category filters

## Stack

| Layer | Choice | Why |
|---|---|---|
| Database | MongoDB + Mongoose | Flexible schema for video metadata, fast text indexes |
| API | Express.js + Node 20 | Simple HTTP, big ecosystem (multer, bcrypt, etc.) |
| Queue | BullMQ on Redis | Standard battle-tested job queue for Node |
| Transcoder | FFmpeg via fluent-ffmpeg | Industry-standard HLS-capable transcoder |
| Realtime | Socket.IO | Phase 3 — live view counts, notifications |
| Frontend | Vite + React 18 + React Router 6 | Fast HMR, modern standard |
| Styling | Tailwind CSS | Quick, consistent, dark-mode by default |
| Player | hls.js | Best-in-class HLS player for non-Safari browsers |
| Embed | JSP on Tomcat 10 | Assignment requirement; clean stripped-down embed surface |
| Charts | Recharts | Phase 3 — dashboards |
| Auth | jsonwebtoken + bcryptjs | JWT access (15m) + refresh (7d) |
| Validation | zod | Type-safe request body/query validation |
| Logging | pino + pino-pretty | Fast structured logs |
| API docs | swagger-jsdoc + swagger-ui-express | Auto-generated from JSDoc on routes |
| Tests | Jest + Supertest + mongodb-memory-server | Fast, hermetic, no external mongod required |

**No Docker.** Each service runs as a native process during development. See [Future Work](#future-work).

## Repository layout

```
video-platform/
├── README.md                # this file
├── CLAUDE.md                # conventions and pitfalls for future agent sessions
├── .env.example             # copy to .env
├── .gitignore
├── scripts/
│   ├── start-dev.ps1        # opens 4 PowerShell windows (api, worker, web, tomcat)
│   └── stop-dev.ps1
│
├── server/                  # Express API + Socket.IO
│   ├── package.json
│   ├── src/
│   │   ├── index.js         # app bootstrap; exports buildApp() for tests
│   │   ├── config/          # env, db (mongo), redis (BullMQ-friendly)
│   │   ├── models/          # Mongoose schemas (User, Video, Comment, Like, ...)
│   │   ├── routes/          # mounted under /api/* — each route is JSDoc-annotated for swagger
│   │   ├── controllers/     # one per resource
│   │   ├── services/        # upload assembly, FFmpeg pipeline
│   │   ├── middleware/      # auth, validate, rateLimit, error
│   │   ├── queues/          # BullMQ producer + worker + worker-runner entry point
│   │   ├── utils/           # logger, AppError
│   │   └── docs/openapi.js  # swagger config
│   └── tests/               # Jest + Supertest, runs against in-memory mongod
│
├── worker/                  # thin launcher; delegates to server/src/queues/worker-runner.js
│   └── package.json
│
├── web/                     # Vite + React frontend
│   ├── package.json
│   ├── vite.config.js       # /api and /storage proxied to :4000; Socket.IO ws upgrade
│   ├── tailwind.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx          # router root
│       ├── api/client.js    # axios with auth interceptor + refresh-on-401
│       ├── auth/            # AuthContext, RequireAuth
│       ├── components/      # VideoPlayer, VideoCard, Header, CommentThread, ...
│       ├── pages/           # LandingPage, FeedPage, VideoPage, ChannelPage, ...
│       └── test/setup.js
│
├── embed/                   # JSP-based public embed
│   ├── pom.xml              # Maven; outputs target/embed.war
│   ├── README.md
│   └── src/main/
│       ├── java/com/vp/embed/EmbedServlet.java
│       └── webapp/
│           ├── WEB-INF/web.xml
│           └── WEB-INF/embed.jsp
│
└── storage/                 # local file storage (gitignored)
    ├── uploads/             # chunked-upload work area
    └── videos/{videoId}/
        ├── original.mp4
        ├── hls/
        │   ├── index.m3u8   # master playlist
        │   └── {144,360,720,1080}p/
        │       ├── playlist.m3u8
        │       └── seg_*.ts
        └── thumbs/{0,1,2}.jpg
```

## Prerequisites (Windows)

You need each of these installed once. None are managed by the project.

| Tool | Why | Quickest install |
|---|---|---|
| **Node.js 20+** | API, worker, web | https://nodejs.org or `winget install OpenJS.NodeJS.LTS` |
| **MongoDB Community Server 7** | data | https://www.mongodb.com/try/download/community — install as a Windows service |
| **Memurai** (Redis-compatible) | BullMQ queue + cache | https://www.memurai.com/get-memurai — installs as a Windows service |
| **FFmpeg** on PATH | transcoder | `choco install ffmpeg` (Chocolatey) or `winget install Gyan.FFmpeg`. Verify: `ffmpeg -version` |
| **JDK 17** | builds + runs Tomcat | https://adoptium.net/ |
| **Apache Tomcat 10** | hosts the JSP embed | https://tomcat.apache.org/download-10.cgi — extract zip anywhere; set `TOMCAT_HOME` env var |
| **Apache Maven 3.9+** | builds the embed WAR | https://maven.apache.org/download.cgi or `winget install Apache.Maven` |

> Alternatives: instead of Memurai you can run Redis under WSL or in a single Docker container; instead of MongoDB Community you can use MongoDB Atlas — point `MONGO_URI` at it.

## First-time setup

```powershell
# 1) Confirm services are running
Get-Service -Name 'MongoDB','Memurai' | Select-Object Status, Name

# 2) Set up env files (root + server use the same vars)
Copy-Item .env.example .env
Copy-Item .env.example server\.env

# 3) Edit Tomcat to listen on 8081 to avoid clashes
#    Open %TOMCAT_HOME%\conf\server.xml and change the HTTP connector port to 8081.

# 4) Install Node dependencies
cd server ; npm install ; cd ..
cd web    ; npm install ; cd ..

# 5) Build the JSP embed once (rebuild any time you touch embed/)
cd embed
mvn package
Copy-Item target\embed.war "$env:TOMCAT_HOME\webapps\embed.war"
cd ..
```

## Daily development

```powershell
# Easiest: launch everything at once
.\scripts\start-dev.ps1

# …or run each service in its own terminal:
cd server ; npm run dev          # http://localhost:4000  (API + swagger at /api/docs)
cd worker ; npm run dev          # transcode worker (no port)
cd web    ; npm run dev          # http://localhost:5173  (Vite)
& "$env:TOMCAT_HOME\bin\startup.bat"   # http://localhost:8081  (JSP embed)
```

Stop everything: `.\scripts\stop-dev.ps1`.

Verify:
- `http://localhost:4000/health` returns `{ ok: true }`
- `http://localhost:4000/api/docs` shows Swagger UI
- `http://localhost:5173` shows the landing page

## How a video flows through the system

### 1. Upload
1. Browser drags a file onto the Upload page.
2. JS slices it into 5 MB chunks (`File.slice(...)`).
3. `POST /api/videos/upload/init` — server creates a stub `Video` doc (`status: 'uploading'`) and an upload session directory under `storage/uploads/{uploadId}/`. Returns `{uploadId, videoId}`.
4. For each chunk: `POST /api/videos/upload/{uploadId}/chunk?index=N` with `Content-Type: application/octet-stream`. Server pipes the request stream straight to a file (no buffering).
5. `POST /api/videos/upload/{uploadId}/complete` concatenates `chunks/0.bin → chunks/N.bin` into `storage/videos/{videoId}/original.mp4`, sets `status: 'processing'`, and **enqueues a BullMQ job**.
6. The browser polls `GET /api/videos/{id}` every 3 s until `status === 'ready'`, then redirects to `/watch/{id}`.

> Resume: after a network drop, the browser calls `GET /api/videos/upload/{uploadId}/status` to learn which chunks are missing and retransmits only those.

### 2. Transcode (in the worker process)
1. Worker pulls the job from Redis.
2. `ffprobe` reads duration, codec, bitrate, source resolution.
3. For each target height in `[144, 360, 720, 1080]` that's `<=` the source resolution, FFmpeg runs once and produces an HLS variant under `storage/videos/{id}/hls/{h}p/` (a `playlist.m3u8` + ~6 s `.ts` segments). H.264 video, AAC stereo audio.
4. A master playlist is written at `hls/index.m3u8` referencing each variant with its bandwidth and resolution.
5. Three thumbnails (`thumbs/0.jpg`, `1.jpg`, `2.jpg`) are captured at 25 / 50 / 75 % of duration.
6. Worker updates the Video doc: `status: 'ready'`, `publishedAt`, `duration`, `resolutions`, `hlsManifestUrl`, `thumbnails`.
7. On any failure the job retries up to 3× with exponential backoff. After the final failure the doc becomes `status: 'failed'` with a `failureReason`.

### 3. Playback
1. Browser hits `GET /api/videos/{id}` and gets `hlsManifestUrl` (e.g. `http://localhost:4000/storage/videos/abc123/hls/index.m3u8`).
2. `<VideoPlayer>` creates an `Hls()` instance, calls `loadSource(manifest)`, then `attachMedia(video)`.
3. HLS.js downloads the master, picks an initial level, and starts pulling segments. As bandwidth proves itself, it auto-upgrades — that's adaptive bitrate streaming.
4. The Quality menu lets the user override Auto by reading `hls.levels` and writing `hls.currentLevel`.
5. Every progress tick after 5 s of watch time the client posts `POST /api/videos/{id}/views` (debounced server-side by user/session).

### 4. Embed (JSP)
1. Someone shares `http://localhost:8081/v/abc123`.
2. Tomcat routes to `EmbedServlet`.
3. The servlet does a server-to-server `GET http://localhost:4000/api/videos/abc123`, parses the JSON with Jackson, and forwards to `WEB-INF/embed.jsp`.
4. `embed.jsp` renders a minimal HTML page with `<video>` + HLS.js (loaded from CDN) and an OG video tag for link previews.

## API reference

All endpoints are documented in Swagger at **http://localhost:4000/api/docs**. Highlights:

### Auth
| Method | Path | Auth | Body |
|---|---|---|---|
| POST | `/api/auth/register` | — | `{ username, email, password, channelName? }` |
| POST | `/api/auth/login` | — | `{ emailOrUsername, password }` |
| POST | `/api/auth/refresh-token` | — | `{ refreshToken }` |
| POST | `/api/auth/logout` | bearer | — |
| GET | `/api/auth/me` | bearer | — |

### Videos
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/videos/upload/init` | bearer | begin chunked upload |
| GET | `/api/videos/upload/{uploadId}/status` | bearer | list received/missing chunk indices |
| POST | `/api/videos/upload/{uploadId}/chunk?index=N` | bearer | raw octet-stream body |
| POST | `/api/videos/upload/{uploadId}/complete` | bearer | concatenate + enqueue transcode |
| GET | `/api/videos/feed?sort=&cursor=&limit=` | optional | recent / trending / most viewed |
| GET | `/api/videos/search?q=&category=&sort=` | optional | full-text search |
| GET | `/api/videos/{id}` | optional | single video metadata |
| PUT | `/api/videos/{id}` | bearer (owner) | update title/description/visibility |
| DELETE | `/api/videos/{id}` | bearer (owner) | deletes all files too |

### Engagement
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/videos/{id}/like` | bearer | toggle like |
| POST | `/api/videos/{id}/dislike` | bearer | toggle dislike |
| GET | `/api/videos/{id}/my-vote` | bearer | returns `{ value: 1, -1, or 0 }` |
| POST | `/api/videos/{id}/views` | optional | debounced view tracking |
| GET | `/api/videos/{id}/comments?parentId=` | optional | top-level if no parentId |
| POST | `/api/videos/{id}/comments` | bearer | `{ text, parentCommentId? }` |
| DELETE | `/api/comments/{id}` | bearer (owner) | soft-delete |
| POST | `/api/comments/{id}/like` | bearer | toggle |

### Users / channels / subscriptions
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/users/{username}` | optional | channel + recent videos + `subscribed` if logged in |
| GET | `/api/users/me/subscriptions` | bearer | subscribed channels + recent videos |
| POST | `/api/users/{id}/subscribe` | bearer | idempotent |
| DELETE | `/api/users/{id}/subscribe` | bearer | idempotent |
| GET | `/api/users/{id}/subscribe` | bearer | `{ subscribed: bool }` |

### Analytics
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/analytics/events` | optional | batched: `{ events: [{ videoId, eventType, metadata }] }` |
| GET | `/api/creator/analytics/overview` | bearer | KPIs |
| GET | `/api/creator/analytics/views?granularity=day\|week\|month` | bearer | timeseries |
| GET | `/api/creator/analytics/watch-time` | bearer | timeseries |
| GET | `/api/creator/analytics/subscribers` | bearer | timeseries |
| GET | `/api/creator/analytics/videos` | bearer | per-video table |
| GET | `/api/creator/analytics/retention/{videoId}` | bearer | 10-bucket retention |
| GET | `/api/creator/analytics/traffic-sources` | bearer | top referrers |

### Search
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/videos/search?q=&category=&sort=` | optional | full-text |
| GET | `/api/videos/search/suggest?q=` | — | autocomplete |

### Realtime (Socket.IO)
- Namespace `/views` (anonymous-friendly): client emits `watch:start` / `watch:stop` with a `videoId`; server broadcasts `viewers { videoId, count }` to the room.
- Namespace `/notifications` (auth required, pass `auth.token` in handshake): server pushes `new-video` (to subscribers) and `new-comment` (to video owners).

## Frontend pages

| Route | Page | Notes |
|---|---|---|
| `/` | `LandingPage` | Hero + trending grid |
| `/feed` | `FeedPage` | Infinite scroll, sort filters |
| `/watch/:id` | `VideoPage` | Player + comments + like/sub/embed |
| `/c/:username` | `ChannelPage` | Banner, subscribe button, videos |
| `/upload` | `UploadPage` | (auth) chunked uploader |
| `/login` / `/register` | `Auth/*` | |
| `/search?q=` | `SearchResultsPage` | Filter sidebar + autocomplete |
| `/studio` | `CreatorStudio/Dashboard` | KPI cards + 30-day views line |
| `/studio/videos` | `CreatorStudio/Videos` | Per-video table with delete |
| `/studio/analytics` | `CreatorStudio/Analytics` | Views/watch/subs/retention/traffic charts |

## Custom video player

`web/src/components/VideoPlayer/index.jsx` — implementing all the spec's required features:

- HLS.js attached to `<video>`; native HLS fallback on Safari.
- Custom controls (no native browser chrome): play/pause, scrubber, current/total time, mute, volume slider, fullscreen, quality selector reading `hls.levels`, playback rate menu (0.5×–2×).
- Keyboard shortcuts: <kbd>space</kbd> play/pause, <kbd>←</kbd>/<kbd>→</kbd> seek 5 s, <kbd>↑</kbd>/<kbd>↓</kbd> volume ±10 %, <kbd>F</kbd> fullscreen, <kbd>M</kbd> mute. Skipped when an input is focused.
- Buffering spinner driven by `waiting` / `canplay`.
- Hover preview: showing the closest of three transcoded thumbnails (sprite sheets are a Phase 3 enhancement).
- Calls `onProgressTick` for analytics (used by `VideoPage` to record a view after 5 s).

## JSP embed page

See [`embed/README.md`](./embed/README.md) for build details. Key points:

- Tomcat 10 → Jakarta EE 9+ → namespace is `jakarta.servlet.*`, **not** `javax.servlet.*`.
- The servlet only does **HTTP** to the Express API — it never touches MongoDB. One source of truth.
- HLS.js is pulled from a CDN to keep the WAR tiny.
- Open Graph + Twitter player meta tags so paste-on-Discord/Twitter shows a preview card.

## Storage layout

```
storage/
├── uploads/
│   └── {uploadId}/
│       ├── manifest.json     # { videoId, ownerId, totalChunks, ... }
│       └── chunks/
│           ├── 000000.bin
│           ├── 000001.bin
│           └── ...
└── videos/
    └── {videoId}/
        ├── original.mp4
        ├── hls/
        │   ├── index.m3u8                       # master playlist
        │   ├── 144p/{playlist.m3u8, seg_*.ts}
        │   ├── 360p/{playlist.m3u8, seg_*.ts}
        │   ├── 720p/{playlist.m3u8, seg_*.ts}
        │   └── 1080p/{playlist.m3u8, seg_*.ts}
        └── thumbs/
            ├── 0.jpg   # 25%
            ├── 1.jpg   # 50%
            └── 2.jpg   # 75%
```

`storage/` is gitignored.

## Tests

```powershell
cd server ; npm test       # Jest + Supertest, in-memory mongod
cd web    ; npm test       # Vitest (placeholder)
```

The backend test suite spins up `mongodb-memory-server`, so it does **not** require a running MongoDB. Rate limiters are skipped automatically when `NODE_ENV=test`.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| API logs `Mongo connection error` | MongoDB service not running | Start "MongoDB" in `services.msc`, or check `MONGO_URI` |
| Worker exits with `ENOENT ffmpeg` | FFmpeg not on PATH | Add the FFmpeg `bin/` to `PATH`, restart the worker terminal |
| BullMQ throws on connect | Memurai not running, or wrong `REDIS_URL` | Start Memurai service or correct the URL |
| Upload chunk 401 after 15 minutes | Access token expired and refresh failed | Sign in again. The axios interceptor refreshes once per 401; if refresh also fails, you get logged out |
| Playback fails with `MEDIA_ERR_SRC_NOT_SUPPORTED` | The browser hit `index.m3u8` before transcode finished | Wait — the UploadPage polls until `status:'ready'`. Check the worker logs |
| Tomcat 404 on `/v/{id}` | WAR not deployed or context path differs | Confirm `webapps/embed.war` exists and visit `/embed/v/{id}` (or rename to `ROOT.war`) |
| Embed page says "Upstream API unreachable" | Tomcat can't reach Express | Make sure API is on `:4000` and `EXPRESS_API_URL` in `web.xml` matches |
| `crossOriginResourcePolicy` error in console | Helmet's COEP blocking | We set `cross-origin` already; if you customized helmet, restore it |

## Roadmap

### Phase 3 (next)
- AnalyticsEvent ingestion endpoint + Mongo aggregations + Recharts dashboards
- Recommendation algorithm (subscription recency, tag overlap, trending, randomness)
- Socket.IO `/views` namespace for live viewer counts
- Socket.IO `/notifications` namespace for new-video pings to subscribers
- Search autocomplete + advanced filter sidebar
- Trending recompute cron in worker

### Future work
- **Containerization** — per-service Dockerfiles + `docker-compose.yml` so the whole stack starts with one command. Deferred from the original spec.
- OAuth (Google) login
- Email verification on registration via Nodemailer
- Move storage from local disk to S3/MinIO with presigned URLs
- Replace BullMQ in-memory anonymous-view dedupe with a Redis SETEX
