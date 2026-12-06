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

  const SCRIPT_PROFILES = [
    { code: 'ben', name: 'Bengali (বাংলা)', regex: /[\u0980-\u09FF]/g, instruction: 'Write the entire output in natural Bengali (বাংলা) matching the uploaded/extracted text language.' },
    { code: 'tam', name: 'Tamil (தமிழ்)', regex: /[\u0B80-\u0BFF]/g, instruction: 'Write the entire output in natural Tamil (தமிழ்) matching the uploaded/extracted text language.' },
    { code: 'tel', name: 'Telugu (తెలుగు)', regex: /[\u0C00-\u0C7F]/g, instruction: 'Write the entire output in natural Telugu (తెలుగు) matching the uploaded/extracted text language.' },
    { code: 'kan', name: 'Kannada (ಕನ್ನಡ)', regex: /[\u0C80-\u0CFF]/g, instruction: 'Write the entire output in natural Kannada (ಕನ್ನಡ) matching the uploaded/extracted text language.' },
    { code: 'mal', name: 'Malayalam (മലയാളം)', regex: /[\u0D00-\u0D7F]/g, instruction: 'Write the entire output in natural Malayalam (മലയാളം) matching the uploaded/extracted text language.' },
    { code: 'pan', name: 'Punjabi (ਪੰਜਾਬੀ)', regex: /[\u0A00-\u0A7F]/g, instruction: 'Write the entire output in natural Punjabi (ਪੰਜਾਬੀ) matching the uploaded/extracted text language.' },
    { code: 'guj', name: 'Gujarati (ગુજરાતી)', regex: /[\u0A80-\u0AFF]/g, instruction: 'Write the entire output in natural Gujarati (ગુજરાતી) matching the uploaded/extracted text language.' },
    { code: 'ori', name: 'Odia (ଓଡ଼ିଆ)', regex: /[\u0B00-\u0B7F]/g, instruction: 'Write the entire output in natural Odia (ଓଡ଼ିଆ) matching the uploaded/extracted text language.' },
    { code: 'hin', name: 'Hindi / Devanagari (हिन्दी)', regex: /[\u0900-\u097F]/g, instruction: 'Write the entire output in clear Hindi (हिन्दी / देवनागरी) matching the uploaded/extracted text language.' },
    { code: 'ara', name: 'Arabic / Urdu (العربية / اردو)', regex: /[\u0600-\u06FF]/g, instruction: 'Write the entire output in the same Arabic/Urdu script language as the uploaded/extracted text.' },
    { code: 'cyr', name: 'Russian / Cyrillic', regex: /[\u0400-\u04FF]/g, instruction: 'Write the entire output in the same Cyrillic language as the uploaded/extracted text.' },
    { code: 'cjk', name: 'East Asian (中文/日本語/한국어)', regex: /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g, instruction: 'Write the entire output in the same language as the uploaded/extracted text.' }
  ];

  function detectLanguageFromText(text) {
    const clean = String(text || '').trim();
    if (!clean) {
      return { code: 'auto', name: 'Auto Detect', instruction: 'Respond in the same language as the provided content.' };
    }

    let best = null;
    let bestCount = 0;
    for (const profile of SCRIPT_PROFILES) {
      const matches = clean.match(profile.regex);
      const count = matches ? matches.length : 0;
      if (count > bestCount) {
        bestCount = count;
        best = profile;
      }
    }

    if (best && bestCount >= 3) {
      return {
        code: best.code,
        name: best.name,
        instruction: best.instruction
      };
    }

    // Check for Hinglish / Romanized Hindi cues when Latin script is used
    const lower = clean.toLowerCase();
    const hinglishWords = ['hai', 'hain', 'kya', 'kaise', 'kyun', 'aur', 'mein', 'me', 'ka', 'ki', 'ke', 'se', 'ko', 'liye', 'samjhao', 'sawal', 'padhai'];
    const tokens = lower.split(/[^a-zA-Z]+/).filter(Boolean);
    const hinglishHits = tokens.filter(t => hinglishWords.includes(t)).length;
    if (tokens.length >= 4 && hinglishHits >= 2) {
      return {
        code: 'hinglish',
        name: 'Hinglish (Roman Hindi/English)',
        instruction: 'Write the entire output in clear Hinglish (Hindi written in Roman/English letters with simple English terms) matching the user content language.'
      };
    }

    return {
      code: 'en',
      name: 'English',
      instruction: 'Write the entire output in clear English matching the uploaded/extracted text language.'
    };
  }

  function buildFallbackSteps(topic, sourceMode, rawText, langInfo) {
    const cleanTopic = (topic || 'Chapter Topic').trim();
    const snippet = (rawText || '').trim().slice(0, 220) || `Core principles of ${cleanTopic}`;
    const langNote = langInfo && langInfo.name ? ` [${langInfo.name}]` : '';

    return [
      {
        step: 1,
        title: `Concept Foundation${langNote}: ${cleanTopic}`,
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

  function parseStructuredStepsFromAI(answerText, topic, sourceMode, rawText, stepNumber, langInfo) {
    const cleanTopic = (topic || 'Chapter Topic').trim();
    const lines = String(answerText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed = [];
    let current = null;

    for (const line of lines) {
      const stepMatch = line.match(/^(?:\*\*)?(?:Step|STEP|चरण)\s*(\d+)\s*[:\-–।]\s*(.+?)(?:\*\*)?$/i);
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

      const ruleMatch = line.match(/^(?:\*\*)?(?:Rule|Formula|Method|Concept|नियम|सूत्र)\s*[:\-–।]\s*(.+)$/i);
      if (ruleMatch && current) {
        current.rule = ruleMatch[1].replace(/\*\*/g, '').trim();
        continue;
      }

      const analogyMatch = line.match(/^(?:\*\*)?(?:Analogy|Example|Tip|उदाहरण)\s*[:\-–।]\s*(.+)$/i);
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

    return parsed.length ? parsed : buildFallbackSteps(topic, sourceMode, rawText, langInfo);
  }

  function buildPromptByAnswerType(answerType, topic, subject, sourceMode, stepIndex, stepName, rawText, customQuestion = '', langInfo = null) {
    const base = `Topic: ${topic} (${subject}). Source Type: ${sourceMode}.`;
    const langSuffix = langInfo && langInfo.instruction ? ` ${langInfo.instruction}` : '';
    if (answerType === 'custom' && customQuestion) {
      return `${base} Answer the user's specific question in clear numbered "Step 1: ...", "Step 2: ..." format based strictly on the provided content.${langSuffix}\n\nUser Question: ${customQuestion}\n\nContent:\n${rawText}`;
    }
    if (answerType === 'notes') {
      return `${base} Create concise, high-yield Short Notes in numbered "Step 1: ...", "Step 2: ..." format with key definitions, formulas, and bullet takeaways.${langSuffix}\n\nContent:\n${rawText}`;
    }
    if (answerType === 'mcq') {
      return `${base} Create 5 exam-oriented MCQs with 4 options (A-D), correct answer, and 1-line explanation in numbered "Step 1: ...", "Step 2: ..." format.${langSuffix}\n\nContent:\n${rawText}`;
    }
    if (answerType === 'exam_qa') {
      return `${base} Create important Exam Questions & Model Answers (short + long) in numbered "Step 1: ...", "Step 2: ..." format based strictly on the content.${langSuffix}\n\nContent:\n${rawText}`;
    }
    if (answerType === 'simple') {
      return `${base} Explain in very simple step-by-step language with clear rules, daily-life analogy, and zero skipped steps.${langSuffix}\n\nContent:\n${rawText}`;
    }
    return `${base} Focus Step ${stepIndex + 1}: ${stepName}. Generate clear numbered steps ("Step 1: ...", "Step 2: ...", etc.) with Rule/Formula/Method and zero-skip explanation based strictly on the provided content.${langSuffix}\n\nContent:\n${rawText}`;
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
    const detectedLang = options.detectedLanguage && options.detectedLanguage.name
      ? options.detectedLanguage
      : detectLanguageFromText(rawText);

    if (!rawText) {
      return {
        ok: false,
        source: 'none',
        answerType,
        detectedLanguage: detectedLang,
        error: 'Pehle file upload karein ya chapter/question text likhein.',
        steps: buildFallbackSteps(topic, sourceMode, rawText, detectedLang),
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
      detectedLang
    );

    const context = [
      board ? `Board: ${board}` : '',
      className ? `Class: ${className}` : '',
      `Subject: ${subject}`,
      `Chapter: ${topic}`,
      `Source Type: ${sourceMode}`,
      `Answer Type: ${answerType}`,
      `Detected Language: ${detectedLang.name}`
    ].filter(Boolean).join('\n');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'teaching',
          prompt,
          context,
          language: detectedLang.name,
          languageInstruction: detectedLang.instruction,
          meta: {
            topic,
            subject,
            sourceMode,
            answerType,
            languageCode: detectedLang.code,
            languageName: detectedLang.name,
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
        stepIndex + 1,
        detectedLang
      );

      return {
        ok: true,
        source: 'ai',
        answerType,
        detectedLanguage: detectedLang,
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
        detectedLanguage: detectedLang,
        error: err && err.message ? err.message : 'AI connection failed',
        rawAnswer: '',
        steps: buildFallbackSteps(topic, sourceMode, rawText, detectedLang)
      };
    }
  }

  function generateMicroSteps(topic, sourceMode, rawText) {
    return buildFallbackSteps(topic, sourceMode, rawText, detectLanguageFromText(rawText));
  }

  window.ChapterEngine = {
    ANSWER_TYPES,
    detectLanguageFromText,
    generateMicroSteps,
    generateAISteps,
    parseStructuredStepsFromAI
  };
})();
