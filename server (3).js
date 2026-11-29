const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname)));

// Helper to detect configured AI providers from Render Environment Variables
function getConfiguredProviders() {
    const providers = [];
    if (process.env.OPENAI_API_KEY) providers.push('OpenAI');
    if (process.env.GEMINI_API_KEY) providers.push('Gemini');
    if (process.env.GROQ_API_KEY) providers.push('Groq');
    if (process.env.OPENROUTER_API_KEY) providers.push('OpenRouter');
    return providers;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Retry helper for temporary high demand (429 / 503) or transient network errors
async function fetchWithRetry(url, options, maxRetries = 3, baseDelayMs = 1500) {
    let lastError = null;
    let lastResponse = null;
    let lastData = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetch(url, options);
            let data = {};
            try {
                data = await response.json();
            } catch (_) {
                data = {};
            }

            if (response.ok) {
                return { response, data };
            }

            lastResponse = response;
            lastData = data;

            const isRetryableStatus = response.status === 429 || response.status === 503 || response.status === 502 || response.status === 504;
            if (!isRetryableStatus || attempt === maxRetries) {
                return { response, data };
            }
        } catch (err) {
            lastError = err;
            if (attempt === maxRetries) {
                throw err;
            }
        }

        await sleep(baseDelayMs * Math.pow(2, attempt));
    }

    if (lastError) throw lastError;
    return { response: lastResponse, data: lastData };
}

// Health check endpoint expected by the frontend
app.get('/api/health', (req, res) => {
    const providers = getConfiguredProviders();
    res.json({
        status: 'ok',
        router: providers.length > 0 ? providers[0].toLowerCase() : 'unconfigured',
        providers: providers
    });
});

// AI Chat endpoint expected by the frontend (/api/chat)
app.post('/api/chat', async (req, res) => {
    try {
        const { task, prompt, context } = req.body || {};
        if (!prompt) {
            return res.status(400).json({ error: 'Prompt missing hai.' });
        }

        const systemInstruction =
            'You are an expert school/college teacher and academic evaluator. ' +
            'Use clear, accurate explanations in simple Hindi/Hinglish as requested. ' +
            'Base answers strictly on the provided chapter context.';

        const userMessage = `${prompt}

--- CHAPTER CONTEXT ---
${context || 'No context provided.'}`;

        // 1. OpenAI / Groq / OpenRouter (OpenAI-compatible endpoint)
        const openAiKey = process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY || process.env.OPENROUTER_API_KEY;
        if (openAiKey) {
            let apiUrl = 'https://api.openai.com/v1/chat/completions';
            let model = process.env.AI_MODEL || 'gpt-4o-mini';

            if (!process.env.OPENAI_API_KEY && process.env.GROQ_API_KEY) {
                apiUrl = 'https://api.groq.com/openai/v1/chat/completions';
                model = process.env.AI_MODEL || 'llama-3.3-70b-versatile';
            } else if (!process.env.OPENAI_API_KEY && process.env.OPENROUTER_API_KEY) {
                apiUrl = 'https://openrouter.ai/api/v1/chat/completions';
                model = process.env.AI_MODEL || 'google/gemini-2.0-flash-001';
            }

            const { response, data } = await fetchWithRetry(apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${openAiKey}`
                },
                body: JSON.stringify({
                    model,
                    messages: [
                        { role: 'system', content: systemInstruction },
                        { role: 'user', content: userMessage }
                    ],
                    temperature: 0.4
                })
            });

            if (!response.ok) {
                return res.status(response.status).json({
                    error: data.error?.message || 'AI provider error'
                });
            }

            const answer = data.choices?.[0]?.message?.content || 'No response generated.';
            return res.json({ answer });
        }

        // 2. Google Gemini API (with gemini-3.8-flash and fallback models)
        if (process.env.GEMINI_API_KEY) {
            const candidateModels = Array.from(new Set([
                process.env.AI_MODEL,
                'gemini-3.8-flash',
                'gemini-2.5-flash',
                'gemini-2.0-flash'
            ].filter(Boolean)));

            let lastResponse = null;
            let lastData = null;

            for (const geminiModel of candidateModels) {
                const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${process.env.GEMINI_API_KEY}`;

                const { response, data } = await fetchWithRetry(geminiUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        systemInstruction: { parts: [{ text: systemInstruction }] },
                        contents: [{ role: 'user', parts: [{ text: userMessage }] }]
                    })
                }, 2, 1200);

                lastResponse = response;
                lastData = data;

                if (response.ok) {
                    const answer = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated.';
                    return res.json({ answer });
                }

                // If model is overloaded/rate-limited or not found, try next fallback model
                const shouldTryFallback = response.status === 429 || response.status === 503 || response.status === 404;
                if (!shouldTryFallback) {
                    return res.status(response.status).json({
                        error: data.error?.message || 'Gemini API error'
                    });
                }
            }

            return res.status(lastResponse?.status || 503).json({
                error: lastData?.error?.message || 'Gemini models are currently experiencing high demand. Please try again shortly.'
            });
        }

        // If no API key is configured in Render Environment Variables
        return res.status(500).json({
            error: 'Server par koi AI API key configured nahi hai. Render Dashboard -> Environment mein OPENAI_API_KEY, GEMINI_API_KEY, GROQ_API_KEY, ya OPENROUTER_API_KEY add karein.'
        });
    } catch (err) {
        console.error('Chat API error:', err);
        return res.status(500).json({ error: err.message || 'Internal server error' });
    }
});

// Serve Complete_Chapter_Mastery_AI.html as homepage
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'Complete_Chapter_Mastery_AI.html'));
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Complete Chapter Mastery AI server running on port ${PORT}`);
});
