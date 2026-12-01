# Dev Sharing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Share the local photo application through Vercel while dev runs, with full application rights after password login.

**Architecture:** Vercel serves the React build. A Cloudflare tunnel exposes the loopback Express API; invitation URLs identify the current tunnel. Authenticated remote sessions have the same application permissions as localhost.

**Tech Stack:** Express, Vite, React, Node test runner, cloudflared.

**Spec:** docs/superpowers/specs/2026-12-01-dev-sharing-design.md

## Global Constraints
- Preserve all pre-existing uncommitted sharing changes and personal photos/data.
- Password login grants all application functions, including share management.
- Remote access requires the local server to remain running; no cloud photo storage.
- Keep the backend on loopback and expose only the active tunnel host.
- Work in the existing checkout: the authorized feature already exists as uncommitted files here; do not split the user's work. The user later explicitly authorized committing and pushing this feature.

## Review Focus
- Unauthenticated guests must never see passwords or call management/data APIs.
- Stop during tunnel startup, rapid restart, and unexpected exit must not revive old tunnels or sessions.
- Photo responses must not be cached publicly across revoked sessions.
- Vercel links must remain usable across reloads without third-party cookies.
- Modified backend ports must work consistently in the Vite proxy and tunnel.

### Task 1: Authenticated owner rights and API tunnel lifecycle
**Files:** server/shareService.js, server/index.js, tests/shareService.test.js, tests/shareAccess.test.js, tests/shareLifecycle.test.js.
**Interfaces:** getShareStatus(req) exposes full settings only locally or after authentication; startShare/stopShare retain existing signatures; authenticated management responses reflect requester identity.
- [x] Add/run failing tests for authenticated management rights, unauthenticated management rejection, remote photo cache behavior and localhost owner behavior.
- [x] Add/run failing lifecycle tests with a fake external cloudflared executable, covering backend port, split URL output, stop while starting, retry, unexpected exit and session revocation.
- [x] Implement minimal fixes; run focused tests.

### Task 2: Client sharing workflow and consistent dev startup
**Files:** client/src/api.js, client/src/App.jsx, client/src/components/{Header,ShareModal,RemoteAccessGate,Modals}.jsx, client/vite.config.js, tests/remoteClient.test.js, package.json.
**Interfaces:** remote authenticated share status has settings/status just like local; isRemote remains true. APIs use Bearer tokens and photo query tokens. Tunnel targets backend only.
- [x] Preserve all editing tools; show share administration to remote authenticated users and keep logout available.
- [x] Avoid Finder invocation remotely; use filesystem browser instead.
- [x] Prefer Vercel invitation links; label bare tunnel URL as API connection, not standalone dev UI.
- [x] Save edited settings before start and copy saved passwords only; refresh status without erasing unsaved form input.
- [x] Exercise API URL, login, photo token and logout behavior with Node tests; verify build.
- [x] Make Vite proxy honor backend PORT, set strict ports, terminate companion dev processes on exit, make dev:share portable.

### Task 3: Documentation and integrated verification
**Files:** README.md, docs/superpowers/plans/2026-12-01-dev-sharing.md.
- [x] Document one-time Vercel deployment (root config), cloudflared setup, full guest rights, auto-start sharing and link renewal.
- [x] Run npm test and npm run build, inspect final diff, use fresh GPT-6.1 Sol / High reviewer for correctness.
- [x] Report implemented behavior and remaining external deployment steps accurately.

## Execution record
- User explicitly requested immediate implementation; no further plan approval round.
- Existing checkout is main and contains feature changes. Work in place to preserve that state; the user subsequently requested a commit and remote publication.
- Baseline focused tests: 5/5 passing; loopback integration tests require sandbox escalation.

- Reviewer GPT-6.1 Sol / High found three P2 issues: gallery reload after reauthentication, local retry, and shutdown before child force-kill. All fixed.
- Shutdown regression observed RED (orphan fake tunnel PID survived), then GREEN after awaiting process exit.
- Two client race regressions observed RED then GREEN: stale 401 and delayed logout cannot erase a newer token.
- Browser verification with disposable photos and a loopback proxy: retry reaches auth gate, password opens full app, guest can edit triage and manage shares, logout/relogin loads newly added photo, revoked session returns to gate.
- Actual public Vercel/Cloudflare connection is not tested or deployed; no account/project URL available in checkout.

- Final verification: npm test 126/126 passing; npm run build --prefix client passed; git diff --check passed. Temporary UI test servers stopped and disposable photo folder removed.

- Follow-up: added npm run deploy, npm run share, npm run deploy:share; ignored local .vercel project metadata and documented first-time CLI setup.
