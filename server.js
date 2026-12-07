const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'store.json');
const PRIVATE_DIR = path.join(__dirname, 'private_data');
const OCR_UPLOAD_DIR = path.join(PRIVATE_DIR, 'ocr_uploads');
const OCR_RECORDS_FILE = path.join(PRIVATE_DIR, 'ocr_records.json');
fs.mkdirSync(OCR_UPLOAD_DIR, { recursive: true });
const ocrUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, OCR_UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `${crypto.randomUUID()}${ext}`);
    }
  }),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    cb(allowed.includes(file.mimetype) ? null : new Error('Only JPG, PNG, WEBP and PDF files are supported.'), allowed.includes(file.mimetype));
  }
});

fs.mkdirSync(DATA_DIR, { recursive: true });

const defaultStore = {
  adminInitialized: false,
  setupKey: process.env.ADMIN_SETUP_KEY || 'MASTER-SETUP-2026',
  users: [],
  assignments: {
    studentToManager: {},
    studentToStaff: {},
    teacherToManager: {},
    teacherToStaff: {}
  },
  chapters: []
};

function readStore() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultStore, null, 2));
    return JSON.parse(JSON.stringify(defaultStore));
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (err) {
    return JSON.parse(JSON.stringify(defaultStore));
  }
}

function writeStore(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function getGroqConfig() {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  const model = (process.env.AI_MODEL || 'llama-3.3-70b-versatile').trim();
  return { apiKey, model };
}

async function generateWithGroq({ task, prompt, context }) {
  const { apiKey, model } = getGroqConfig();
  const geminiConfigured = Boolean(getGeminiConfig().apiKey);
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured in Render environment variables.');
  }
  if (typeof fetch !== 'function') {
    throw new Error('Global fetch is unavailable in this Node runtime. Use Node 18+.');
  }

  const systemPrompt =
    task === 'doubt'
      ? 'You are a helpful school tutor across Arts, Commerce, and Science. Always detect the language and script of the user content and reply strictly in that same language and script. Give a clear direct answer, simple step-by-step explanation, and an example.'
      : `You are an expert multidisciplinary teacher across Arts, Commerce, and Science. Always detect the language and script of the provided content (Hindi, Hinglish, Bengali, English, Tamil, Telugu, Marathi, Gujarati, Urdu, etc.) and write your entire explanation strictly in that same language and script.
When teaching questions or paragraphs/topics, follow this exact dual-format structure clearly so it can be parsed into Master Boxes and Format 1 / Format 2 Cards:
- For questions/answers:
  1) Format 1 (Headline: Easy Concept-Based Learning): Full Question + Identity (relevant formula, rule, law, concept, format, or method for the subject/chapter) + No-Shortcut, Zero-Skip, Micro-Stepped Pedagogical / Scaffolded steps with Plain-Language / Conversational / Analogy Inline Comment + Explicit Rule / Formula / Concept Declaration.
  2) Format 2 (Headline: Exam-Ready Answer Format): LaTeX-Based, Markdown-Formatted, Step-by-Step Exam-Style Solution / Answer.
- For paragraphs / non-question topics across any subject (Arts, Commerce, Science):
  Use No-Shortcut, Zero-Skip, Micro-Stepped Pedagogical / Scaffolded steps with Plain-Language / Conversational / Analogy Inline Comment + Explicit Formula / Rule / Format / Method / Concept Declaration.`;

  const userContent = [
    context ? `Context:\n${context}` : '',
    prompt ? `Request:\n${prompt}` : ''
  ].filter(Boolean).join('\n\n');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent }
        ]
      }),
      signal: controller.signal
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data && data.error && data.error.message) || `Groq API error (${res.status})`;
      throw new Error(msg);
    }

    const answer = data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content
        ? data.choices[0].message.content.trim()
        : '';

    if (!answer) {
      throw new Error('Groq API returned an empty response.');
    }

    return { answer, model };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('Groq API request timed out. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}


function readOcrRecords() {
  try { return JSON.parse(fs.readFileSync(OCR_RECORDS_FILE, 'utf8')); }
  catch (_err) { return []; }
}
function writeOcrRecord(record) {
  const records = readOcrRecords();
  records.push(record);
  fs.writeFileSync(OCR_RECORDS_FILE, JSON.stringify(records, null, 2));
}
function getGeminiConfig() {
  return {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    model: (process.env.GEMINI_OCR_MODEL || 'gemini-2.5-flash').trim()
  };
}
async function callGemini(parts, temperature = 0) {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured in environment variables.');
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature, responseMimeType: 'application/json' } })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error?.message || `Gemini API error (${response.status})`);
  const text = payload?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
  if (!text) throw new Error('Gemini returned an empty response.');
  return text;
}
function parseJsonResponse(text) {
  const clean = String(text).replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(clean);
}

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.static(__dirname));

app.get('/api/health', (req, res) => {
  const store = readStore();
  const { apiKey, model } = getGroqConfig();
  const geminiConfigured = Boolean(getGeminiConfig().apiKey);
  const providers = [];
  if (apiKey) providers.push('groq');

  res.json({
    ok: true,
    adminInitialized: store.adminInitialized,
    aiConfigured: Boolean(apiKey),
    ocrConfigured: geminiConfigured,
    providers: [...providers, ...(geminiConfigured ? ['gemini_ocr'] : [])],
    model,
    counts: {
      users: store.users.length,
      chapters: store.chapters.length
    }
  });
});

