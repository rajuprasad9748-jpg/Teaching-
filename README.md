# EduNexus Teaching App (Pre-Wired Bugfix & Hardening Package)

## What Is Included & Wired
- `index.html` — Loads `store.js`, `cm_store_hardening.js`, `chapter.js`, `app.js`, and `cm_app_fixes.js` in order.
- `styles.css` — Responsive UI and nested navigation styles.
- `store.js` & `cm_store_hardening.js` — Client state management + conflict-safe sync (`prepareSafeStatePayload`, `shouldAcceptRemoteState`).
- `chapter.js` — Step-by-step AI lesson generator + local micro-step fallback.
- `app.js` & `cm_app_fixes.js` — Full multi-role login, admin setup, nested views, cropper cleanup, OCR language lock, custom answer type, file input reset, mobile prompt modal, and safe MathJax typeset.
- `server.js` & `server_hardening.js` — Express server with 50mb JSON limit, security headers, revision check, `/health`, `/api/health`, `/api/state`, and `/api/chat` (Groq).
- `manifest.json` & `background.js` — Included from extension pack for reference/compatibility.

## Environment Variables (Render)
- `ADMIN_SETUP_KEY` — First-time Admin setup key (Default: `MASTER-SETUP-2026`)
- `GROQ_API_KEY` — Groq API key (`gsk_...`)
- `AI_MODEL` — Groq model (Default: `llama-3.3-70b-versatile`)
