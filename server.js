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
  const visionModel = (process.env.VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct').trim();
  return { apiKey, model, visionModel };
}

function detectLanguageLabelFromText(text = '') {
  const s = String(text || '');
  if (/[\u0980-\u09FF]/.test(s)) {
    return /[\u09F0\u09F1]/.test(s) ? 'Assamese (অসমীয়া)' : 'Bengali (বাংলা)';
  }
  if (/[\u0A00-\u0A7F]/.test(s)) return 'Punjabi (ਪੰਜਾਬੀ)';
  if (/[\u0A80-\u0AFF]/.test(s)) return 'Gujarati (ગુજરાતી)';
  if (/[\u0B00-\u0B7F]/.test(s)) return 'Odia (ଓଡ଼ିଆ)';
  if (/[\u0B80-\u0BFF]/.test(s)) return 'Tamil (தமிழ்)';
  if (/[\u0C00-\u0C7F]/.test(s)) return 'Telugu (తెలుగు)';
  if (/[\u0C80-\u0CFF]/.test(s)) return 'Kannada (ಕನ್ನಡ)';
  if (/[\u0D00-\u0D7F]/.test(s)) return 'Malayalam (മലയാളം)';
  if (/[\u0600-\u06FF]/.test(s)) return 'Urdu (اردو)';
  if (/[\u0900-\u097F]/.test(s)) {
    if (/\b(आहे|आणि|साठी|मध्ये|करून|होते)\b/.test(s)) return 'Marathi (मराठी)';
    if (/\b(छ|छु|हो|रहे|अवश्य)\b/.test(s)) return 'Nepali (नेपाली)';
    return 'Hindi (हिन्दी)';
  }
  return '';
}

async function generateWithGroq({ task, prompt, context, language }) {
  const { apiKey, model } = getGroqConfig();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured in Render environment variables.');
  }
  if (typeof fetch !== 'function') {
    throw new Error('Global fetch is unavailable in this Node runtime. Use Node 18+.');
  }

  const detectedFromContent = detectLanguageLabelFromText(`${context || ''}\n${prompt || ''}`);
  const isExplicitMode = Boolean(language && !/^auto(\s+detect)?$/i.test(String(language).trim()));
  const effectiveLang = isExplicitMode
    ? String(language).trim()
    : (detectedFromContent || '');

  const langDirective = effectiveLang
    ? `CRITICAL LANGUAGE RULE: Write EVERY word of your response strictly in ${effectiveLang}. Do NOT switch to English or another language for headings, labels, or explanations unless a math formula, symbol, or proper noun requires it.`
    : 'CRITICAL LANGUAGE RULE: Detect the exact language of the user content/question and write EVERY word of your response strictly in that same language. If the content is in Bengali (বাংলা), write completely in Bengali. If Hindi (हिन्दी), write completely in Hindi. If English, write completely in English.';

  const systemPrompt =
    task === 'translate_card'
      ? `You are a precise educational card translator for Indian languages. Translate the provided card fields (title, rule, analogy, explanation) accurately into ${effectiveLang || 'the target language'}. Preserve math expressions ($...$, $$...$$, \\(...\\), \\[...\\] ), numbers, and code/formulas unchanged. Return ONLY valid JSON with keys: {"title":"...","rule":"...","analogy":"...","explanation":"..."}.`
      : task === 'doubt'
        ? `You are a helpful school tutor. Give a clear direct answer, simple step-by-step explanation, and an example. ${langDirective}`
        : `You are an expert teacher. Break concepts and questions down into clear, numbered, zero-skip micro-steps with rules, formulas, and explanations. ${langDirective}`;

  const userContent = [
    effectiveLang ? `Target Language: ${effectiveLang}` : 'Target Language: Same as the content below',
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
        temperature: task === 'translate_card' ? 0.15 : 0.3,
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

    return { answer, model, language: effectiveLang };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('Groq API request timed out. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function extractOcrWithVision({ imageDataUrl, language, prompt }) {
  const { apiKey, visionModel } = getGroqConfig();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured.');
  }
  if (!imageDataUrl || !/^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(imageDataUrl)) {
    throw new Error('Valid base64 image data URL is required for Vision OCR.');
  }
  if (typeof fetch !== 'function') {
    throw new Error('Global fetch is unavailable in this Node runtime.');
  }

  const isExplicitMode = Boolean(language && !/^auto(\s+detect)?$/i.test(String(language).trim()));
  const langInstruction = isExplicitMode
    ? `Extract all visible text and mathematical expressions accurately in the image's language (expected: ${language}). Preserve original script (such as Bengali বাংলা, Hindi हिन्दी, Tamil, Telugu, English, etc.) and math symbols/fractions/exponents.`
    : `Auto-detect the language and script of the text in the image (such as Bengali বাংলা, Hindi हिन्दी, Marathi, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi, Odia, Urdu, English, etc.) and extract all visible text and mathematical expressions in its ORIGINAL script and language. Do NOT translate into English unless the text itself is in English.`;

  const userText = [
    langInstruction,
    prompt ? `Additional note: ${prompt}` : '',
    'Return ONLY the extracted text cleanly without extra commentary.'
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
        model: visionModel,
        temperature: 0.1,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: userText },
              { type: 'image_url', image_url: { url: imageDataUrl } }
            ]
          }
        ]
      }),
      signal: controller.signal
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data && data.error && data.error.message) || `Vision OCR error (${res.status})`;
      throw new Error(msg);
    }

    const text = data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content
        ? data.choices[0].message.content.trim()
        : '';

    if (!text) {
      throw new Error('Vision OCR returned empty text.');
    }

    return { text, model: visionModel };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('Vision OCR request timed out.');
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
  const { apiKey, model, visionModel } = getGroqConfig();
  const providers = [];
  if (apiKey) providers.push('groq');

  res.json({
    ok: true,
    adminInitialized: store.adminInitialized,
    aiConfigured: Boolean(apiKey),
    providers,
    model,
    visionModel,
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

app.post('/api/ocr', async (req, res) => {
  const { imageDataUrl = '', language = '', prompt = '' } = req.body || {};
  if (!String(imageDataUrl || '').trim()) {
    return res.status(400).json({ ok: false, error: 'imageDataUrl is required.' });
  }

  try {
    const result = await extractOcrWithVision({
      imageDataUrl: String(imageDataUrl),
      language: String(language || ''),
      prompt: String(prompt || '')
    });
    res.json({
      ok: true,
      provider: 'groq-vision',
      model: result.model,
      text: result.text
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err && err.message ? err.message : 'Vision OCR failed.'
    });
  }
});

app.post('/api/chat', async (req, res) => {
  const { task = 'teaching', prompt = '', context = '', language = '' } = req.body || {};
  if (!String(prompt).trim() && !String(context).trim()) {
    return res.status(400).json({ ok: false, error: 'Prompt or chapter content is required.' });
  }

  try {
    const result = await generateWithGroq({
      task: String(task),
      prompt: String(prompt),
      context: String(context),
      language: String(language || '')
    });
    res.json({
      ok: true,
      provider: 'groq',
      model: result.model,
      language: result.language,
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
