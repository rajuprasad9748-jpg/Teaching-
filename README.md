# EduNexus Teaching App (Complete AI Extension Package)

## Included Files
- `index.html` — Main web application entry point
- `styles.css` — Mobile-first responsive styling and nested navigation UI
- `store.js` — Client state storage + optional backend sync + permission catalog
- `chapter.js` — AI-powered step-by-step teaching generator (`ChapterEngine.generateAISteps` & `parseStructuredStepsFromAI`) with automatic local micro-step fallback (`generateMicroSteps`) + multi-language OCR & response language detection
- `app.js` — Full multi-role login, first-time protected admin setup, nested views, geo-filtering, access delegation, and Student/Teacher workflows + multi-language OCR (`eng+hin+ben+tam+tel+mar+guj+kan+mal+pan+fra+spa+deu+ara`)
- `server.js` — Node.js / Express backend with JSON persistence (`data/store.json`), `/api/health`, `/api/state`, and `/api/chat` (Groq AI integration with strict language mirroring)
- `package.json` — Node dependencies and start script

## Multi-Language OCR & AI Teaching Flow
1. Upload a **PDF / Image / TXT** (or paste/type text in any language such as Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, English, Hinglish, etc.).
2. `app.js` runs multi-script OCR (`Tesseract.js` with `eng+hin+ben+tam+tel+mar+guj+kan+mal+pan+ara+fra+spa+deu` + PDF text/canvas OCR), detects the dominant language/script (`detectLanguageFromText`), shows the detected language in the OCR status & badge, and populates the text area.
3. Clicking **"Selected step teach karein"** passes `detectedLanguage` and `languageInstruction` to `ChapterEngine.generateAISteps` -> `/api/chat` -> Groq, forcing the generated steps/notes/MCQs/Q&A/custom answers to match the uploaded content's language (and caching/saving per language as well so different languages don't overwrite each other).

## Environment Variables (Render / Production)
- `ADMIN_SETUP_KEY` — First-time Admin setup secret key (Default: `MASTER-SETUP-2026`)
- `GROQ_API_KEY` — Your Groq API key (`gsk_...`) for `/api/chat`
- `AI_MODEL` — Groq model name (Default: `llama-3.3-70b-versatile`)

## How to Run
1. Open terminal in this folder.
2. Run `npm install`
3. Run `npm start`
4. Open `http://localhost:3000` (or deploy to Render).
