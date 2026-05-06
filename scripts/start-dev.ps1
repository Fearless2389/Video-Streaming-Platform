# start-dev.ps1 — opens four PowerShell windows for the dev stack.
# Prereqs: MongoDB and Memurai/Redis running as Windows services. Tomcat installed at $env:TOMCAT_HOME.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

function Start-Window($title, $cwd, $command) {
    Start-Process powershell -ArgumentList @(
        "-NoExit",
        "-Command",
        "`$Host.UI.RawUI.WindowTitle = '$title'; Set-Location '$cwd'; $command"
    )
}

Start-Window "video-platform :: api"    "$root\server" "npm run dev"
Start-Window "video-platform :: worker" "$root\worker" "npm run dev"
Start-Window "video-platform :: web"    "$root\web"    "npm run dev"

if ($env:TOMCAT_HOME) {
    Start-Window "video-platform :: tomcat" "$env:TOMCAT_HOME\bin" ".\startup.bat; Write-Host 'Tomcat started on http://localhost:8081'"
} else {
    Write-Host "TOMCAT_HOME is not set. Skipping Tomcat. Set it and re-run, or start Tomcat manually." -ForegroundColor Yellow
}

Write-Host "Dev stack starting. Watch each window for ready logs." -ForegroundColor Green
