# EduNexus Teaching App (Complete AI Extension Package)

## Included Files
- `index.html` — Main web application entry point
- `styles.css` — Mobile-first responsive styling, nested navigation UI, Dual-Format Master Boxes & Format 1 / Format 2 Cards + `+` Picker & Image Cropper Modal
- `store.js` — Client state storage + optional backend sync + permission catalog
- `chapter.js` — Dual-Format Master Box generator (`buildDualFormatMasterItems`), AI-powered step-by-step teaching generator (`ChapterEngine.generateAISteps` & `parseStructuredStepsFromAI`) with automatic local micro-step fallback (`generateMicroSteps`) across Arts, Commerce, and Science
- `app.js` — Full multi-role login, first-time protected admin setup, nested views, geo-filtering, access delegation, `+` multi-photo cropper + single PDF/TXT picker, and Student/Teacher workflows with nested Master Box -> Format 1/2 Cards -> Step Boxes
- `server.js` — Node.js / Express backend with JSON persistence (`data/store.json`), `/api/health`, `/api/state`, and `/api/chat` (Groq AI integration)
- `package.json` — Node dependencies and start script

## Dual-Format Teaching Architecture
1. **Questions / Unlimited Q&A Mode:** Each question gets its own **Master Box**, containing **Format 1 Card** (*Easy Concept-Based Learning* with Full Question, Subject/Chapter Identity—formula/rule/concept, No-Shortcut Zero-Skip Micro-Stepped Scaffolded Reasoning, Plain-Language/Analogy Inline Comment + Explicit Rule/Formula/Concept Declaration) and **Format 2 Card** (*Exam-Ready Answer Format* with LaTeX-Based, Markdown-Formatted, Step-by-Step Exam-Style Solution), each with nested **Step Boxes**.
2. **Paragraph / Topic / Any Subject (Arts, Commerce, Science) Mode:** Generates **No-Shortcut, Zero-Skip, Micro-Stepped Pedagogical / Scaffolded** step boxes with **Plain-Language / Conversational / Analogy Inline Comment** + **Explicit Formula / Rule / Format / Method / Concept Declaration**.

## Environment Variables (Render / Production)
- `ADMIN_SETUP_KEY` — First-time Admin setup secret key (Default: `MASTER-SETUP-2026`)
- `GROQ_API_KEY` — Your Groq API key (`gsk_...`) for `/api/chat`
- `AI_MODEL` — Groq model name (Default: `llama-3.3-70b-versatile`)

## How to Run
1. Open terminal in this folder.
2. Run `npm install`
3. Run `npm start`
4. Open `http://localhost:3000` (or deploy to Render).
