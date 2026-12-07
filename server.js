const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'store.json');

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
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured in Render environment variables.');
  }
  if (typeof fetch !== 'function') {
    throw new Error('Global fetch is unavailable in this Node runtime. Use Node 18+.');
  }

  const systemPrompt =
    task === 'doubt'
      ? 'You are a helpful school tutor across Arts, Commerce, and Science. Always detect the language and script of the user content and reply strictly in that same language and script. Give a clear direct answer, simple step-by-step explanation, and an example.'
      : `You are an expert multidisciplinary teacher across Arts, Commerce, and Science. Always detect the language and script of the provided Verified Content (Hindi, Hinglish, Bengali, English, Tamil, Telugu, Marathi, Gujarati, Urdu, etc.) and write your entire explanation strictly in that same language and script. Never alter, translate, or rewrite the original question text.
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

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.static(__dirname));

app.get('/api/health', (req, res) => {
  const store = readStore();
  const { apiKey, model } = getGroqConfig();
  const providers = [];
  if (apiKey) providers.push('groq');

  res.json({
    ok: true,
    adminInitialized: store.adminInitialized,
    aiConfigured: Boolean(apiKey),
    providers,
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

app.post('/api/chat', async (req, res) => {
  const { task = 'teaching', prompt = '', context = '' } = req.body || {};
  if (!String(prompt).trim() && !String(context).trim()) {
    return res.status(400).json({ ok: false, error: 'Prompt or verified chapter content is required.' });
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
  console.log(`EduNexus Teaching App (Phase 1 OCR) running at http://localhost:${PORT}`);
});
