# stop-dev.ps1 — stop dev windows by title and stop Tomcat.

Get-Process powershell -ErrorAction SilentlyContinue | ForEach-Object {
    if ($_.MainWindowTitle -like "video-platform ::*") {
        Stop-Process -Id $_.Id -Force
    }
}

if ($env:TOMCAT_HOME -and (Test-Path "$env:TOMCAT_HOME\bin\shutdown.bat")) {
    & "$env:TOMCAT_HOME\bin\shutdown.bat"
}

Write-Host "Dev stack stopped." -ForegroundColor Green
