const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const { createHardenedMiddleware } = require("./server_hardening");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
createHardenedMiddleware(app);

// Serve static frontend files if present in project root
const publicDir = path.resolve(__dirname);
app.use(express.static(publicDir));

// Health check endpoint for Render / monitoring
app.get("/health", (req, res) => {
  res.status(200).json({ ok: true, timestamp: Date.now() });
});

// AI Teaching & Card Translation endpoint expected by chapter.js
app.post("/api/chat", async (req, res) => {
  try {
    const { task = "teaching", language = "English", prompt = "", context = "" } = req.body || {};
    const cleanPrompt = String(prompt || "").trim();
    if (!cleanPrompt) {
      return res.status(400).json({ error: "Prompt is required." });
    }

    const groqKey = process.env.GROQ_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    if (groqKey) {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
          temperature: 0.3,
          messages: [
            {
              role: "system",
              content: `You are an educational tutor. Task: ${task}. Target language: ${language}. ${context}`
            },
            { role: "user", content: cleanPrompt }
          ]
        })
      });
      const data = await r.json().catch(() => ({}));
      const answer = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (r.ok && answer) {
        return res.status(200).json({ ok: true, provider: "groq", model: data.model || "llama-3.3-70b-versatile", answer });
      }
    }

    if (geminiKey) {
      const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: `Task: ${task}\nLanguage: ${language}\n${context}\n\n${cleanPrompt}` }
              ]
            }
          ]
        })
      });
      const data = await r.json().catch(() => ({}));
      const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      const answer = Array.isArray(parts) ? parts.map((p) => p.text || "").join("\n").trim() : "";
      if (r.ok && answer) {
        return res.status(200).json({ ok: true, provider: "gemini", model: modelName, answer });
      }
    }

    // Graceful fallback response when no external LLM API key is configured
    const fallbackAnswer = [
      `Step 1: Core Breakdown (${language})`,
      `Rule: Analyze the core concept and given details carefully.`,
      `Analogy: Break a big task into small, clear steps.`,
      `${cleanPrompt.slice(0, 600)}`
    ].join("\n");

    return res.status(200).json({
      ok: true,
      provider: "local-fallback",
      model: "built-in",
      answer: fallbackAnswer
    });
  } catch (err) {
    console.error("/api/chat error:", err);
    return res.status(500).json({ error: err.message || "Chat endpoint error" });
  }
});

// Fallback to index_3.html or index.html for SPA/web routes
app.get("*", (req, res) => {
  const index3 = path.join(publicDir, "index_3.html");
  const index1 = path.join(publicDir, "index.html");
  if (fs.existsSync(index3)) {
    return res.sendFile(index3);
  }
  if (fs.existsSync(index1)) {
    return res.sendFile(index1);
  }
  return res.status(200).send("Server is running.");
});

// Global error handler so unhandled errors don't crash the process silently
app.use((err, req, res, next) => {
  console.error("Unhandled server error:", err);
  res.status(err.status || 500).json({ error: err.message || "Internal Server Error" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server listening on port ${PORT}`);
});
