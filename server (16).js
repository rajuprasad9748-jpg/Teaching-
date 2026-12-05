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
  chapters: [],
  answerCache: {}
};

function readStore() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultStore, null, 2));
    return JSON.parse(JSON.stringify(defaultStore));
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object') {
      return JSON.parse(JSON.stringify(defaultStore));
    }
    return {
      ...defaultStore,
      ...parsed,
      assignments: {
        ...defaultStore.assignments,
        ...(parsed.assignments && typeof parsed.assignments === 'object' ? parsed.assignments : {})
      },
      users: Array.isArray(parsed.users) ? parsed.users : [],
      chapters: Array.isArray(parsed.chapters) ? parsed.chapters : [],
      answerCache: parsed.answerCache && typeof parsed.answerCache === 'object' ? parsed.answerCache : {}
    };
  } catch (err) {
    return JSON.parse(JSON.stringify(defaultStore));
  }
}

function writeStore(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function applyMultiElementTransform(text, options = {}) {
  const input = String(text || '');
  const enableWords = Boolean(options.words);
  const enableNumbers = Boolean(options.numbers);
  const enableSymbols = Boolean(options.symbols);

  return input.replace(/([A-Za-z]+)|(\d+(?:\.\d+)?)|([^\w\s])/g, (match, wordPart, numPart, symPart) => {
    if (wordPart && enableWords) {
      return typeof options.transformWord === 'function' ? options.transformWord(wordPart) : wordPart.toUpperCase();
    }
    if (numPart && enableNumbers) {
      return typeof options.transformNumber === 'function' ? options.transformNumber(numPart) : String(Number(numPart) + 1);
    }
    if (symPart && enableSymbols) {
      return typeof options.transformSymbol === 'function' ? options.transformSymbol(symPart) : '*';
    }
    return match;
  });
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

  const formattingRule = ' Never put Hindi/Devanagari words inside LaTeX math delimiters ($...$ or \\[...\\]). Keep all Hindi text outside math blocks. Use clean Markdown tables.';
  const systemPrompt =
    (task === 'doubt'
      ? 'You are a helpful school tutor. Give a clear direct answer, simple step-by-step explanation, and an example.'
      : 'You are an expert teacher. Break concepts and questions down into clear, numbered, zero-skip micro-steps with rules, formulas, and explanations.') + formattingRule;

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
    adminInitialized: Boolean(store.adminInitialized),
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

app.post('/api/transform', async (req, res) => {
  const {
    text = '',
    modes = [],
    targetLang = 'hi',
    useAI = false
  } = req.body || {};

  const modeList = Array.isArray(modes) ? modes : [];
  const enableWords = modeList.includes('word');
  const enableNumbers = modeList.includes('number');
  const enableSymbols = modeList.includes('symbol');

  if (!String(text).trim()) {
    return res.status(400).json({ ok: false, error: 'Text is required for transformation.' });
  }

  if (useAI && getGroqConfig().apiKey) {
    try {
      const promptText = `Transform the following text in a single pass. Active modes: ${modeList.join(', ') || 'none'}. Target language for words/numbers if applicable: ${targetLang}. Preserve structure and return only the transformed text.`;
      const result = await generateWithGroq({
        task: 'teaching',
        prompt: promptText,
        context: String(text)
      });
      return res.json({
        ok: true,
        provider: 'groq',
        model: result.model,
        transformedText: result.answer
      });
    } catch (err) {
      return res.status(502).json({
        ok: false,
        error: err && err.message ? err.message : 'AI transform failed.'
      });
    }
  }

  const transformedText = applyMultiElementTransform(String(text), {
    words: enableWords,
    numbers: enableNumbers,
    symbols: enableSymbols
  });

  return res.json({
    ok: true,
    modes: modeList,
    transformedText
  });
});

app.get('/', (req, res) => {
  const indexPath = path.join(__dirname, 'index.html');
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  res.status(404).send('index.html not found');
});

app.listen(PORT, () => {
  console.log(`EduNexus Teaching App running at http://localhost:${PORT}`);
});
