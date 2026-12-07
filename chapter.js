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

  // ==================== OCR CLEANUP & STRUCTURED SOURCE PARSER ====================
  // Works strictly for "Saved OCR / Source Text" segmentation into individual
  // Theory blocks (each with its own sub-points/sub-parts) and Question blocks
  // (each with its own sub-parts (a), (b), (i), (ii), etc.) without mixing.

  function normalizeOcrRawText(rawText) {
    let text = String(rawText || '')
      .replace(/\r\n?/g, '\n')
      .replace(/\u00A0/g, ' ')
      .replace(/[\u200B-\u200D\uFEFF]/g, '');

    // Fix hyphenated line-break word splits from PDF/Image OCR (e.g., "photo-\nsynthesis" -> "photosynthesis")
    text = text.replace(/([A-Za-z\u0900-\u0D7F])-\s*\n\s*([A-Za-z\u0900-\u0D7F])/g, '$1$2');

    // Normalize common OCR typos for question prefixes at line starts:
    // e.g. "0.1", "O.1", "Q 1.", "Ques 1", "प्र. 1", "প্রশ্ন ১"
    const rawLines = text.split('\n');
    const cleanedLines = rawLines.map((line) => {
      let l = line.replace(/[ \t]+/g, ' ').trim();
      if (!l) return '';
      // Fix OCR misreading "Q." as "0." or "O." when followed by digit + delimiter
      l = l.replace(/^[0O]\s*\.\s*(\d{1,3}\s*[\.\)\]:\-])/i, 'Q.$1');
      // Fix "Q 1." -> "Q.1."
      l = l.replace(/^Q\s+(\d{1,3}\s*[\.\)\]:\-])/i, 'Q.$1');
      return l;
    });

    return cleanedLines.join('\n').trim();
  }

  function isExerciseSectionHeader(line) {
    const clean = String(line || '').replace(/[:\-–—\*#]+/g, ' ').trim();
    if (!clean || clean.length > 90) return false;
    return /^(?:exercise|exercises|practice\s+questions?|review\s+questions?|short\s+answer\s+questions?|long\s+answer\s+questions?|very\s+short\s+answer|multiple\s+choice\s+questions?|mcqs?|numericals?|problems?|assignment|worksheet|test\s+yourself|question\s+bank|अभ्यास|प्रश्नावली|प्रश्न\s+उत्तर|অভ্যাস|অনুশীলনী|প্রশ্নাবলী|প্রশ্নোত্তর)\b/i.test(clean);
  }

  function isSubPartLine(line) {
    const l = String(line || '').trim();
    if (!l) return false;
    // Matches (a), (b), a), b), (i), (ii), (iii), (iv), (v), (vi), (1), (2), (क), (ख), (গ), (ঘ)
    if (/^\(\s*(?:[a-z]|[ivxlcdm]{1,5}|\d{1,2}|[क-ह]|[অ-হ])\s*\)(?:\s|$)/i.test(l)) return true;
    if (/^(?:[a-z]|[ivxlcdm]{1,5}|[क-ह]|[অ-হ])\s*[\)\.](?:\s|$)/i.test(l)) {
      if (/^(?:i\.e\.|e\.g\.|etc\.|vs\.|dr\.|mr\.|mrs\.|ms\.|prof\.|fig\.|no\.)/i.test(l)) return false;
      return true;
    }
    if (/^(?:sub[\-\s]?question|part)\s*[\(\[]?[a-z0-9ivx]+[\)\]]?[:\.\-\)]/i.test(l)) return true;
    return false;
  }

  function isBulletOrPointLine(line) {
    const l = String(line || '').trim();
    if (!l) return false;
    return /^(?:[\-\*\•\▪\▸\►\→\➤\✓\✔]|=>|->|\(\s*(?:[a-z]|[ivxlcdm]{1,5}|\d{1,2}|[क-ह]|[অ-হ])\s*\)|(?:[a-z]|[ivxlcdm]{1,5}|[क-ह]|[অ-হ])\s*[\)\.])\s+/i.test(l);
  }

  function matchTopLevelQuestion(line, inExerciseZone) {
    const l = String(line || '').trim();
    if (!l) return null;
    if (isSubPartLine(l)) return null;

    // 1. Explicit Question prefixes: Q1, Q.1, Q-1, Question 1, Ques. 1, Pr. 1, प्रश्न 1, প্রশ্ন ১
    const explicitQ = l.match(/^(?:Question|Ques|Q|Pr|प्र|प्रश्न|প্রশ্ন)\s*[\.\:\-\#]?\s*(\d{1,3}|[\u0966-\u096F]{1,3}|[\u09E6-\u09EF]{1,3})\s*[\.\)\:\-\]]?\s*(.*)$/i);
    if (explicitQ) {
      return {
        numberLabel: explicitQ[1],
        inlineRest: explicitQ[2] || ''
      };
    }

    // 2. Numbered items: "1. ...", "2) ...", "12. ...", "१. ...", "১. ..."
    const numMatch = l.match(/^(\d{1,3}|[\u0966-\u096F]{1,3}|[\u09E6-\u09EF]{1,3})\s*[\.\)\:]\s+(.+)$/);
    if (numMatch) {
      const rest = numMatch[2].trim();
      const hasQuestionMark = /\?\s*$/.test(l) || /\?/.test(rest);
      const startsWithInterrogativeOrCommand = /^(?:what|why|how|when|where|who|whom|whose|which|define|explain|describe|state|write|list|name|differentiate|distinguish|compare|calculate|find|solve|prove|show\s+that|derive|discuss|enumerate|classify|illustrate|give\s+(?:an?\s+)?(?:example|reason|account|definition)|what\s+do\s+you\s+mean|how\s+does|how\s+do|is\s+it|can\s+you|क्या|क्यों|कैसे|कब|कहाँ|कौन|किसे|परिभाषित|व्याख्या|वर्णन|स्पष्ट|अंतर|सिद्ध|हल|ज्ञात|लिखिए|बताइए|কী|কেন|কীভাবে|কখন|কোথায়|কে|কাকে|সংজ্ঞা|ব্যাখ্যা|বর্ণনা|পার্থক্য|প্রমাণ|সমাধান|নির্ণয়|লেখ|বল)\b/i.test(rest);

      if (inExerciseZone || hasQuestionMark || startsWithInterrogativeOrCommand) {
        return {
          numberLabel: numMatch[1],
          inlineRest: rest
        };
      }
    }

    return null;
  }

  function isTheoryHeadingLine(line, nextLine) {
    const l = String(line || '').trim();
    if (!l || l.length > 95) return false;
    if (isSubPartLine(l) || isBulletOrPointLine(l)) return false;
    if (/\?\s*$/.test(l)) return false;

    if (/^(?:chapter|unit|topic|section|lesson|module|part|theory|concept|theorem|law|principle|definition|अध्याय|इकाई|विषय|सिद्धांत|परिभाषा|অধ্যায়|একক|বিষয়|তত্ত্ব|সংজ্ঞা)\s*[\d\.\:\-]*\s*.*/i.test(l)) {
      return true;
    }

    if (/^\d+(?:\.\d+)*\s*[\.\)\:\-]?\s+[A-Z\u0900-\u0D7F][^\?\!\.]{2,80}$/.test(l)) {
      return true;
    }

    const endsWithSentencePunct = /[\.\?\!।॥;]$/.test(l);
    const wordCount = l.split(/\s+/).length;
    if (!endsWithSentencePunct && wordCount >= 1 && wordCount <= 10 && nextLine && nextLine.trim().length > 20) {
      return true;
    }

    return false;
  }

  function mergeBrokenOcrLines(lines) {
    const merged = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line === '') {
        if (merged.length && merged[merged.length - 1] !== '') {
          merged.push('');
        }
        continue;
      }

      if (merged.length === 0 || merged[merged.length - 1] === '') {
        merged.push(line);
        continue;
      }

      const prev = merged[merged.length - 1];
      const nextLine = i + 1 < lines.length ? lines[i + 1] : '';

      const currentStartsNewStructure =
        isExerciseSectionHeader(line) ||
        Boolean(matchTopLevelQuestion(line, false)) ||
        isSubPartLine(line) ||
        isBulletOrPointLine(line) ||
        isTheoryHeadingLine(line, nextLine);

      const prevIsHeadingOrHeader =
        isExerciseSectionHeader(prev) ||
        isTheoryHeadingLine(prev, line);

      if (currentStartsNewStructure || prevIsHeadingOrHeader) {
        merged.push(line);
      } else {
        // Keep broken OCR lines inside the same paragraph/question together without splitting mid-sentence
        merged[merged.length - 1] = `${prev} ${line}`;
      }
    }
    return merged;
  }

  function parseSavedSourceBlocks(rawText) {
    const normalized = normalizeOcrRawText(rawText);
    if (!normalized) return [];

    const rawLines = normalized.split('\n');
    const lines = mergeBrokenOcrLines(rawLines);

    const blocks = [];
    let inExerciseZone = false;
    let currentBlock = null;
    let pendingTheoryHeading = '';

    function flushCurrent() {
      if (!currentBlock) return;
      const body = currentBlock.lines.join('\n').trim();
      if (body || currentBlock.title) {
        blocks.push({
          type: currentBlock.type, // 'theory' | 'question'
          title: currentBlock.title,
          content: body
        });
      }
      currentBlock = null;
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const nextLine = i + 1 < lines.length ? lines[i + 1] : '';

      if (line === '') {
        if (currentBlock && currentBlock.type === 'theory') {
          let lookahead = '';
          for (let j = i + 1; j < lines.length; j++) {
            if (lines[j] !== '') {
              lookahead = lines[j];
              break;
            }
          }
          if (lookahead && !isSubPartLine(lookahead) && !isBulletOrPointLine(lookahead)) {
            flushCurrent();
          }
        }
        continue;
      }

      if (isExerciseSectionHeader(line)) {
        flushCurrent();
        pendingTheoryHeading = '';
        inExerciseZone = true;
        continue;
      }

      const qMatch = matchTopLevelQuestion(line, inExerciseZone);
      if (qMatch) {
        flushCurrent();
        pendingTheoryHeading = '';
        inExerciseZone = true;
        currentBlock = {
          type: 'question',
          qNum: qMatch.numberLabel,
          title: '',
          lines: [line]
        };
        continue;
      }

      // Inside a Question block: keep all sub-parts ((a), (b), (i), (ii)) and continuation lines in this SAME box
      if (currentBlock && currentBlock.type === 'question') {
        currentBlock.lines.push(line);
        continue;
      }

      // Theory Mode: Check if this line is a Theory Heading
      if (isTheoryHeadingLine(line, nextLine)) {
        flushCurrent();
        pendingTheoryHeading = line.replace(/[:\-–]+$/, '').trim();
        continue;
      }

      // Sub-part or bullet point inside an active Theory block stays in the SAME theory box
      if (currentBlock && currentBlock.type === 'theory' && (isSubPartLine(line) || isBulletOrPointLine(line))) {
        currentBlock.lines.push(line);
        continue;
      }

      if (!currentBlock) {
        currentBlock = {
          type: 'theory',
          title: pendingTheoryHeading || '',
          lines: [line]
        };
        pendingTheoryHeading = '';
      } else {
        currentBlock.lines.push(line);
      }
    }

    flushCurrent();

    if (pendingTheoryHeading) {
      blocks.push({
        type: 'theory',
        title: pendingTheoryHeading,
        content: pendingTheoryHeading
      });
    }

    let theoryCount = 0;
    let questionCount = 0;
    return blocks.map((b, idx) => {
      if (b.type === 'question') {
        questionCount += 1;
        return {
          index: idx + 1,
          type: 'question',
          itemNumber: questionCount,
          badge: `Question ${questionCount}`,
          title: b.title || `Question ${questionCount}`,
          content: b.content
        };
      }
      theoryCount += 1;
      return {
        index: idx + 1,
        type: 'theory',
        itemNumber: theoryCount,
        badge: `Theory ${theoryCount}`,
        title: b.title || `Theory ${theoryCount}`,
        content: b.content
      };
    });
  }

  function buildFallbackSteps(topic, sourceMode, rawText) {
    const cleanTopic = (topic || 'Chapter Topic').trim();
    const snippet = (rawText || '').trim().slice(0, 220) || `Core principles of ${cleanTopic}`;

    return [
      {
        step: 1,
        title: `Concept Foundation: ${cleanTopic}`,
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
      const stepMatch = line.match(/^(?:\*\*)?(?:Step|STEP)\s*(\d+)\s*[:\-–]\s*(.+?)(?:\*\*)?$/i);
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

      const ruleMatch = line.match(/^(?:\*\*)?(?:Rule|Formula|Method|Concept)\s*[:\-–]\s*(.+)$/i);
      if (ruleMatch && current) {
        current.rule = ruleMatch[1].replace(/\*\*/g, '').trim();
        continue;
      }

      const analogyMatch = line.match(/^(?:\*\*)?(?:Analogy|Example|Tip)\s*[:\-–]\s*(.+)$/i);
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

  function buildPromptByAnswerType(answerType, topic, subject, sourceMode, stepIndex, stepName, rawText, customQuestion = '') {
    const langRule = 'IMPORTANT LANGUAGE RULE: Detect the exact language and script of the provided Content (e.g., Hindi, Bengali, English, Tamil, Telugu, Marathi, Gujarati, Urdu, etc.) and write your ENTIRE explanation in THAT SAME LANGUAGE AND SCRIPT. Keep step headers starting with "Step 1:", "Step 2:", etc.';
    const base = `Topic: ${topic} (${subject}). Source Type: ${sourceMode}. ${langRule}`;
    if (answerType === 'custom' && customQuestion) {
      return `${base}\nAnswer the user's specific question in clear numbered "Step 1: ...", "Step 2: ..." format based strictly on the provided content and in the same language as the content/question.\n\nUser Question: ${customQuestion}\n\nContent:\n${rawText}`;
    }
    if (answerType === 'notes') {
      return `${base}\nCreate concise, high-yield Short Notes in numbered "Step 1: ...", "Step 2: ..." format with key definitions, formulas, and bullet takeaways in the same language as the content.\n\nContent:\n${rawText}`;
    }
    if (answerType === 'mcq') {
      return `${base}\nCreate 5 exam-oriented MCQs with 4 options (A-D), correct answer, and 1-line explanation in numbered "Step 1: ...", "Step 2: ..." format in the same language as the content.\n\nContent:\n${rawText}`;
    }
    if (answerType === 'exam_qa') {
      return `${base}\nCreate important Exam Questions & Model Answers (short + long) in numbered "Step 1: ...", "Step 2: ..." format based strictly on the content and in the same language as the content.\n\nContent:\n${rawText}`;
    }
    if (answerType === 'simple') {
      return `${base}\nExplain in very simple step-by-step language matching the content's language with clear rules, daily-life analogy, and zero skipped steps.\n\nContent:\n${rawText}`;
    }
    return `${base}\nFocus Step ${stepIndex + 1}: ${stepName}. Generate clear numbered steps ("Step 1: ...", "Step 2: ...", etc.) with Rule/Formula/Method and zero-skip explanation based strictly on the provided content and in the same language as the content.\n\nContent:\n${rawText}`;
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

    if (!rawText) {
      return {
        ok: false,
        source: 'none',
        answerType,
        error: 'Pehle file upload karein ya chapter/question text likhein.',
        steps: buildFallbackSteps(topic, sourceMode, rawText),
        rawAnswer: ''
      };
    }

    const prompt = buildPromptByAnswerType(answerType, topic, subject, sourceMode, stepIndex, stepName, rawText, customQuestion);

    const context = [
      board ? `Board: ${board}` : '',
      className ? `Class: ${className}` : '',
      `Subject: ${subject}`,
      `Chapter: ${topic}`,
      `Source Type: ${sourceMode}`,
      `Answer Type: ${answerType}`
    ].filter(Boolean).join('\n');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'teaching',
          prompt,
          context,
          meta: {
            topic,
            subject,
            sourceMode,
            answerType,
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
        error: err && err.message ? err.message : 'AI connection failed',
        rawAnswer: '',
        steps: buildFallbackSteps(topic, sourceMode, rawText)
      };
    }
  }

  function generateMicroSteps(topic, sourceMode, rawText) {
    return buildFallbackSteps(topic, sourceMode, rawText);
  }

  window.ChapterEngine = {
    ANSWER_TYPES,
    normalizeOcrRawText,
    parseSavedSourceBlocks,
    generateMicroSteps,
    generateAISteps,
    parseStructuredStepsFromAI
  };
})();
