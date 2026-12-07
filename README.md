# EduNexus Teaching App (Fixed Project Package)

## Included Files
- `index.html` — Main web application entry point
- `styles.css` — Dark-themed responsive UI, nested navigation, dual-format Master Boxes & Format 1 / Format 2 Cards + `+` Picker & Image Cropper Modal
- `store.js` — Client state storage with safe normalization, answer cache, and backend state sync
- `chapter.js` — Dual-format Master Box generator, AI step-by-step teaching generator (`ChapterEngine.generateAISteps`), and local step fallback (`generateMicroSteps`)
- `app.js` — Multi-role login, first-time protected admin setup, nested views, geo-filtering, access delegation, `+` multi-photo cropper + PDF/TXT picker, and Student/Teacher workflows
- `server.js` — Node.js / Express backend with atomic JSON persistence (`data/store.json`), `/api/health`, `/api/state`, and `/api/chat` (Groq AI integration)
- `package.json` — Node dependencies and start script

## Environment Variables (Render / Production)
- `ADMIN_SETUP_KEY` — First-time Admin setup secret key (Default: `MASTER-SETUP-2026`)
- `GROQ_API_KEY` — Your Groq API key (`gsk_...`) for `/api/chat`
- `AI_MODEL` — Groq model name (Default: `llama-3.3-70b-versatile`)

## How to Run
1. Extract the ZIP file into your project folder.
2. Run `npm install`
3. Run `npm start`
4. Open `http://localhost:3000` (or deploy to Render with `npm start`).
