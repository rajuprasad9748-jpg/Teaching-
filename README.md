# EduNexus Teaching App (Updated with Send to OCR Button)

## What's Included
- `index.html` — Main web application entry point
- `styles.css` — Mobile-first responsive styling + `+` Picker, Image Cropper & `Send to OCR` action bar
- `store.js` — Client state storage + optional backend sync + permission catalog
- `chapter.js` — AI-powered step-by-step teaching generator (`ChapterEngine.generateAISteps`) with local micro-step fallback (`generateMicroSteps`)
- `app.js` — Full multi-role login, first-time protected admin setup, nested views, geo-filtering, access delegation, `+` multi-photo cropper + single PDF/TXT picker, `Send to OCR` button, and Student/Teacher workflows
- `server.js` — Node.js / Express backend with JSON persistence (`data/store.json`), `/api/health`, `/api/state`, and `/api/chat` (Groq AI integration)
- `package.json` — Node dependencies and start script

## How to Run
1. Extract the ZIP archive and open terminal in the folder.
2. Run `npm install`
3. Run `npm start`
4. Open `http://localhost:3000` (or deploy to Render).
