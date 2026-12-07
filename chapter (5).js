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

  function normalizeOcrRawText(rawText) {
    return String(rawText || '')
      .replace(/\r\n?/g, '\n')
      .replace(/\u00A0/g, ' ')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .trim();
  }

  function markUncertainOcrWords(tesseractData, fallbackText = '', confidenceThreshold = 62) {
    if (!tesseractData || !Array.isArray(tesseractData.words) || tesseractData.words.length === 0) {
      return {
        text: normalizeOcrRawText(fallbackText),
        unclearCount: (String(fallbackText || '').match(/\[UNCLEAR\]/g) || []).length
      };
    }

    const linesMap = new Map();
    let unclearCount = 0;

    tesseractData.words.forEach((w, idx) => {
      const rawWord = String(w.text || '').trim();
      if (!rawWord) return;
      const lineKey = w.line && typeof w.line.id !== 'undefined'
        ? `L_${w.line.id}`
        : (w.bbox ? `Y_${Math.round(w.bbox.y0 / 18)}` : `I_${Math.floor(idx / 10)}`);

      if (!linesMap.has(lineKey)) linesMap.set(lineKey, []);
      const conf = typeof w.confidence === 'number' ? w.confidence : 100;

      if (conf < confidenceThreshold) {
        unclearCount += 1;
        linesMap.get(lineKey).push(`${rawWord}[UNCLEAR]`);
      } else {
        linesMap.get(lineKey).push(rawWord);
      }
    });

    const reconstructed = Array.from(linesMap.values())
      .map(words => words.join(' '))
      .join('\n')
      .trim();

    return {
      text: reconstructed || normalizeOcrRawText(fallbackText),
      unclearCount
    };
  }

  function computeOcrDiffTokens(originalText, verifiedText) {
    const origTokens = String(originalText || '').split(/(\s+)/).filter(t => t.length > 0);
    const verTokens = String(verifiedText || '').split(/(\s+)/).filter(t => t.length > 0);

    const origWords = origTokens.filter(t => !/^\s+$/.test(t));
    const verWords = verTokens.filter(t => !/^\s+$/.test(t));

    const m = origWords.length;
    const n = verWords.length;
    const maxCells = 45000;
    const tokensOut = [];
    let stats = { unclear: 0, missing: 0, added: 0, unchanged: 0 };

    if (m * n > maxCells) {
      const origSet = new Set(origWords);
      verTokens.forEach(tok => {
        if (/^\s+$/.test(tok)) {
          tokensOut.push({ type: 'space', text: tok });
        } else if (tok.includes('[UNCLEAR]')) {
          stats.unclear++;
          tokensOut.push({ type: 'unclear', text: tok });
        } else if (!origSet.has(tok)) {
          stats.added++;
          tokensOut.push({ type: 'added', text: tok });
        } else {
          stats.unchanged++;
          tokensOut.push({ type: 'same', text: tok });
        }
      });
      return { tokens: tokensOut, stats };
    }

    const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (origWords[i] === verWords[j]) {
          dp[i][j] = 1 + dp[i + 1][j + 1];
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (origWords[i] === verWords[j]) {
        const w = verWords[j];
        if (w.includes('[UNCLEAR]')) {
          stats.unclear++;
          tokensOut.push({ type: 'unclear', text: w });
        } else {
          stats.unchanged++;
          tokensOut.push({ type: 'same', text: w });
        }
        tokensOut.push({ type: 'space', text: ' ' });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        stats.missing++;
        tokensOut.push({ type: 'missing', text: origWords[i] });
        tokensOut.push({ type: 'space', text: ' ' });
        i++;
      } else {
        const w = verWords[j];
        if (w.includes('[UNCLEAR]')) {
          stats.unclear++;
          tokensOut.push({ type: 'unclear', text: w });
        } else {
          stats.added++;
          tokensOut.push({ type: 'added', text: w });
        }
        tokensOut.push({ type: 'space', text: ' ' });
        j++;
      }
    }

    while (i < m) {
      stats.missing++;
      tokensOut.push({ type: 'missing', text: origWords[i++] });
      tokensOut.push({ type: 'space', text: ' ' });
    }
    while (j < n) {
      const w = verWords[j++];
      if (w.includes('[UNCLEAR]')) {
        stats.unclear++;
        tokensOut.push({ type: 'unclear', text: w });
      } else {
        stats.added++;
        tokensOut.push({ type: 'added', text: w });
      }
      tokensOut.push({ type: 'space', text: ' ' });
    }

    return { tokens: tokensOut, stats };
  }

  function isExerciseSectionHeader(line) {
    const clean = String(line || '').replace(/[:\-–—\*#]+/g, ' ').trim();
    if (!clean || clean.length > 90) return false;
    return /^(?:exercise|exercises|practice\s+questions?|review\s+questions?|short\s+answer\s+questions?|long\s+answer\s+questions?|very\s+short\s+answer|multiple\s+choice\s+questions?|mcqs?|numericals?|problems?|assignment|worksheet|test\s+yourself|question\s+bank|अभ्यास|प्रश्नावली|प्रश्न\s+उत्तर|অভ্যাস|অনুশীলনী|প্রশ্নাবলী|প্রশ্নোত্তর)\b/i.test(clean);
  }

  function isSubPartLine(line) {
    const l = String(line || '').trim();
    if (!l) return false;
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

    const explicitQ = l.match(/^(?:Question|Ques|Q|Pr|प्र|प्रश्न|প্রশ্ন)\s*[\.\:\-\#]?\s*(\d{1,3}|[\u0966-\u096F]{1,3}|[\u09E6-\u09EF]{1,3})\s*[\.\)\:\-\]]?\s*(.*)$/i);
    if (explicitQ) {
      return {
        numberLabel: explicitQ[1],
        inlineRest: explicitQ[2] || ''
      };
    }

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

  function parseSavedSourceBlocks(rawText) {
    const normalized = normalizeOcrRawText(rawText);
    if (!normalized) return [];

    const lines = normalized.split('\n').map(l => l.trim());
    const blocks = [];
    let inExerciseZone = false;
    let currentBlock = null;
    let pendingTheoryHeading = '';

    function flushCurrent() {
      if (!currentBlock) return;
      const body = currentBlock.lines.join('\n').trim();
      if (body || currentBlock.title) {
        blocks.push({
          type: currentBlock.type,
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

      if (currentBlock && currentBlock.type === 'question') {
        currentBlock.lines.push(line);
        continue;
      }

      if (isTheoryHeadingLine(line, nextLine)) {
        flushCurrent();
        pendingTheoryHeading = line.replace(/[:\-–]+$/, '').trim();
        continue;
      }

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
      const hasUnclear = b.content.includes('[UNCLEAR]');
      if (b.type === 'question') {
        questionCount += 1;
        return {
          index: idx + 1,
          blockId: `q_${questionCount}`,
          type: 'question',
          itemNumber: questionCount,
          badge: `Question ${questionCount}`,
          title: b.title || `Question ${questionCount}`,
          content: b.content,
          hasUnclear
        };
      }
      theoryCount += 1;
      return {
        index: idx + 1,
        blockId: `t_${theoryCount}`,
        type: 'theory',
        itemNumber: theoryCount,
        badge: `Theory ${theoryCount}`,
        title: b.title || `Theory ${theoryCount}`,
        content: b.content,
        hasUnclear
      };
    });
  }

  function extractQuestionsFromText(rawText) {
    const blocks = parseSavedSourceBlocks(rawText);
    const qs = blocks
      .filter(b => b.type === 'question')
      .map((b, idx) => ({
        index: idx + 1,
        questionText: b.content.trim()
      }))
      .filter(q => q.questionText.length > 0);

    if (qs.length > 0) return qs;

    const clean = String(rawText || '').trim();
    if (!clean) return [];

    const qLines = clean
      .split(/\n+/)
      .map(l => l.trim())
      .filter(l => l.length > 4 && (/\?/.test(l) || /^(?:q(?:uestion|ues)?\.?\s*\d+|\d+[\.)]\s+)/i.test(l)));

    if (qLines.length > 0) {
      return qLines.map((qText, idx) => ({
        index: idx + 1,
        questionText: qText
      }));
    }

    return [];
  }

  function inferIdentityForTopic(topic, subject, questionOrText) {
    const combined = `${topic || ''} ${subject || ''} ${questionOrText || ''}`.toLowerCase();
    if (/quadratic|equation|root|discriminant|algebra|polynomial/.test(combined)) {
      return 'Identity / Formula: Quadratic Formula x = (-b ± √(b² - 4ac)) / (2a), Sum of roots = -b/a, Product of roots = c/a, Discriminant Δ = b² - 4ac.';
    }
    if (/trigonometr|sin|cos|tan|angle|triangle/.test(combined)) {
      return 'Identity / Rule: sin²θ + cos²θ = 1, 1 + tan²θ = sec²θ, 1 + cot²θ = cosec²θ & SOH-CAH-TOA ratios.';
    }
    if (/newton|force|motion|velocity|acceleration|gravity|momentum/.test(combined)) {
      return 'Law & Formula: Newton’s Laws of Motion, v = u + at, s = ut + ½at², v² - u² = 2as, F = ma.';
    }
    if (/journal|ledger|debit|credit|balance sheet|account|profit|loss|depreciation/.test(combined)) {
      return 'Accounting Rule & Format: Golden Rules (Personal: Debit receiver, Credit giver; Real: Debit what comes in, Credit what goes out; Nominal: Debit expenses/losses, Credit incomes/gains) & Accounting Equation Assets = Capital + Liabilities.';
    }
    if (/demand|supply|elasticity|gdp|inflation|market|economics/.test(combined)) {
      return 'Economic Law & Concept: Law of Demand / Supply, Elasticity (%ΔQ / %ΔP), Opportunity Cost & Marginal Analysis.';
    }
    if (/history|constitution|article|civics|geography|climate|monsoon|culture/.test(combined)) {
      return 'Core Concept, Timeline & Rule: Key Historical/Constitutional/Geographical Principle, Cause-Effect Chain & Primary Evidence/Provision.';
    }
    return `Subject & Chapter Identity (${subject || 'General'} — ${topic || 'Concept'}): Core Rule, Definition, Formula/Format & Key Principle governing this topic.`;
  }

  function buildFormat1StepsForQuestion(qText, topic, subject, sourceMode, aiText = '') {
    const cleanTopic = (topic || 'Chapter Topic').trim();
    const cleanSubject = (subject || 'General').trim();
    const identity = inferIdentityForTopic(cleanTopic, cleanSubject, qText);

    const f1Steps = [
      {
        step: 1,
        title: 'Question Breakdown & Target Identification',
        rule: 'Explicit Rule: Identify Given Data, Hidden Conditions & Required Output Before Solving.',
        analogy: 'Plain-Language / Analogy Comment: Jaise safar shuru karne se pehle manzil aur rasta dekhte hain, waise hi sawal ke har shabd ko tod kar dekho kya diya hai aur kya nikalna hai.',
        explanation: `Sawal ko dhyan se padhein: "${qText}". Har given value, condition ya demand ko alag likhein taaki koi detail miss na ho.`
      },
      {
        step: 2,
        title: 'Identity / Rule / Formula Declaration',
        rule: `Explicit Rule / Concept Declaration: ${identity}`,
        analogy: 'Plain-Language / Analogy Comment: Yeh is sawal ka "master key" rule ya formula hai—bina isko samjhe seedha calculation shuru karna andhere mein chalne jaisa hai.',
        explanation: `${cleanSubject} (${cleanTopic}) ke is sawal par lagoo hone wali identity/rule ko check karein ki yahan sabhi conditions satisfy ho rahi hain ya nahi.`
      },
      {
        step: 3,
        title: 'Zero-Skip Micro-Stepped Execution',
        rule: 'Explicit Method: No-Shortcut, Zero-Skip Step-by-Step Substitution & Transformation.',
        analogy: 'Plain-Language / Analogy Comment: Koi bhi step skip mat karo—har chhota kadam seedhi ke agle dande jaisa hai; ek danda chhoota toh slip ho sakta hai.',
        explanation: aiText
          ? aiText
          : `Given values aur rules ko micro-steps mein substitute karein, sign (+/−) aur unit/format ka dhyan rakhein, aur har line ka result likhein.`
      },
      {
        step: 4,
        title: 'Final Verification & Takeaway Check',
        rule: 'Explicit Rule: Sanity-Check Result Against Original Question & Constraints.',
        analogy: 'Plain-Language / Analogy Comment: Lock lagane ke baad handle khinch kar check karte hain ki darwaza sach mein band hua ya nahi—waise hi final answer ko sawal se match karo.',
        explanation: `Nikaale gaye answer ko wapas question ki condition mein rakh kar check karein ki sab kuch logical aur complete hai.`
      }
    ];

    return {
      question: qText,
      identity,
      headline: 'Easy Concept-Based Learning',
      steps: f1Steps
    };
  }

  function buildFormat2ForQuestion(qText, topic, subject, aiText = '') {
    const cleanTopic = (topic || 'Chapter Topic').trim();
    const cleanSubject = (subject || 'General').trim();
    const identity = inferIdentityForTopic(cleanTopic, cleanSubject, qText);

    const examSteps = [
      {
        step: 1,
        title: 'Given & Required (Exam Presentation)',
        rule: `$$\\text{Topic: } \\text{${cleanTopic.replace(/\$/g, '')}} \\quad | \\quad \\text{Subject: } \\text{${cleanSubject.replace(/\$/g, '')}}$$`,
        analogy: 'Exam Tip: Clearly state what is given in the question and what is to be found/proved.',
        explanation: `**Question:** ${qText}

**Given / Basis:** State all given parameters, definitions, or conditions neatly in exam style.`
      },
      {
        step: 2,
        title: 'Formula / Law / Identity Applied',
        rule: `$$\\text{Core Rule / Identity: } ${identity.replace(/\$/g, '')}$$`,
        analogy: 'Exam Tip: Writing the exact formula, law, or rule earns step-marking in board/university exams.',
        explanation: `State the exact formula, theorem, rule, or conceptual framework applicable to **${cleanTopic}**.`
      },
      {
        step: 3,
        title: 'Step-by-Step Exam Derivation / Solution',
        rule: '$$\\text{Step-by-Step Substitution & Logical Progression}$$`,
        analogy: 'Exam Tip: Keep each step distinct and aligned so the examiner can follow every transition effortlessly.',
        explanation: aiText
          ? `\`\`\`markdown
${aiText}
\`\`\``
          : `\`\`\`markdown
1. Substitute given values/points into the declared rule/formula.
2. Simplify step-by-step with proper notation and units.
3. Conclude clearly with a boxed/highlighted final answer.
\`\`\``
      }
    ];

    return {
      headline: 'Exam-Ready Answer Format',
      steps: examSteps
    };
  }

  function buildParagraphConceptSteps(topic, subject, sourceMode, rawText, aiText = '') {
    const cleanTopic = (topic || 'Chapter Topic').trim();
    const cleanSubject = (subject || 'General').trim();
    const snippet = String(rawText || '').trim().slice(0, 260) || `${cleanTopic} (${cleanSubject})`;
    const identity = inferIdentityForTopic(cleanTopic, cleanSubject, snippet);

    const paragraphs = String(rawText || '')
      .split(/\n\s*\n|(?<=[.!?।॥])\s+/)
      .map(p => p.trim())
      .filter(p => p.length > 8);

    const baseUnits = paragraphs.length > 0 ? paragraphs.slice(0, 4) : [snippet];

    return baseUnits.map((unitText, idx) => {
      const stepNum = idx + 1;
      return {
        step: stepNum,
        title: `${cleanTopic} — Micro-Step ${stepNum} (${cleanSubject})`,
        rule: `Explicit Rule / Concept Declaration: ${identity}`,
        analogy: `Plain-Language / Analogy Comment: Is point ko aise samjho jaise kisi naye concept ki chhoti-chhoti eentein jodi ja rahi hon—har step ka apna clear role hai (${String(sourceMode || 'text').toUpperCase()}).`,
        explanation: aiText && stepNum === 1
          ? `${unitText}

${aiText}`
          : `${unitText}

**Guided Breakdown:** Is hisse ka main idea yeh hai ki hum is concept ko bina shortcut ke, clear rule aur real-life samajh ke saath pakad saken.`
      };
    });
  }

  function buildDualFormatMasterItems({ topic, subject, sourceMode, rawText, rawAnswer = '', parsedSteps = [] }) {
    const questions = extractQuestionsFromText(rawText);
    const aiCombined = parsedSteps.map(s => `${s.title}: ${s.explanation}`).join('\n\n') || rawAnswer || '';

    if (questions.length > 0) {
      return {
        mode: 'questions_dual_format',
        items: questions.map((q, idx) => {
          const sliceStart = Math.floor((idx * parsedSteps.length) / questions.length);
          const sliceEnd = Math.max(sliceStart + 1, Math.floor(((idx + 1) * parsedSteps.length) / questions.length));
          const qSteps = parsedSteps.slice(sliceStart, sliceEnd);
          const qAiHint = qSteps.map(s => `${s.title}: ${s.explanation}`).join('\n');

          const format1 = buildFormat1StepsForQuestion(q.questionText, topic, subject, sourceMode, qAiHint);
          const format2 = buildFormat2ForQuestion(q.questionText, topic, subject, qAiHint);

          return {
            id: `q_master_${idx + 1}`,
            questionNumber: q.index,
            questionText: q.questionText,
            format1,
            format2
          };
        })
      };
    }

    return {
      mode: 'paragraph_concept',
      items: [],
      paragraphSteps: buildParagraphConceptSteps(topic, subject, sourceMode, rawText, aiCombined)
    };
  }

  function buildFallbackSteps(topic, sourceMode, rawText) {
    const cleanTopic = (topic || 'Chapter Topic').trim();
    const snippet = (rawText || '').trim().slice(0, 220) || `Core principles of ${cleanTopic}`;
    const questions = extractQuestionsFromText(rawText);

    if (questions.length > 0) {
      const steps = [];
      questions.forEach((q, idx) => {
        const f1 = buildFormat1StepsForQuestion(q.questionText, cleanTopic, 'General', sourceMode, '');
        f1.steps.forEach((st, sIdx) => {
          steps.push({
            step: idx * 10 + sIdx + 1,
            title: `Q${q.index} — Format 1 (Easy Concept-Based Learning): ${st.title}`,
            rule: st.rule,
            analogy: st.analogy,
            explanation: `Question: ${q.questionText}
Identity: ${f1.identity}
${st.explanation}`
          });
        });
      });
      return steps;
    }

    return buildParagraphConceptSteps(cleanTopic, 'General', sourceMode, snippet, '');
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
          rule: `Explicit Rule / Concept — ${cleanTopic}`,
          analogy: 'Plain-Language / Analogy Inline Comment: Step-by-step guided reasoning.',
          explanation: ''
        };
        continue;
      }

      const ruleMatch = line.match(/^(?:\*\*)?(?:Rule|Formula|Method|Concept|Identity)\s*[:\-–]\s*(.+)$/i);
      if (ruleMatch && current) {
        current.rule = ruleMatch[1].replace(/\*\*/g, '').trim();
        continue;
      }

      const analogyMatch = line.match(/^(?:\*\*)?(?:Analogy|Example|Tip|Comment)\s*[:\-–]\s*(.+)$/i);
      if (analogyMatch && current) {
        current.analogy = analogyMatch[1].replace(/\*\*/g, '').trim();
        continue;
      }

      if (!current) {
        current = {
          step: Number(stepNumber) || 1,
          title: `${DEFAULT_STEP_NAMES[(Number(stepNumber) || 1) - 1] || cleanTopic}`,
          rule: `Explicit Rule / Concept — ${cleanTopic}`,
          analogy: 'Plain-Language / Analogy Inline Comment: Generated from verified chapter content.',
          explanation: ''
        };
      }
      current.explanation = current.explanation
        ? `${current.explanation}\n${line}`
        : line;
    }

    if (current) parsed.push(current);

    if (!parsed.length && String(answerText || '').trim()) {
      return buildParagraphConceptSteps(cleanTopic, 'General', sourceMode, rawText, String(answerText).trim());
    }

    return parsed.length ? parsed : buildFallbackSteps(topic, sourceMode, rawText);
  }

  function buildPromptByAnswerType(answerType, topic, subject, sourceMode, stepIndex, stepName, verifiedText, customQuestion = '') {
    const langRule = 'IMPORTANT LANGUAGE RULE: Detect the exact language and script of the provided Verified Content (e.g., Hindi, Hinglish, Bengali, English, Tamil, Telugu, Marathi, Gujarati, Urdu, etc.) and write your ENTIRE explanation in THAT SAME LANGUAGE AND SCRIPT. Do NOT alter or translate the original question text. Keep step headers starting with "Step 1:", "Step 2:", etc.';
    const dualFormatInstruction = `DUAL FORMAT & SUBJECT RULE (Arts, Commerce, Science, Paragraphs & Questions):
- If the content contains questions: For EACH question, provide Format 1 (Headline: Easy Concept-Based Learning — Full Question + Subject/Chapter Identity like formula/rule/concept + No-Shortcut, Zero-Skip Micro-Stepped Scaffolded Reasoning with Plain-Language/Analogy Inline Comment + Explicit Rule/Formula/Concept Declaration) AND Format 2 (Headline: Exam-Ready Answer Format — LaTeX-Based, Markdown-Formatted, Step-by-Step Exam-Style Solution).
- If the content is a paragraph, passage, or general topic (without questions): Explain in No-Shortcut, Zero-Skip Micro-Stepped Scaffolded Reasoning with Plain-Language/Analogy Inline Comment + Explicit Formula/Rule/Format/Method/Concept Declaration across Arts, Commerce, and Science.`;
    const base = `Topic: ${topic} (${subject}). Source Type: ${sourceMode}. ${langRule}
${dualFormatInstruction}`;

    if (answerType === 'custom' && customQuestion) {
      return `${base}
Answer the user's specific question in clear numbered "Step 1: ...", "Step 2: ..." format based strictly on the verified content and in the same language as the content/question.

User Question: ${customQuestion}

Verified Content:
${verifiedText}`;
    }
    if (answerType === 'notes') {
      return `${base}
Create concise, high-yield Short Notes in numbered "Step 1: ...", "Step 2: ..." format with key definitions, formulas, and bullet takeaways in the same language as the verified content.

Verified Content:
${verifiedText}`;
    }
    if (answerType === 'mcq') {
      return `${base}
Create 5 exam-oriented MCQs with 4 options (A-D), correct answer, and 1-line explanation in numbered "Step 1: ...", "Step 2: ..." format in the same language as the verified content.

Verified Content:
${verifiedText}`;
    }
    if (answerType === 'exam_qa') {
      return `${base}
Create important Exam Questions & Model Answers (short + long) in numbered "Step 1: ...", "Step 2: ..." format based strictly on the verified content and in the same language as the verified content.

Verified Content:
${verifiedText}`;
    }
    if (answerType === 'simple') {
      return `${base}
Explain in very simple step-by-step language matching the verified content's language with clear rules, daily-life analogy, and zero skipped steps.

Verified Content:
${verifiedText}`;
    }
    return `${base}
Focus Step ${stepIndex + 1}: ${stepName}. Generate clear numbered steps ("Step 1: ...", "Step 2: ...", etc.) with Rule/Formula/Method and zero-skip explanation based strictly on the verified content and in the same language as the verified content.

Verified Content:
${verifiedText}`;
  }

  async function generateAISteps(options = {}) {
    const topic = (options.topic || options.chapter || 'Chapter Topic').trim();
    const subject = (options.subject || 'General').trim();
    const board = (options.board || '').trim();
    const className = (options.className || '').trim();
    const sourceMode = (options.sourceMode || options.sourceType || 'text').trim();
    const rawText = String(options.verifiedText || options.rawText || options.content || '').trim();
    const stepIndex = Math.max(0, Math.min(14, Number(options.stepIndex ?? 0) || 0));
    const stepName = options.stepName || DEFAULT_STEP_NAMES[stepIndex] || 'Concept Explanation';
    const answerType = options.answerType || (options.simplify ? 'simple' : 'step_by_step');
    const customQuestion = String(options.customQuestion || '').trim();

    if (!rawText) {
      return {
        ok: false,
        source: 'none',
        answerType,
        error: 'Pehle file upload karein ya verified chapter/question text likhein.',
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
    markUncertainOcrWords,
    computeOcrDiffTokens,
    parseSavedSourceBlocks,
    buildDualFormatMasterItems,
    generateMicroSteps,
    generateAISteps,
    parseStructuredStepsFromAI
  };
})();
