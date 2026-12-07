# EduNexus Teaching App

## GitHub Repository Files Included
- `index.html` — Main web application entry point & MathJax configuration
- `styles.css` — Mobile-first dark theme UI, `+` file picker sheet, and image cropper modal styles
- `store.js` — Client state management, local answer cache, permission catalog, and server sync
- `chapter.js` — Structured AI step-by-step generator (`ChapterEngine.generateAISteps`) with local fallback
- `app.js` — Multi-role workspace (Admin, Manager, Staff, Teacher, Student), OCR/PDF extraction, image cropper, and saved folders
- `server.js` — Node.js / Express backend with JSON persistence (`data/store.json`), `/api/health`, `/api/state`, and `/api/chat`
- `package.json` — Dependencies and npm scripts
- `.gitignore` — Ignores `node_modules/` and runtime `data/` files

## Environment Variables
- `ADMIN_SETUP_KEY` — First-time Admin setup secret key (Default: `MASTER-SETUP-2026`)
- `GROQ_API_KEY` — Groq API key (`gsk_...`) for `/api/chat`
- `AI_MODEL` — Groq model name (Default: `llama-3.3-70b-versatile`)

## Run Locally
1. `npm install`
2. `npm start`
3. Open `http://localhost:3000`
