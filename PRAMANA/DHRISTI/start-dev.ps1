#!/usr/bin/env pwsh
# TRINETRA Nexus — Local Development Startup
# Run this from the DHRISTI-main directory

Write-Host ""
Write-Host "  ████████╗██████╗ ██╗███╗   ██╗███████╗████████╗██████╗  █████╗ " -ForegroundColor Cyan
Write-Host "     ██╔══╝██╔══██╗██║████╗  ██║██╔════╝╚══██╔══╝██╔══██╗██╔══██╗" -ForegroundColor Cyan
Write-Host "     ██║   ██████╔╝██║██╔██╗ ██║█████╗     ██║   ██████╔╝███████║" -ForegroundColor Cyan  
Write-Host "     ██║   ██╔══██╗██║██║╚██╗██║██╔══╝     ██║   ██╔══██╗██╔══██║" -ForegroundColor Cyan
Write-Host "     ██║   ██║  ██║██║██║ ╚████║███████╗   ██║   ██║  ██║██║  ██║" -ForegroundColor Cyan
Write-Host "     ╚═╝   ╚═╝  ╚═╝╚═╝╚═╝  ╚═══╝╚══════╝   ╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Nexus Intelligence Platform · Dhrishti@26 · SIH 2026" -ForegroundColor DarkCyan
Write-Host ""

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# ─── Backend ──────────────────────────────────────────────────────────────────
Write-Host "▶ Starting TRINETRA Backend (FastAPI)..." -ForegroundColor Yellow

$backendDir = Join-Path $root "TRINETRA\backend"

# Install deps if needed
if (-not (Test-Path (Join-Path $backendDir ".venv"))) {
    Write-Host "  Installing Python dependencies..." -ForegroundColor DarkYellow
    Push-Location $backendDir
    pip install -e ".[dev]" --quiet
    Pop-Location
}

# Start FastAPI in background
$backendJob = Start-Job -ScriptBlock {
    param($dir)
    Set-Location (Join-Path $dir "app")
    python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
} -ArgumentList $backendDir

Write-Host "  Backend starting on http://localhost:8000" -ForegroundColor Green
Write-Host "  Swagger UI: http://localhost:8000/docs" -ForegroundColor DarkGreen
Write-Host ""

# Wait for backend to be ready
Write-Host "  Waiting for backend to initialize..." -ForegroundColor DarkYellow
Start-Sleep -Seconds 3

# ─── Frontend ─────────────────────────────────────────────────────────────────
Write-Host "▶ Starting TRINETRA Frontend (Vite)..." -ForegroundColor Yellow

$frontendDir = Join-Path $root "TRINETRA\frontend"

Push-Location $frontendDir
Write-Host "  Frontend on http://localhost:5173" -ForegroundColor Green
Write-Host ""
Write-Host "  Press Ctrl+C to stop both services." -ForegroundColor DarkGray
Write-Host ""

npm run dev
Pop-Location

# Cleanup backend job on exit
Stop-Job $backendJob
Remove-Job $backendJob
