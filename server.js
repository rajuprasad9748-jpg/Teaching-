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

app.use(cors());
app.use(express.json({ limit: '15mb' }));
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


async function runVisionOcr({ imageBase64, mimeType = 'image/png' }) {
  const strictPrompt = [
    'Transcribe ONLY the exact visible text from this image as-is.',
    'Preserve the exact original language and script (Bengali, Hindi, English, math symbols, equations, numbering).',
    'Do NOT guess, complete, or auto-correct blurred or missing words.',
    'If any word is genuinely unreadable, output [UNCLEAR] in its place.',
    'Output ONLY the transcribed text without any extra commentary.'
  ].join(' ');

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const errors = [];

  if (geminiKey) {
    try {
      const geminiModel = (process.env.GEMINI_VISION_MODEL || 'gemini-2.5-flash').trim();
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: strictPrompt },
                { inline_data: { mime_type: mimeType, data: imageBase64 } }
              ]
            }
          ]
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data && data.error && data.error.message) || `Gemini Vision error (${res.status})`);
      }
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      if (!text) throw new Error('Gemini Vision returned empty text.');
      return { text, provider: 'gemini-vision', model: geminiModel };
    } catch (err) {
      errors.push(`Gemini: ${err.message}`);
    }
  }

  if (groqKey) {
    try {
      const visionModel = (process.env.VISION_MODEL || 'qwen/qwen3.8-27b').trim();
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: visionModel,
          temperature: 0.1,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: strictPrompt },
                { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } }
              ]
            }
          ]
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data && data.error && data.error.message) || `Groq Vision error (${res.status})`);
      }
      const text = data?.choices?.[0]?.message?.content?.trim() || '';
      if (!text) throw new Error('Groq Vision returned empty text.');
      return { text, provider: 'groq-vision', model: visionModel };
    } catch (err) {
      errors.push(`Groq: ${err.message}`);
    }
  }

  if (!geminiKey && !groqKey) {
    throw new Error('No Vision API key configured. Render Environment mein GEMINI_API_KEY ya GROQ_API_KEY add karein.');
  }
  throw new Error(errors.join(' | ') || 'Vision OCR failed.');
}

app.post('/api/vision-ocr', async (req, res) => {
  const { imageBase64 = '', mimeType = 'image/png' } = req.body || {};
  if (!String(imageBase64).trim()) {
    return res.status(400).json({ ok: false, error: 'imageBase64 is required.' });
  }
  try {
    const result = await runVisionOcr({ imageBase64, mimeType });
    res.json({ ok: true, ...result });
  } catch (err) {
    const rawMsg = err && err.message ? err.message : 'Vision OCR failed.';
    const isQuota = /429|quota|rate limit|resource_exhausted/i.test(rawMsg);
    const friendlyMsg = isQuota
      ? `${rawMsg} (Free tier rate limit/quota reached — crop karke chhota area bhejein ya thodi der baad try karein; Tesseract fallback active hai.)`
      : rawMsg;
    res.status(isQuota ? 429 : 502).json({
      ok: false,
      quotaExceeded: isQuota,
      error: friendlyMsg
    });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`EduNexus Teaching App running at http://localhost:${PORT}`);
});
