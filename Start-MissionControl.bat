@echo off
title Mission Control — Gemini Self-Evolving Agent
cd /d "%~dp0"

echo [1/3] Starting Local Docker Infrastructure (SearXNG + pgvector + Sandbox)...
docker compose up -d

echo [2/3] Checking Mission Control Web App build...
cd /d "%~dp0dashboard"
if not exist ".next" (
  echo Building Next.js app for the first time...
  call npm run build
)

echo [3/3] Opening Mission Control at http://127.0.0.1:3000/chat ...
start "" "http://127.0.0.1:3000/chat"
call npm run start
pause
