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
    generateMicroSteps,
    generateAISteps,
    parseStructuredStepsFromAI
  };
})();
