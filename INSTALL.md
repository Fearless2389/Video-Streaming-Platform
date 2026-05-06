# Step-by-step install (Windows)

Follow these in order. Estimated time: ~30 minutes if nothing's already installed.

## 1. Install Node.js 20+

```powershell
winget install OpenJS.NodeJS.LTS
```

Verify:
```powershell
node --version    # should print v20.x or later
npm --version
```

## 2. Install MongoDB Community Server

Download the MSI from https://www.mongodb.com/try/download/community and run it. **Choose "Install MongoDB as a Service"** (default). After install:

```powershell
Get-Service MongoDB
# Status should be Running. If Stopped: Start-Service MongoDB
```

Test the connection:
```powershell
# (optional) install mongosh shell
winget install MongoDB.Shell
mongosh --eval "db.runCommand({ ping: 1 })"
```

## 3. Install Memurai (Redis-compatible) for Windows

Free Developer edition: https://www.memurai.com/get-memurai

Pick "Memurai Developer", run the installer, accept defaults. It installs as a service.

```powershell
Get-Service Memurai
# Status: Running
```

Test:
```powershell
# Memurai ships with redis-cli equivalents
& "C:\Program Files\Memurai\memurai-cli.exe" ping    # → PONG
```

If you'd rather use real Redis: install WSL2 + Ubuntu, then `sudo apt install redis-server` inside it. Or run a single Docker container — pick whatever's least painful.

## 4. Install FFmpeg

Easy path: Chocolatey or winget.

```powershell
# winget
winget install Gyan.FFmpeg
# or chocolatey
choco install ffmpeg -y
```

Verify (open a new terminal so PATH refreshes):
```powershell
ffmpeg -version
ffprobe -version
```

If `ffmpeg` isn't found, add the install directory's `bin/` to your system PATH manually.

## 5. Install JDK 17 + Apache Tomcat 10 + Maven

```powershell
winget install EclipseAdoptium.Temurin.17.JDK
winget install Apache.Maven
```

Verify:
```powershell
java -version    # should be 17.x
mvn -version
```

For Tomcat: download the **zip** from https://tomcat.apache.org/download-10.cgi and extract anywhere (e.g. `C:\tools\apache-tomcat-10.1.x`). Then set the environment variable:

```powershell
[Environment]::SetEnvironmentVariable('TOMCAT_HOME', 'C:\tools\apache-tomcat-10.1.x', 'User')
# Restart your terminal after this so $env:TOMCAT_HOME is set.
```

Edit `$env:TOMCAT_HOME\conf\server.xml` and change the HTTP connector port from `8080` to `8081`:

```xml
<Connector port="8081" protocol="HTTP/1.1" connectionTimeout="20000" redirectPort="8443" />
```

## 6. Install Node packages and build the JSP WAR

From the project root (`C:\Users\ruthv\Desktop\video-platform`):

```powershell
# install Node deps
cd server ; npm install ; cd ..
cd web    ; npm install ; cd ..

# build the JSP embed
cd embed
mvn package
Copy-Item target\embed.war "$env:TOMCAT_HOME\webapps\embed.war" -Force
cd ..
```

> First Maven run downloads the universe — be patient (~3 minutes).

## 7. Create your `.env` file

```powershell
Copy-Item .env.example .env
Copy-Item .env.example server\.env
```

Open both `.env` files and **change the JWT secrets** (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`) to anything random. Defaults work for everything else.

## 8. First run — sanity check

```powershell
# Confirm the always-on services are up.
Get-Service MongoDB, Memurai

# Launch the dev stack (4 terminals will pop up).
.\scripts\start-dev.ps1
```

Wait for each window to settle on a "ready" line:
- API: `api listening on http://localhost:4000` and `socket.io listening (namespaces: /views, /notifications)`
- Worker: `transcode worker ready (cron jobs scheduled)`
- Web: `Local: http://localhost:5173/`
- Tomcat: `Server startup in [N] milliseconds`

Verify with curl/PowerShell:
```powershell
curl http://localhost:4000/health
# {"ok":true,"ts":"..."}
```

Open http://localhost:5173 — you should see the landing page.

## 9. End-to-end smoke test

1. Click **Get started**, register an account.
2. Click **Upload**, drag in any small MP4 (a 30-second test clip is ideal).
3. Watch the worker terminal — you'll see ffmpeg progress logs across 144/360/720/1080p.
4. After ~30 s the page redirects to `/watch/{id}` and the video plays.
5. Quality menu shows **Auto + 144p / 360p / 720p / 1080p**. Switch quality, hit space, press F for fullscreen.
6. Open the same video in a second browser → both pages show "2 watching now" within seconds.
7. Click **Share / Embed** → copy the URL → paste into a new tab → http://localhost:8081/embed/v/{id} renders the JSP page with the video.
8. Comment on the video. The owner sees a notification badge in the header.
9. Visit `/studio` → Dashboard shows your KPI cards. `/studio/analytics` renders charts (data fills in as you watch videos).

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `npm install` fails on `bcrypt`/`mongodb-memory-server` | needs build tools | They have prebuilt binaries — try a fresh terminal. Otherwise install `windows-build-tools` |
| `Mongo connection error` in API | service stopped | `Start-Service MongoDB` |
| Worker logs `ENOENT ffmpeg` | not on PATH | Open a fresh terminal so PATH updates, or set `FFMPEG_PATH` env var |
| Socket.IO connection fails in browser dev tools | API not running, or auth token missing | Sign in first; refresh the page |
| Tomcat 404 on `/embed/v/{id}` | WAR not deployed | Re-run `mvn package` and copy the WAR; check `webapps/` |
| Video stuck "Processing" forever | worker not running, or ffmpeg crashed | Check the worker terminal; failed videos eventually flip to `status: failed` |

Done. You're running the full stack natively on Windows.
