(function () {
  const DEFAULT_STEP_NAMES = [
    'Chapter Introduction',
    'Basic Knowledge',
    'Topic-wise Division',
    'Concept Explanation',
    'Easy to Advanced Explanation',
    'Examples',
    'Visual Learning',
    'Formula, Rules & Definitions',
    'Question Types',
    'Question Solving Method',
    'Common Mistakes',
    'Practice Questions',
    'Chapter Test',
    'Doubt Clearing',
    'Final Mastery Test'
  ];

  const ANSWER_TYPES = [
    { key: 'step_by_step', label: 'Step-by-Step Teaching' },
    { key: 'notes', label: 'Short Notes' },
    { key: 'mcq', label: 'MCQ Practice' },
    { key: 'exam_qa', label: 'Exam Q&A' },
    { key: 'simple', label: 'Simple Hindi/English' },
    { key: 'custom', label: 'Custom / Manual Question' }
  ];

  const INDIAN_LANGUAGES = [
    { code: 'en', label: 'English', tesseract: 'eng', bcp47: 'en-IN' },
    { code: 'hi', label: 'Hindi (हिन्दी)', tesseract: 'hin', bcp47: 'hi-IN' },
    { code: 'bn', label: 'Bengali (বাংলা)', tesseract: 'ben', bcp47: 'bn-IN' },
    { code: 'mr', label: 'Marathi (मराठी)', tesseract: 'mar', bcp47: 'mr-IN' },
    { code: 'ta', label: 'Tamil (தமிழ்)', tesseract: 'tam', bcp47: 'ta-IN' },
    { code: 'te', label: 'Telugu (తెలుగు)', tesseract: 'tel', bcp47: 'te-IN' },
    { code: 'gu', label: 'Gujarati (ગુજરાતી)', tesseract: 'guj', bcp47: 'gu-IN' },
    { code: 'kn', label: 'Kannada (ಕನ್ನಡ)', tesseract: 'kan', bcp47: 'kn-IN' },
    { code: 'ml', label: 'Malayalam (മലയാളം)', tesseract: 'mal', bcp47: 'ml-IN' },
    { code: 'pa', label: 'Punjabi (ਪੰਜਾਬੀ)', tesseract: 'pan', bcp47: 'pa-IN' },
    { code: 'or', label: 'Odia (ଓଡ଼ିଆ)', tesseract: 'ori', bcp47: 'or-IN' },
    { code: 'as', label: 'Assamese (অসমীয়া)', tesseract: 'asm', bcp47: 'as-IN' },
    { code: 'ur', label: 'Urdu (اردو)', tesseract: 'urd', bcp47: 'ur-IN' },
    { code: 'ne', label: 'Nepali (नेपाली)', tesseract: 'nep', bcp47: 'ne-IN' },
    { code: 'sa', label: 'Sanskrit (संस्कृतम्)', tesseract: 'san', bcp47: 'sa-IN' }
  ];

  function getLanguageMeta(codeOrName) {
    const q = String(codeOrName || '').trim().toLowerCase();
    if (!q || q === 'auto') return null;
    return INDIAN_LANGUAGES.find(
      l => l.code === q || l.label.toLowerCase() === q || l.label.toLowerCase().startsWith(q + ' ') || l.tesseract === q
    ) || { code: q, label: codeOrName, tesseract: 'eng', bcp47: 'en-IN' };
  }

  function detectLanguageFromText(text, fallbackCode = 'en') {
    const s = String(text || '');
    if (/[\u0980-\u09FF]/.test(s)) {
      return /[\u09F0\u09F1]/.test(s) ? 'as' : 'bn';
    }
    if (/[\u0A00-\u0A7F]/.test(s)) return 'pa';
    if (/[\u0A80-\u0AFF]/.test(s)) return 'gu';
    if (/[\u0B00-\u0B7F]/.test(s)) return 'or';
    if (/[\u0B80-\u0BFF]/.test(s)) return 'ta';
    if (/[\u0C00-\u0C7F]/.test(s)) return 'te';
    if (/[\u0C80-\u0CFF]/.test(s)) return 'kn';
    if (/[\u0D00-\u0D7F]/.test(s)) return 'ml';
    if (/[\u0600-\u06FF]/.test(s)) return 'ur';
    if (/[\u0900-\u097F]/.test(s)) {
      if (/\b(आहे|आणि|साठी|मध्ये|करून|होते)\b/.test(s)) return 'mr';
      if (/\b(छ|छु|हो|रहे|अवश्य)\b/.test(s)) return 'ne';
      return 'hi';
    }
    // Check Hinglish / Romanized Hindi cues when Devanagari is not present
    const lower = s.toLowerCase();
    if (/\b(kya|hai|hain|aur|nahi|kaise|kyun|samjhao|batao|sawal|padhai|chapter|niyam|sutra|upar|niche)\b/.test(lower)) {
      return 'hi';
    }
    return fallbackCode || 'en';
  }

  function buildFallbackSteps(topic, sourceMode, rawText, langLabel = '') {
    const cleanTopic = (topic || 'Chapter Topic').trim();
    const snippet = (rawText || '').trim().slice(0, 220) || `Core principles of ${cleanTopic}`;
    const langNote = langLabel ? ` [${langLabel}]` : '';

    return [
      {
        step: 1,
        title: `Concept Foundation: ${cleanTopic}${langNote}`,
        rule: 'Definition & Core Rule',
        analogy: 'Think of this concept like a blueprint before constructing a building.',
        explanation: `Start by identifying what ${cleanTopic} solves and how input (${String(sourceMode || 'text').toUpperCase()}) maps to the target result.`
      },
      {
        step: 2,
        title: 'Given Data & Source Extraction',
        rule: 'Extract Knowns & Constraints',
        analogy: 'Sorting ingredients before cooking saves mistakes.',
        explanation: `Key extracted context: "${snippet}". Separate known values from what must be proven or solved.`
      },
      {
        step: 3,
        title: 'Formula / Method Selection',
        rule: 'Apply Appropriate Rule or Theorem',
        analogy: 'Choosing the right wrench for a specific bolt.',
        explanation: `Select the standard rule for ${cleanTopic} and verify every condition holds before substituting values.`
      },
      {
        step: 4,
        title: 'Step-by-Step Execution & Verification',
        rule: 'Zero-Skip Calculation & Sanity Check',
        analogy: 'Double-checking units and signs prevents silent errors.',
        explanation: `Carry out each transition explicitly, check edge cases, and summarize the final takeaway for revision.`
      }
    ];
  }

  function parseStructuredStepsFromAI(answerText, topic, sourceMode, rawText, stepNumber) {
    const cleanTopic = (topic || 'Chapter Topic').trim();
    const lines = String(answerText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed = [];
    let current = null;

    for (const line of lines) {
      const stepMatch = line.match(/^(?:\*\*)?(?:Step|STEP|चरण|ধাপ)\s*(\d+)\s*[:\-–]\s*(.+?)(?:\*\*)?$/i);
      if (stepMatch) {
        if (current) parsed.push(current);
        current = {
          step: Number(stepMatch[1]) || parsed.length + 1,
          title: stepMatch[2].replace(/\*\*/g, '').trim(),
          rule: `Rule / Concept — ${cleanTopic}`,
          analogy: 'Step-by-step guided learning breakdown.',
          explanation: ''
        };
        continue;
      }

      const ruleMatch = line.match(/^(?:\*\*)?(?:Rule|Formula|Method|Concept|नियम|सूत्र|নিয়ম|সূত্র)\s*[:\-–]\s*(.+)$/i);
      if (ruleMatch && current) {
        current.rule = ruleMatch[1].replace(/\*\*/g, '').trim();
        continue;
      }

      const analogyMatch = line.match(/^(?:\*\*)?(?:Analogy|Example|Tip|उदाहरण|উদাহরণ)\s*[:\-–]\s*(.+)$/i);
      if (analogyMatch && current) {
        current.analogy = analogyMatch[1].replace(/\*\*/g, '').trim();
        continue;
      }

      if (!current) {
        current = {
          step: Number(stepNumber) || 1,
          title: `${DEFAULT_STEP_NAMES[(Number(stepNumber) || 1) - 1] || cleanTopic}`,
          rule: `AI Guided Explanation — ${cleanTopic}`,
          analogy: 'Generated from uploaded chapter/file context.',
          explanation: ''
        };
      }
      current.explanation = current.explanation
        ? `${current.explanation}\n${line}`
        : line;
    }

    if (current) parsed.push(current);

    if (!parsed.length && String(answerText || '').trim()) {
      return [
        {
          step: Number(stepNumber) || 1,
          title: `${DEFAULT_STEP_NAMES[(Number(stepNumber) || 1) - 1] || cleanTopic}`,
          rule: `AI Answer — ${cleanTopic}`,
          analogy: `Source: ${String(sourceMode || 'text').toUpperCase()}`,
          explanation: String(answerText).trim()
        }
      ];
    }

    return parsed.length ? parsed : buildFallbackSteps(topic, sourceMode, rawText);
  }

  function buildPromptByAnswerType(answerType, topic, subject, sourceMode, stepIndex, stepName, rawText, customQuestion = '', targetLangLabel = '') {
    const langPrefix = targetLangLabel
      ? `Write the entire response strictly in ${targetLangLabel}. Do not use English for titles, rules, analogies, or explanations unless a mathematical expression, symbol, or proper noun requires it. `
      : 'Write the entire response strictly in the exact same language as the provided content. ';
    const base = `${langPrefix}Topic: ${topic} (${subject}). Source Type: ${sourceMode}.`;

    if (answerType === 'custom' && customQuestion) {
      return `${base} Answer the user's specific question in clear numbered "Step 1: ...", "Step 2: ..." format based strictly on the provided content.\n\nUser Question: ${customQuestion}\n\nContent:\n${rawText}`;
    }
    if (answerType === 'notes') {
      return `${base} Create concise, high-yield Short Notes in numbered "Step 1: ...", "Step 2: ..." format with key definitions, formulas, and bullet takeaways.\n\nContent:\n${rawText}`;
    }
    if (answerType === 'mcq') {
      return `${base} Create 5 exam-oriented MCQs with 4 options (A-D), correct answer, and 1-line explanation in numbered "Step 1: ...", "Step 2: ..." format.\n\nContent:\n${rawText}`;
    }
    if (answerType === 'exam_qa') {
      return `${base} Create important Exam Questions & Model Answers (short + long) in numbered "Step 1: ...", "Step 2: ..." format based strictly on the content.\n\nContent:\n${rawText}`;
    }
    if (answerType === 'simple') {
      return `${base} Explain in very simple, easy-to-understand language with clear rules, daily-life analogy, and zero skipped steps.\n\nContent:\n${rawText}`;
    }
    return `${base} Focus Step ${stepIndex + 1}: ${stepName}. Generate clear numbered steps ("Step 1: ...", "Step 2: ...", etc.) with Rule/Formula/Method and zero-skip explanation based strictly on the provided content.\n\nContent:\n${rawText}`;
  }

  async function generateAISteps(options = {}) {
    const topic = (options.topic || options.chapter || 'Chapter Topic').trim();
    const subject = (options.subject || 'General').trim();
    const board = (options.board || '').trim();
    const className = (options.className || '').trim();
    const sourceMode = (options.sourceMode || options.sourceType || 'text').trim();
    const rawText = String(options.rawText || options.content || '').trim();
    const stepIndex = Math.max(0, Math.min(14, Number(options.stepIndex ?? 0) || 0));
    const stepName = options.stepName || DEFAULT_STEP_NAMES[stepIndex] || 'Concept Explanation';
    const answerType = options.answerType || (options.simplify ? 'simple' : 'step_by_step');
    const customQuestion = String(options.customQuestion || '').trim();
    const resolvedLangCode = options.languageCode || detectLanguageFromText(rawText || customQuestion || topic, 'en');
    const langMeta = getLanguageMeta(resolvedLangCode) || getLanguageMeta('en');
    const targetLangLabel = langMeta ? langMeta.label : 'English';

    if (!rawText) {
      return {
        ok: false,
        source: 'none',
        answerType,
        languageCode: resolvedLangCode,
        languageLabel: targetLangLabel,
        error: 'Pehle file upload karein ya chapter/question text likhein.',
        steps: buildFallbackSteps(topic, sourceMode, rawText, targetLangLabel),
        rawAnswer: ''
      };
    }

    const prompt = buildPromptByAnswerType(
      answerType,
      topic,
      subject,
      sourceMode,
      stepIndex,
      stepName,
      rawText,
      customQuestion,
      targetLangLabel
    );

    const context = [
      board ? `Board: ${board}` : '',
      className ? `Class: ${className}` : '',
      `Subject: ${subject}`,
      `Chapter: ${topic}`,
      `Source Type: ${sourceMode}`,
      `Answer Type: ${answerType}`,
      `Output Language: ${targetLangLabel}`
    ].filter(Boolean).join('\n');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'teaching',
          language: targetLangLabel,
          prompt,
          context,
          meta: {
            topic,
            subject,
            sourceMode,
            answerType,
            languageCode: resolvedLangCode,
            languageLabel: targetLangLabel,
            stepNumber: stepIndex + 1,
            stepName
          }
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data || !data.answer) {
        throw new Error((data && data.error) || `AI request failed (${response.status})`);
      }

      const steps = parseStructuredStepsFromAI(
        data.answer,
        topic,
        sourceMode,
        rawText,
        stepIndex + 1
      );

      return {
        ok: true,
        source: 'ai',
        answerType,
        languageCode: resolvedLangCode,
        languageLabel: targetLangLabel,
        provider: data.provider || 'groq',
        model: data.model || '',
        rawAnswer: data.answer,
        steps
      };
    } catch (err) {
      return {
        ok: false,
        source: 'fallback',
        answerType,
        languageCode: resolvedLangCode,
        languageLabel: targetLangLabel,
        error: err && err.message ? err.message : 'AI connection failed',
        rawAnswer: '',
        steps: buildFallbackSteps(topic, sourceMode, rawText, targetLangLabel)
      };
    }
  }

  async function translateStepCard(stepObj, targetLangCode) {
    const langMeta = getLanguageMeta(targetLangCode) || getLanguageMeta('hi');
    const targetLabel = langMeta ? langMeta.label : targetLangCode;
    const payload = {
      step: stepObj.step || 1,
      title: String(stepObj.title || ''),
      rule: String(stepObj.rule || ''),
      analogy: String(stepObj.analogy || ''),
      explanation: String(stepObj.explanation || '')
    };

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'translate_card',
          language: targetLabel,
          context: `Target Indian Language: ${targetLabel}. Keep formulas, equations, and numbers intact.`,
          prompt: `Translate this card JSON into ${targetLabel}:\n${JSON.stringify(payload)}`
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data || !data.answer) {
        throw new Error((data && data.error) || 'Translation failed');
      }

      const cleaned = String(data.answer).replace(/^```(?:json)?\s*|\s*```$/gim, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          ok: true,
          card: {
            ...stepObj,
            title: parsed.title || payload.title,
            rule: parsed.rule || payload.rule,
            analogy: parsed.analogy || payload.analogy,
            explanation: parsed.explanation || payload.explanation,
            convertedLanguage: langMeta.code,
            convertedLanguageLabel: targetLabel
          }
        };
      }

      return {
        ok: true,
        card: {
          ...stepObj,
          explanation: cleaned,
          convertedLanguage: langMeta.code,
          convertedLanguageLabel: targetLabel
        }
      };
    } catch (err) {
      return {
        ok: false,
        error: err && err.message ? err.message : 'Card translation failed',
        card: { ...stepObj }
      };
    }
  }

  function generateMicroSteps(topic, sourceMode, rawText, langLabel = '') {
    return buildFallbackSteps(topic, sourceMode, rawText, langLabel);
  }

  window.ChapterEngine = {
    ANSWER_TYPES,
    INDIAN_LANGUAGES,
    getLanguageMeta,
    detectLanguageFromText,
    generateMicroSteps,
    generateAISteps,
    translateStepCard,
    parseStructuredStepsFromAI
  };
})();