app.get('/api/state', (req, res) => {
  res.json(readStore());
});

app.post('/api/state', (req, res) => {
  const incoming = req.body;
  if (!incoming || typeof incoming !== 'object') {
    return res.status(400).json({ ok: false, error: 'Invalid state payload' });
  }
  const current = readStore();
  const merged = {
    ...current,
    ...incoming,
    setupKey: current.setupKey
  };
  writeStore(merged);
  res.json({ ok: true, state: merged });
});


// OCR pipeline: extract source faithfully, let the user verify it, then separate it.
app.post('/api/ocr/extract', ocrUpload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ ok: false, error: 'Please upload an image or PDF.' });
  try {
    const mimeType = req.file.mimetype;
    const data = fs.readFileSync(req.file.path).toString('base64');
    const prompt = `Perform faithful OCR on the attached textbook page. Detect the actual script/language independently (including Bengali, Hindi/Devanagari, English and mixed-language pages). Return JSON only with keys language and text. Preserve every visible line, question number, heading, answer, punctuation, mathematical symbol, ratio, fraction, exponent, table row and worked solution in original reading order. Do not translate, summarize, correct, normalize, infer, or solve anything. Do not convert Bengali characters to Devanagari or vice versa. If a character is unclear, mark it as [UNCLEAR] rather than guessing. Keep line breaks between distinct questions and paragraphs. For equations, use plain text/Unicode or LaTeX only when the visual meaning is unambiguous. Include all visible content, including printed solutions and page labels.`;
    const responseText = await callGemini([
      { text: prompt },
      { inlineData: { mimeType, data } }
    ], 0);
    const parsed = parseJsonResponse(responseText);
    const text = String(parsed.text || '').trim();
    if (!text) throw new Error('OCR returned no readable text.');
    res.json({ ok: true, language: String(parsed.language || 'Unknown'), text });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message || 'OCR extraction failed.' });
  } finally {
    // Extraction-only temp copy is not retained; the save action stores the original separately.
    try { fs.unlinkSync(req.file.path); } catch (_err) {}
  }
});

app.post('/api/ocr/segment', async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ ok: false, error: 'Verified OCR text is required.' });
  if (text.length > 100000) return res.status(413).json({ ok: false, error: 'Text is too long to separate in one request (100,000 characters maximum).' });
  try {
    const prompt = `Split the following verified OCR text into top-level numbered exercise questions/content blocks in original order. Return JSON only: {"questions":[{"label":"Question 1","text":"exact verbatim substring"}]}. CRITICAL: every text value must be copied verbatim from the input; do not correct spelling, translate, paraphrase, complete missing text, or invent content. Keep subparts (i), (ii), (a), (b), worked solutions and explanatory lines attached to the parent question where they belong. Do not mistake ratios, dates, page numbers or numbers inside equations for new questions. If reliable boundaries cannot be identified, return one block containing the entire input. Every character from the input must be represented exactly once across the returned blocks; do not drop content.\n\nVERIFIED OCR TEXT:\n${text}`;
    const parsed = parseJsonResponse(await callGemini([{ text: prompt }], 0));
    const questions = Array.isArray(parsed.questions) ? parsed.questions.map((q, i) => ({
      label: String(q.label || `Content ${i + 1}`), text: String(q.text || '')
    })).filter(q => q.text.trim()) : [];
    if (!questions.length) throw new Error('No content blocks were returned.');
    res.json({ ok: true, questions });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message || 'Question separation failed.' });
  }
});

app.post('/api/ocr/save', ocrUpload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ ok: false, error: 'Original file is required.' });
  const rawText = String(req.body?.rawText || '');
  const verifiedText = String(req.body?.verifiedText || '');
  if (!verifiedText.trim()) {
    try { fs.unlinkSync(req.file.path); } catch (_err) {}
    return res.status(400).json({ ok: false, error: 'Verified text is required.' });
  }
  let questions = [];
  try { questions = JSON.parse(req.body?.questions || '[]'); if (!Array.isArray(questions)) questions = []; }
  catch (_err) { questions = []; }
  const id = crypto.randomUUID();
  const record = {
    id, createdAt: new Date().toISOString(), originalName: path.basename(req.file.originalname),
    storedFile: path.basename(req.file.path), mimeType: req.file.mimetype,
    rawOcrText: rawText, verifiedText, questions
  };
  try {
    writeOcrRecord(record);
    res.json({ ok: true, id, originalName: record.originalName, questionCount: questions.length });
  } catch (err) {
    try { fs.unlinkSync(req.file.path); } catch (_err) {}
    res.status(500).json({ ok: false, error: `Could not save OCR record: ${err.message}` });
  }
});

app.get('/ocr', (_req, res) => res.sendFile(path.join(__dirname, 'ocr-workflow.html')));

app.post('/api/chat', async (req, res) => {
  const { task = 'teaching', prompt = '', context = '' } = req.body || {};
  if (!String(prompt).trim() && !String(context).trim()) {
    return res.status(400).json({ ok: false, error: 'Prompt or chapter content is required.' });
  }

  try {
    const result = await generateWithGroq({
      task: String(task),
      prompt: String(prompt),
      context: String(context)
    });
    res.json({
      ok: true,
      provider: 'groq',
      model: result.model,
      answer: result.answer
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err && err.message ? err.message : 'Failed to generate AI response.'
    });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`EduNexus Teaching App running at http://localhost:${PORT}`);
});
