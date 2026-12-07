# EduNexus Teaching App — OCR Verification Extension

This package contains the source files supplied for the existing EduNexus app plus a new OCR verification workflow.

## What was added

- `ocr-workflow.html` / `ocr-workflow.js`: standalone mobile-friendly OCR workflow at `/ocr`.
- `server.js`: Gemini-based OCR extraction endpoint, question-wise segmentation endpoint, and save endpoint.
- `private_data/ocr_uploads/`: original uploaded files are stored outside the public static directory.
- `private_data/ocr_records.json`: raw OCR, verified text and question blocks are preserved as separate fields.
- `.env.example`: environment variable template; no API keys are included.

## Workflow

1. Open `/ocr` and upload JPG, PNG, WEBP or PDF (max 20 MB).
2. OCR extracts the page while preserving detected script/language and mathematical notation.
3. Compare the extracted text with the original preview and manually correct it.
4. Click **Approve edited text**.
5. Click **Separate questions** and review the proposed blocks.
6. Click **Save verified source**. The original file, raw OCR text, verified text and separated blocks are stored separately.

OCR and segmentation use Gemini. The user must review OCR output: no OCR system can guarantee perfect recognition, especially for low-resolution scans, complex layouts or mathematical notation. The segmentation model is instructed to copy exact substrings, but its output must also be reviewed.

## Setup

1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env` and add your Gemini API key. Add the existing Groq key if you use the current teaching endpoint.
3. Run `npm install`.
4. Run `npm start`.
5. Open `http://localhost:3000/ocr`.

On Render, add `GEMINI_API_KEY` and `GEMINI_OCR_MODEL` in Environment. Persistent disk/storage is required if saved original uploads and OCR records must survive redeploys; otherwise the host's ephemeral filesystem may be reset.

## Important: supplied project files were incomplete

The uploaded source bundle did **not** contain `app.js`, although `index.html` references it and the original README lists it. Therefore the original full EduNexus main interface cannot be verified or reconstructed from the supplied files. This extension is provided as a separate `/ocr` page and leaves the supplied UI files intact. Add the original `app.js` to restore the full existing application interface.

## API routes

- `POST /api/ocr/extract` — multipart field `file`; returns `{ ok, language, text }`.
- `POST /api/ocr/segment` — JSON `{ text }`; returns `{ ok, questions }`.
- `POST /api/ocr/save` — multipart fields `file`, `rawText`, `verifiedText`, `questions`; saves the original and both text versions.
- `GET /api/health` — reports whether Groq teaching and Gemini OCR are configured.

The existing `/api/chat` Groq teaching endpoint and supplied app files are retained.
