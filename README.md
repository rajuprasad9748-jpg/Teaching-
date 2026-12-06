# EduNexus Teaching App (Complete AI Extension Package)

## Included Files
- `index.html` — Main web application entry point
- `styles.css` — Mobile-first responsive styling, `+` Multi-Add picker, image cropper, and nested navigation UI
- `store.js` — Client state storage + optional backend sync + permission catalog
- `chapter.js` — AI-powered step-by-step teaching generator (`ChapterEngine.generateAISteps` & `parseStructuredStepsFromAI`) with automatic local micro-step fallback (`generateMicroSteps`)
- `app.js` — Full multi-role login, first-time protected admin setup, nested views, `+` Multi-Add (Unlimited Photos with Crop, 1 PDF, Unlimited Text) & Confirm upload flow, geo-filtering, access delegation, and Student/Teacher workflows
- `server.js` — Node.js / Express backend with JSON persistence (`data/store.json`), `/api/health`, `/api/state`, and `/api/chat` (Groq AI integration)
- `package.json` — Node dependencies and start script

## Environment Variables (Render / Production)
- `ADMIN_SETUP_KEY` — First-time Admin setup secret key (Default: `MASTER-SETUP-2026`)
- `GROQ_API_KEY` — Your Groq API key (`gsk_...`) for `/api/chat`
- `AI_MODEL` — Groq model name (Default: `llama-3.3-70b-versatile`)

## How to Run
1. Open terminal in this folder.
2. Run `npm install`
3. Run `npm start`
4. Open `http://localhost:3000` (or deploy to Render).
