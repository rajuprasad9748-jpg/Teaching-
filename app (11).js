(function () {
  const {
    PERMISSION_CATALOG,
    loadState,
    saveState,
    syncFromServerIfAvailable,
    uid,
    formatDateNow,
    makeCacheKey
  } = window.AppStore;

  const {
    ANSWER_TYPES = [],
    normalizeOcrRawText,
    parseSavedSourceBlocks,
    buildDualFormatMasterItems,
    generateMicroSteps,
    generateAISteps
  } = window.ChapterEngine;

  let state = loadState();
  let session = {
    userId: null,
    role: null
  };

  let authScreen = 'login';
  let pendingSignupRole = null;
  let pendingAdminDraft = null;
  let flashMessage = null;
  let flashType = 'info';
  let drawerOpen = false;
  let roleNavStack = [];
  let draftSteps = [];
  let draftSourceType = 'text';
  let draftRawText = '';
  let draftFolderName = '';
  let draftFileName = '';
  let draftOcrStatus = '';
  let draftAnswerType = 'step_by_step';
  let draftCustomQuestion = '';
  let draftOriginalOcrText = '';
  let draftVerifiedText = '';
  let draftVerificationStatus = 'unverified';
  let draftAppMode = 'exact_ocr';
  let savedItemActiveType = 'step_by_step';
  let savedCustomQuestion = '';
  let isGeneratingAI = false;
  let managerSearchQuery = '';

  let plusMenuOpen = false;
  let attachedImages = [];
  let attachedDocFile = null;
  let cropQueue = [];
  let activeCropFile = null;
  let activeCropUrl = '';
  let cropRect = { x: 10, y: 10, w: 80, h: 80 };
  let previewPhotoItem = null;

  function setFlash(msg, type = 'info') {
    flashMessage = msg;
    flashType = type;
  }

  function clearFlash() {
    flashMessage = null;
  }

  function getCurrentUser() {
    if (!session.userId) return null;
    return state.users.find(u => u.id === session.userId) || null;
  }

  function persist(nextState) {
    state = saveState(nextState);
  }

  function clearDraftAttachments() {
    attachedImages.forEach(img => {
      if (img.url) URL.revokeObjectURL(img.url);
    });
    attachedImages = [];
    attachedDocFile = null;
    cropQueue = [];
    if (activeCropUrl) URL.revokeObjectURL(activeCropUrl);
    activeCropFile = null;
    activeCropUrl = '';
    plusMenuOpen = false;
    previewPhotoItem = null;
  }

  function startNextCropIfAny() {
    if (activeCropFile || cropQueue.length === 0) return;
    const nextFile = cropQueue.shift();
    activeCropFile = nextFile;
    if (activeCropUrl) URL.revokeObjectURL(activeCropUrl);
    activeCropUrl = URL.createObjectURL(nextFile);
    cropRect = { x: 10, y: 10, w: 80, h: 80 };
    render();
  }

  function enqueueImagesForCrop(files) {
    const imgFiles = Array.from(files || []).filter(f => f && (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)));
    if (!imgFiles.length) return;
    cropQueue.push(...imgFiles);
    startNextCropIfAny();
  }

  function openRoleDashboard(user) {
    session = { userId: user.id, role: user.role };
    drawerOpen = false;
    draftSteps = [];
    managerSearchQuery = '';
    clearDraftAttachments();

    if (user.role === 'admin') {
      roleNavStack = [{ id: 'admin_home', label: 'Admin Dashboard' }];
    } else if (user.role === 'manager') {
      roleNavStack = [{ id: 'manager_home', label: 'Manager Dashboard' }];
    } else if (user.role === 'staff') {
      roleNavStack = [{ id: 'staff_home', label: 'Staff Dashboard' }];
    } else if (user.role === 'student') {
      if (!user.profileCompleted) {
        roleNavStack = [{ id: 'student_form', label: 'Student Registration' }];
      } else {
        roleNavStack = [{ id: 'student_subjects', label: 'My Subjects' }];
      }
    } else if (user.role === 'teacher') {
      if (!user.profileCompleted) {
        roleNavStack = [{ id: 'teacher_form', label: 'Teacher Registration' }];
      } else {
        roleNavStack = [{ id: 'teacher_boards', label: 'Boards & Universities' }];
      }
    }
    render();
  }

  function pushView(id, label, params = {}) {
    roleNavStack.push({ id, label, params });
    render();
  }

  function jumpToCrumb(index) {
    if (index < 0 || index >= roleNavStack.length) return;
    roleNavStack = roleNavStack.slice(0, index + 1);
    render();
  }

  function popView() {
    if (roleNavStack.length > 1) {
      roleNavStack.pop();
      render();
    }
  }

  function logout() {
    session = { userId: null, role: null };
    authScreen = 'login';
    pendingSignupRole = null;
    pendingAdminDraft = null;
    roleNavStack = [];
    drawerOpen = false;
    clearDraftAttachments();
    setFlash('Signed out cleanly.', 'info');
    render();
  }

  function loadScriptOnce(urls, checkFn) {
    if (checkFn()) return Promise.resolve();
    const list = Array.isArray(urls) ? urls : [urls];
    return new Promise((resolve, reject) => {
      let idx = 0;
      function tryNext() {
        if (checkFn()) { resolve(); return; }
        if (idx >= list.length) {
          reject(new Error('OCR/PDF library load nahi ho pa rahi. Internet check karein.'));
          return;
        }
        const url = list[idx++];
        const existing = document.querySelector(`script[data-dynamic-src="${url}"]`);
        if (existing) {
          existing.addEventListener('load', () => checkFn() ? resolve() : tryNext(), { once: true });
          existing.addEventListener('error', tryNext, { once: true });
          return;
        }
        const s = document.createElement('script');
        s.src = url;
        s.async = true;
        s.dataset.dynamicSrc = url;
        s.onload = () => setTimeout(() => checkFn() ? resolve() : tryNext(), 60);
        s.onerror = () => tryNext();
        document.head.appendChild(s);
      }
      tryNext();
    });
  }

  async function ensurePdfJs() {
    await loadScriptOnce([
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
      'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js'
    ], () => Boolean(window.pdfjsLib && window.pdfjsLib.getDocument));
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  async function ensureTesseract() {
    await loadScriptOnce([
      'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
      'https://unpkg.com/tesseract.js@5/dist/tesseract.min.js'
    ], () => Boolean(window.Tesseract && window.Tesseract.recognize));
  }

  function updateOcrStatusUI(msg) {
    draftOcrStatus = msg;
    const el = document.getElementById('chOcrStatus');
    if (el) el.textContent = msg;
  }

  function detectLanguageFromText(text) {
    const s = String(text || '');
    if (/[\u0900-\u097F]/.test(s)) return 'Hindi / Devanagari';
    if (/[\u0980-\u09FF]/.test(s)) return 'Bengali / Assamese';
    if (/[\u0A00-\u0A7F]/.test(s)) return 'Punjabi (Gurmukhi)';
    if (/[\u0A80-\u0AFF]/.test(s)) return 'Gujarati';
    if (/[\u0B00-\u0B7F]/.test(s)) return 'Odia';
    if (/[\u0B80-\u0BFF]/.test(s)) return 'Tamil';
    if (/[\u0C00-\u0C7F]/.test(s)) return 'Telugu';
    if (/[\u0C80-\u0CFF]/.test(s)) return 'Kannada';
    if (/[\u0D00-\u0D7F]/.test(s)) return 'Malayalam';
    if (/[\u0600-\u06FF]/.test(s)) return 'Urdu / Arabic';
    return 'English / Latin';
  }

  function preprocessImageForOcr(imgSource) {
    try {
      let srcW = 0;
      let srcH = 0;
      if (typeof HTMLCanvasElement !== 'undefined' && imgSource instanceof HTMLCanvasElement) {
        srcW = imgSource.width;
        srcH = imgSource.height;
      } else if (typeof HTMLImageElement !== 'undefined' && imgSource instanceof HTMLImageElement) {
        srcW = imgSource.naturalWidth || imgSource.width;
        srcH = imgSource.naturalHeight || imgSource.height;
      }
      if (!srcW || !srcH || srcW > 4500 || srcH > 4500) return imgSource;

      const scale = (srcW < 1200 || srcH < 1200) ? 2 : 1.25;
      const outW = Math.round(srcW * scale);
      const outH = Math.round(srcH * scale);
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return imgSource;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.filter = 'grayscale(100%) contrast(145%)';
      ctx.drawImage(imgSource, 0, 0, outW, outH);
      return canvas;
    } catch (_) {
      return imgSource;
    }
  }

  async function extractTextFromImageFile(imgSource, labelPrefix) {
    await ensureTesseract();
    const preparedSource = preprocessImageForOcr(imgSource);
    const ocrLangs = 'eng+hin+ben+tam+tel+mar+guj+kan+mal+pan+urd';
    const res = await window.Tesseract.recognize(preparedSource, ocrLangs, {
      logger: m => {
        if (m && m.status === 'recognizing text' && typeof m.progress === 'number') {
          updateOcrStatusUI(`${labelPrefix}Multi-language OCR chal raha hai: ${Math.round(m.progress * 100)}%`);
        } else if (m && m.status) {
          updateOcrStatusUI(`${labelPrefix}OCR status: ${m.status}`);
        }
      }
    });
    if (res && res.data && Array.isArray(res.data.words) && res.data.words.length > 0) {
      const linesMap = new Map();
      res.data.words.forEach((w) => {
        const lineKey = w.line && w.line.bbox ? `${w.line.bbox.y0}` : '0';
        if (!linesMap.has(lineKey)) linesMap.set(lineKey, []);
        const rawWord = String(w.text || '').trim();
        if (!rawWord) return;
        const conf = typeof w.confidence === 'number' ? w.confidence : 100;
        linesMap.get(lineKey).push(conf < 38 ? '[UNCLEAR]' : rawWord);
      });
      const reconstructed = Array.from(linesMap.values())
        .map(arr => arr.join(' '))
        .filter(Boolean)
        .join('\n');
      if (reconstructed.trim()) return reconstructed;
    }
    return (res && res.data && res.data.text) || '';
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
  }

  async function tryVisionOcr(file, labelPrefix) {
    updateOcrStatusUI(`${labelPrefix}Multimodal Vision AI se exact text read ho raha hai...`);
    const imageBase64 = await fileToBase64(file);
    const resp = await fetch('/api/vision-ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64,
        mimeType: file.type || 'image/png'
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data || !data.ok || !data.text) {
      throw new Error((data && data.error) || 'Vision OCR unavailable');
    }
    return data.text;
  }

  async function extractSingleFileText(file, labelPrefix = '') {
    let text = '';
    const isText = file.type === 'text/plain' || file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(file.name);
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const isImg = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);

    if (isText) {
      draftSourceType = 'text';
      text = await file.text();
    } else if (isPdf) {
      draftSourceType = 'pdf';
      updateOcrStatusUI(`${labelPrefix}PDF reader load ho raha hai...`);
      await ensurePdfJs();
      const buf = await file.arrayBuffer();
      const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
      for (let p = 1; p <= pdf.numPages; p++) {
        updateOcrStatusUI(`${labelPrefix}PDF page ${p}/${pdf.numPages} read ho raha hai...`);
        const page = await pdf.getPage(p);
        const c = await page.getTextContent();
        const pageStr = c.items.map(x => x.str || '').join(' ').trim();
        if (pageStr) {
          text += pageStr + '\n';
        } else if (pdf.numPages <= 5) {
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          await page.render({ canvasContext: ctx, viewport }).promise;
          const ocrText = await extractTextFromImageFile(canvas, `${labelPrefix}Page ${p}/${pdf.numPages} `);
          if (ocrText.trim()) text += ocrText.trim() + '\n';
        }
      }
      if (!text.trim()) {
        throw new Error('PDF mein text nahi mila. Clear scanned image upload karein.');
      }
    } else if (isImg) {
      draftSourceType = 'image';
      try {
        text = await tryVisionOcr(file, labelPrefix);
      } catch (visionErr) {
        updateOcrStatusUI(`${labelPrefix}Vision AI unavailable (${visionErr.message}). Local Tesseract OCR fallback chal raha hai...`);
        text = await extractTextFromImageFile(file, labelPrefix);
      }
    } else {
      throw new Error(`Unsupported file format (${file.type || file.name}). PDF, TXT, ya Image use karein.`);
    }
    return text.trim();
  }

  async function runChapterFileOcr(singleFile = null) {
    const filesToProcess = [];
    if (singleFile) {
      filesToProcess.push(singleFile);
    } else {
      if (attachedDocFile) filesToProcess.push(attachedDocFile);
      attachedImages.forEach(img => filesToProcess.push(img.file));
    }

    if (filesToProcess.length === 0) {
      updateOcrStatusUI('Pehle + button se Photos, Camera, PDF, ya TXT select karein.');
      return;
    }

    draftFileName = filesToProcess.map(f => f.name).join(', ');
    updateOcrStatusUI(`Reading ${filesToProcess.length} file(s)...`);

    try {
      const parts = [];
      for (let i = 0; i < filesToProcess.length; i++) {
        const f = filesToProcess[i];
        const prefix = filesToProcess.length > 1 ? `[${i + 1}/${filesToProcess.length}] ` : '';
        const txt = await extractSingleFileText(f, prefix);
        if (txt) {
          parts.push(filesToProcess.length > 1 ? `--- ${f.name} ---\n${txt}` : txt);
        }
      }

      if (!parts.length) {
        throw new Error('Selected file(s) mein clear text nahi mila.');
      }

      const joinedRaw = parts.join('\n\n').trim();
      draftOriginalOcrText = joinedRaw;
      draftVerifiedText = joinedRaw;
      draftRawText = joinedRaw;
      draftVerificationStatus = 'unverified';
      const detectedLang = detectLanguageFromText(draftOriginalOcrText);
      const unclearCount = (draftOriginalOcrText.match(/\[UNCLEAR\]/g) || []).length;
      const rawEl = document.getElementById('chRawText');
      if (rawEl) {
        rawEl.value = draftVerifiedText;
        rawEl.classList.add('ocr-updated-flash');
        setTimeout(() => rawEl.classList.remove('ocr-updated-flash'), 1500);
      }
      const srcEl = document.getElementById('chSourceType');
      if (srcEl) srcEl.value = draftSourceType;
      updateOcrStatusUI(`Exact OCR complete [${detectedLang}] (${draftOriginalOcrText.length} chars, ${unclearCount} [UNCLEAR] marks). Please verify in the Verification Panel before Teaching Mode.`);
      render();
    } catch (err) {
      updateOcrStatusUI(`File / OCR error: ${err && err.message ? err.message : String(err)}`);
    }
  }

  function highlightUnclearHtml(text) {
    return escapeHtml(text || '').replace(/\[UNCLEAR\]/g, '<span class="ocr-unclear-badge">[UNCLEAR]</span>');
  }

  function formatRichText(str) {
    const escaped = escapeHtml(str || '');
    return escaped
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
  }

  function renderDualFormatTeachingHtml({ topic, subject, sourceMode, rawText, steps }) {
    if (!steps || steps.length === 0) return '';
    if (typeof buildDualFormatMasterItems !== 'function') {
      return steps.map(s => `
        <div class="step-box">
          <strong>Step ${s.step}: ${formatRichText(s.title)}</strong>
          <div class="muted">Rule: ${formatRichText(s.rule)} • Analogy: ${formatRichText(s.analogy)}</div>
          <div class="step-explanation">${formatRichText(s.explanation)}</div>
        </div>
      `).join('');
    }

    const dualData = buildDualFormatMasterItems({
      topic,
      subject,
      sourceMode,
      rawText,
      parsedSteps: steps
    });

    if (dualData.mode === 'questions_dual_format' && dualData.items.length > 0) {
      return dualData.items.map(qItem => `
        <div class="qa-master-box">
          <div class="qa-master-header">
            <span class="qa-master-title">Master Box — Question ${qItem.questionNumber}</span>
            <span class="pill pill-blue">Dual-Format Solution</span>
          </div>

          <!-- FORMAT 1 CARD -->
          <div class="format-card-box format-card-1">
            <div class="format-card-header">
              <span class="pill pill-blue">Format 1</span>
              <span class="format-headline">${escapeHtml(qItem.format1.headline)}</span>
            </div>

            <div class="qa-question-block">
              <div class="qa-section-label">Full Question</div>
              <div class="step-explanation" style="margin-top:0;">${formatRichText(qItem.format1.question)}</div>
            </div>

            <div class="qa-identity-block">
              <div class="qa-identity-label">Subject / Chapter Identity (Formula / Rule / Concept)</div>
              <div class="step-explanation" style="margin-top:0;">${formatRichText(qItem.format1.identity)}</div>
            </div>

            <div class="format-steps-grid">
              ${qItem.format1.steps.map(st => `
                <div class="format-step-card">
                  <strong>Step ${st.step}: ${formatRichText(st.title)}</strong>
                  <div class="format-meta-line">${formatRichText(st.rule)}</div>
                  <div class="format-meta-line">${formatRichText(st.analogy)}</div>
                  <div class="step-explanation">${formatRichText(st.explanation)}</div>
                </div>
              `).join('')}
            </div>
          </div>

          <!-- FORMAT 2 CARD -->
          <div class="format-card-box format-card-2">
            <div class="format-card-header">
              <span class="pill pill-green">Format 2</span>
              <span class="format-headline">${escapeHtml(qItem.format2.headline)}</span>
            </div>

            <div class="format-steps-grid">
              ${qItem.format2.steps.map(st => `
                <div class="format-step-card">
                  <strong>Step ${st.step}: ${formatRichText(st.title)}</strong>
                  <div class="format-meta-line">${formatRichText(st.rule)}</div>
                  <div class="format-meta-line">${formatRichText(st.analogy)}</div>
                  <div class="step-explanation">${formatRichText(st.explanation)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `).join('');
    }

    const pSteps = dualData.paragraphSteps || steps;
    return `
      <div class="qa-master-box">
        <div class="qa-master-header">
          <span class="qa-master-title">Concept & Paragraph Breakdown — ${escapeHtml(subject || 'All Subjects')}</span>
          <span class="pill pill-green">Micro-Stepped Scaffolding</span>
        </div>
        <div class="format-steps-grid">
          ${pSteps.map(s => `
            <div class="format-step-card">
              <strong>Step ${s.step}: ${formatRichText(s.title)}</strong>
              <div class="format-meta-line">${formatRichText(s.rule)}</div>
              <div class="format-meta-line">${formatRichText(s.analogy)}</div>
              <div class="step-explanation">${formatRichText(s.explanation)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function typesetMathIfAvailable(targetEl) {
    if (!window.MathJax || typeof window.MathJax.typesetPromise !== 'function') return;
    const targets = targetEl ? [targetEl] : undefined;
    window.MathJax.typesetClear && window.MathJax.typesetClear(targets);
    window.MathJax.typesetPromise(targets).catch(() => {});
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderFlash() {
    if (!flashMessage) return '';
    const cls = flashType === 'err' ? 'banner-err' : flashType === 'ok' ? 'banner-ok' : 'banner-info';
    const html = `<div class="banner ${cls}">${escapeHtml(flashMessage)}</div>`;
    clearFlash();
    return html;
  }

  function renderTopbar(titleText, showMenu = false, showBack = false) {
    return `
      <header class="topbar">
        <div class="topbar-left">
          ${showBack ? `<button class="icon-btn" id="btnTopBack">← Back</button>` : ''}
          <span class="brand-badge">EduNexus</span>
          <span class="topbar-title">${escapeHtml(titleText)}</span>
        </div>
        <div class="topbar-actions">
          ${showMenu ? `<button class="icon-btn" id="btnOpenDrawer">☰ Menu</button>` : ''}
          ${session.userId ? `<button class="icon-btn" id="btnLogout">Logout</button>` : ''}
        </div>
      </header>
    `;
  }

  function renderAuthView() {
    if (!state.adminInitialized && authScreen === 'login') {
      authScreen = 'admin_setup';
    }

    if (authScreen === 'admin_setup') {
      const d = pendingAdminDraft || {};
      return `
        ${renderTopbar('First-Time Admin Setup')}
        <div class="container">
          ${renderFlash()}
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Initial Admin Setup (Protected)</div>
                <div class="muted">Create the primary Admin account. Review before confirming; reset requires Setup Key.</div>
              </div>
              <span class="pill pill-warn">Setup Mode</span>
            </div>
            <form id="adminSetupForm">
              <div class="form-group">
                <label>Setup Secret Key (Default: MASTER-SETUP-2026)</label>
                <input type="text" id="setupSecretInput" value="${escapeHtml(d.setupSecret || '')}" placeholder="Enter Setup Secret Key" required />
              </div>
              <div class="grid-2">
                <div class="form-group">
                  <label>Admin Full Name</label>
                  <input type="text" id="adminName" value="${escapeHtml(d.name || '')}" placeholder="e.g. Rajesh Sharma" required />
                </div>
                <div class="form-group">
                  <label>User ID / Username</label>
                  <input type="text" id="adminUserId" value="${escapeHtml(d.userId || '')}" placeholder="e.g. admin01" required />
                </div>
                <div class="form-group">
                  <label>Email ID</label>
                  <input type="email" id="adminEmail" value="${escapeHtml(d.email || '')}" placeholder="admin@example.com" required />
                </div>
                <div class="form-group">
                  <label>Mobile Number</label>
                  <input type="tel" id="adminMobile" value="${escapeHtml(d.mobile || '')}" placeholder="9876543210" required />
                </div>
              </div>
              <div class="grid-2">
                <div class="form-group">
                  <label>Password (min 6 chars)</label>
                  <div class="password-row">
                    <input type="password" id="adminPass" value="${escapeHtml(d.password || '')}" minlength="6" required />
                    <button type="button" class="btn btn-secondary btn-sm" data-toggle-pass="adminPass">Show</button>
                  </div>
                </div>
                <div class="form-group">
                  <label>Confirm Password</label>
                  <div class="password-row">
                    <input type="password" id="adminPassConfirm" value="${escapeHtml(d.confirmPassword || '')}" minlength="6" required />
                    <button type="button" class="btn btn-secondary btn-sm" data-toggle-pass="adminPassConfirm">Show</button>
                  </div>
                </div>
              </div>
              <div class="form-group">
                <label>Recovery Pin / Code (for Forgot Password)</label>
                <input type="text" id="adminRecoveryPin" value="${escapeHtml(d.recoveryPin || '')}" placeholder="e.g. 778899" required />
              </div>
              <div class="btn-row">
                <button type="submit" class="btn btn-primary">Review Admin Details</button>
                <button type="button" class="btn btn-secondary" id="btnBackToLoginFromSetup">Back to Login</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    if (authScreen === 'admin_review' && pendingAdminDraft) {
      const d = pendingAdminDraft;
      return `
        ${renderTopbar('Confirm First-Time Admin')}
        <div class="container">
          ${renderFlash()}
          <div class="card">
            <div class="card-title">Review Admin Account Before Locking</div>
            <p class="muted" style="margin: 6px 0 14px;">Check every field carefully. Once confirmed, initial setup locks automatically.</p>
            <div class="list-item"><div><strong>Name:</strong> ${escapeHtml(d.name)}</div></div>
            <div class="list-item"><div><strong>User ID:</strong> ${escapeHtml(d.userId)}</div></div>
            <div class="list-item"><div><strong>Email:</strong> ${escapeHtml(d.email)}</div></div>
            <div class="list-item"><div><strong>Mobile:</strong> ${escapeHtml(d.mobile)}</div></div>
            <div class="list-item"><div><strong>Password:</strong> •••••••• (length ${d.password.length})</div></div>
            <div class="list-item"><div><strong>Recovery Pin:</strong> ${escapeHtml(d.recoveryPin)}</div></div>
            <div class="btn-row">
              <button type="button" class="btn btn-secondary" id="btnEditAdminDraft">Edit Details</button>
              <button type="button" class="btn btn-success" id="btnConfirmCreateAdmin">Confirm & Create Admin</button>
            </div>
          </div>
        </div>
      `;
    }

    if (authScreen === 'role_choice') {
      return `
        ${renderTopbar('Choose Account Role')}
        <div class="container">
          ${renderFlash()}
          <div class="card">
            <div class="card-title">Select Role to Continue</div>
            <p class="muted" style="margin-top: 4px;">Choose whether you are registering/entering as a <strong>TEACHER</strong> or <strong>STUDENT</strong>.</p>
            <div class="grid-2" style="margin-top: 14px;">
              <button class="stat-tile" id="chooseRoleTeacher">
                <div class="pill pill-blue">ROLE</div>
                <div class="stat-value" style="font-size:20px; margin-top:8px;">TEACHER</div>
                <div class="muted">Create account or continue to Teacher Dashboard</div>
              </button>
              <button class="stat-tile" id="chooseRoleStudent">
                <div class="pill pill-green">ROLE</div>
                <div class="stat-value" style="font-size:20px; margin-top:8px;">STUDENT</div>
                <div class="muted">Create account or continue to Student Dashboard</div>
              </button>
            </div>
            <div class="btn-row">
              <button class="btn btn-secondary" id="btnBackToLogin">Back to Sign In</button>
            </div>
          </div>
        </div>
      `;
    }

    if (authScreen === 'signup') {
      const roleLabel = pendingSignupRole === 'teacher' ? 'Teacher' : 'Student';
      return `
        ${renderTopbar(`Create ${roleLabel} Account`)}
        <div class="container">
          ${renderFlash()}
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Create ${roleLabel} Account</div>
                <div class="muted">Register credentials first, then complete your full profile form inside your dashboard.</div>
              </div>
              <span class="pill pill-blue">${roleLabel.toUpperCase()}</span>
            </div>
            <form id="signupForm">
              <div class="grid-2">
                <div class="form-group">
                  <label>Full Name</label>
                  <input type="text" id="suName" required />
                </div>
                <div class="form-group">
                  <label>User ID</label>
                  <input type="text" id="suUserId" required />
                </div>
                <div class="form-group">
                  <label>Email ID</label>
                  <input type="email" id="suEmail" required />
                </div>
                <div class="form-group">
                  <label>Mobile Number</label>
                  <input type="tel" id="suMobile" required />
                </div>
              </div>
              <div class="form-group">
                <label>Password (min 6 chars)</label>
                <div class="password-row">
                  <input type="password" id="suPass" minlength="6" required />
                  <button type="button" class="btn btn-secondary btn-sm" data-toggle-pass="suPass">Show</button>
                </div>
              </div>
              <div class="btn-row">
                <button type="submit" class="btn btn-primary">Create ${roleLabel} Account</button>
                <button type="button" class="btn btn-secondary" id="btnBackToRoleChoice">Change Role</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    if (authScreen === 'forgot') {
      return `
        ${renderTopbar('Forgot Password')}
        <div class="container">
          ${renderFlash()}
          <div class="card">
            <div class="card-title">Reset Existing Account Password</div>
            <p class="muted" style="margin: 4px 0 12px;">Verify Email/User ID + Mobile (or Admin Recovery Pin) to set a new password.</p>
            <form id="forgotForm">
              <div class="form-group">
                <label>Email ID or User ID</label>
                <input type="text" id="fpIdentifier" required />
              </div>
              <div class="form-group">
                <label>Mobile Number (or Admin Recovery Pin)</label>
                <input type="text" id="fpVerify" required />
              </div>
              <div class="form-group">
                <label>New Password (min 6 chars)</label>
                <input type="password" id="fpNewPass" minlength="6" required />
              </div>
              <div class="btn-row">
                <button type="submit" class="btn btn-primary">Update Password</button>
                <button type="button" class="btn btn-secondary" id="btnBackToLogin">Back to Sign In</button>
              </div>
            </form>
          </div>

          <div class="card">
            <div class="card-title">Controlled First-Time Setup Reset (Owner Only)</div>
            <p class="muted" style="margin: 4px 0 12px;">Mistake during initial admin setup? Enter Setup Secret Key to unlock fresh admin setup.</p>
            <form id="resetSetupForm">
              <div class="form-group">
                <label>Setup Secret Key</label>
                <input type="text" id="resetKeyInput" placeholder="Enter Setup Secret Key" required />
              </div>
              <button type="submit" class="btn btn-warn">Reset Initial Admin Setup</button>
            </form>
          </div>
        </div>
      `;
    }

    return `
      ${renderTopbar('Sign In Portal')}
      <div class="container">
        ${renderFlash()}
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Welcome to EduNexus</div>
              <div class="muted">Sign in with User ID, Mobile No, or Email ID. Every dashboard opens inside its own workspace.</div>
            </div>
            <span class="pill pill-green">${state.adminInitialized ? 'System Ready' : 'Setup Pending'}</span>
          </div>

          <form id="loginForm">
            <div class="form-group">
              <label>User ID / Mobile No / Email ID</label>
              <input type="text" id="loginIdentifier" placeholder="Enter User ID, Mobile No, or Email ID" required />
            </div>
            <div class="form-group">
              <label>Password</label>
              <div class="password-row">
                <input type="password" id="loginPassword" placeholder="Enter password" required />
                <button type="button" class="btn btn-secondary btn-sm" data-toggle-pass="loginPassword">Show</button>
              </div>
            </div>
            <div class="btn-row">
              <button type="submit" class="btn btn-primary">Sign In</button>
              <button type="button" class="btn btn-secondary" id="btnOpenRoleChoice">Create Account (Teacher / Student)</button>
              <button type="button" class="btn btn-secondary" id="btnOpenForgot">Forgot Password</button>
            </div>
          </form>

          ${!state.adminInitialized ? `
            <div class="banner banner-info" style="margin-top: 14px;">
              First-time setup is not completed yet. <button type="button" class="btn btn-sm btn-primary" id="btnGoAdminSetup">Open First-Time Admin Setup</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function getActiveUsersByRole(role) {
    return state.users.filter(u => u.role === role && u.status !== 'archived');
  }

  function getCountriesForRole(role, allowedIds = null) {
    const list = getActiveUsersByRole(role).filter(u => {
      if (!allowedIds) return true;
      return allowedIds.includes(u.id);
    });
    const set = new Set();
    list.forEach(u => {
      const c = (u.country || '').trim();
      if (c) set.add(c);
    });
    return Array.from(set).sort();
  }

  function getStatesForCountryAndRole(role, country, allowedIds = null) {
    const list = getActiveUsersByRole(role).filter(u => {
      if ((u.country || '').trim() !== country) return false;
      if (!allowedIds) return true;
      return allowedIds.includes(u.id);
    });
    const set = new Set();
    list.forEach(u => {
      const s = (u.state || '').trim();
      if (s) set.add(s);
    });
    return Array.from(set).sort();
  }

  function getStaffUnderManager(managerId) {
    return state.users.filter(u => u.role === 'staff' && u.managerId === managerId && u.status !== 'archived');
  }

  function getManagerPermissions(manager) {
    return Array.isArray(manager.permissions) ? manager.permissions : [];
  }

  function getStaffPermissions(staff) {
    return Array.isArray(staff.permissions) ? staff.permissions : [];
  }

  function renderAdminDashboard(user) {
    const top = roleNavStack[roleNavStack.length - 1];
    const students = getActiveUsersByRole('student');
    const teachers = getActiveUsersByRole('teacher');
    const managers = getActiveUsersByRole('manager');
    const staffs = getActiveUsersByRole('staff');

    if (top.id === 'admin_home') {
      return `
        <div class="grid-2">
          <button class="stat-tile" data-admin-go="admin_countries" data-target-role="student">
            <div class="stat-label">Total Student</div>
            <div class="stat-value">${students.length}</div>
            <div class="muted">Registered active students</div>
          </button>
          <button class="stat-tile" data-admin-go="admin_countries" data-target-role="teacher">
            <div class="stat-label">Total Teachers</div>
            <div class="stat-value">${teachers.length}</div>
            <div class="muted">Registered active teachers</div>
          </button>
          <button class="stat-tile" data-admin-go="admin_managers">
            <div class="stat-label">Total Manager</div>
            <div class="stat-value">${managers.length}</div>
            <div class="muted">Managers & access controls</div>
          </button>
          <button class="stat-tile" data-admin-go="admin_staff">
            <div class="stat-label">Total Staff</div>
            <div class="stat-value">${staffs.length}</div>
            <div class="muted">Staff under managers</div>
          </button>
        </div>
      `;
    }

    if (top.id === 'admin_countries') {
      const targetRole = top.params.targetRole;
      const countries = getCountriesForRole(targetRole);
      return `
        <div class="card">
          <div class="card-title">Registered Countries (${targetRole === 'student' ? 'Students' : 'Teachers'})</div>
          <p class="muted" style="margin:4px 0 12px;">Showing only countries with registered ${targetRole}s.</p>
          ${countries.length === 0 ? `<div class="muted">No registered ${targetRole} countries yet.</div>` : ''}
          ${countries.map(c => {
            const count = getActiveUsersByRole(targetRole).filter(u => (u.country || '').trim() === c).length;
            return `
              <div class="list-item">
                <div>
                  <strong>${escapeHtml(c)}</strong>
                  <div class="muted">${count} ${targetRole}(s)</div>
                </div>
                <button class="btn btn-primary btn-sm" data-admin-country="${escapeHtml(c)}" data-target-role="${targetRole}">Open States</button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    if (top.id === 'admin_states') {
      const { targetRole, country } = top.params;
      const statesList = getStatesForCountryAndRole(targetRole, country);
      return `
        <div class="card">
          <div class="card-title">States in ${escapeHtml(country)} (${targetRole === 'student' ? 'Students' : 'Teachers'})</div>
          <p class="muted" style="margin:4px 0 12px;">Showing only states with registered ${targetRole}s in ${escapeHtml(country)}.</p>
          ${statesList.map(st => {
            const count = getActiveUsersByRole(targetRole).filter(u => (u.country || '').trim() === country && (u.state || '').trim() === st).length;
            return `
              <div class="list-item">
                <div>
                  <strong>${escapeHtml(st)}</strong>
                  <div class="muted">${count} ${targetRole}(s)</div>
                </div>
                <button class="btn btn-primary btn-sm" data-admin-state="${escapeHtml(st)}" data-country="${escapeHtml(country)}" data-target-role="${targetRole}">Select New / Old</button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    if (top.id === 'admin_bucket_choice') {
      const { targetRole, country, stateName } = top.params;
      const bucketUsers = getActiveUsersByRole(targetRole).filter(
        u => (u.country || '').trim() === country && (u.state || '').trim() === stateName
      );
      const isNew = u => {
        const map = targetRole === 'student' ? state.assignments.studentToManager : state.assignments.teacherToManager;
        return !map[u.id];
      };
      const newCount = bucketUsers.filter(isNew).length;
      const oldCount = bucketUsers.filter(u => !isNew(u)).length;

      return `
        <div class="card">
          <div class="card-title">${escapeHtml(country)} → ${escapeHtml(stateName)}</div>
          <p class="muted" style="margin:4px 0 14px;">Choose New or Old ${targetRole} list.</p>
          <div class="grid-2">
            <button class="stat-tile" data-admin-bucket="new" data-country="${escapeHtml(country)}" data-state="${escapeHtml(stateName)}" data-target-role="${targetRole}">
              <div class="pill pill-warn">1. NEW ${targetRole.toUpperCase()}</div>
              <div class="stat-value">${newCount}</div>
              <div class="muted">Unassigned to manager yet</div>
            </button>
            <button class="stat-tile" data-admin-bucket="old" data-country="${escapeHtml(country)}" data-state="${escapeHtml(stateName)}" data-target-role="${targetRole}">
              <div class="pill pill-green">2. OLD ${targetRole.toUpperCase()}</div>
              <div class="stat-value">${oldCount}</div>
              <div class="muted">Assigned to a manager</div>
            </button>
          </div>
        </div>
      `;
    }

    if (top.id === 'admin_user_list') {
      const { targetRole, country, stateName, bucket } = top.params;
      const map = targetRole === 'student' ? state.assignments.studentToManager : state.assignments.teacherToManager;
      const list = getActiveUsersByRole(targetRole).filter(u => {
        if ((u.country || '').trim() !== country || (u.state || '').trim() !== stateName) return false;
        const assigned = Boolean(map[u.id]);
        return bucket === 'new' ? !assigned : assigned;
      });

      return `
        <div class="card">
          <div class="card-title">${bucket === 'new' ? 'New' : 'Old'} ${targetRole === 'student' ? 'Students' : 'Teachers'} (${escapeHtml(stateName)}, ${escapeHtml(country)})</div>
          ${list.length === 0 ? `<div class="muted" style="margin-top:10px;">No records in this list.</div>` : ''}
          ${list.map(u => {
            const mgrId = map[u.id];
            const mgr = state.users.find(m => m.id === mgrId);
            return `
              <div class="list-item">
                <div>
                  <strong>${escapeHtml(u.name)}</strong> <span class="pill pill-blue">${escapeHtml(u.userId || u.email)}</span>
                  <div class="muted">Mobile: ${escapeHtml(u.mobile || '-')} • Email: ${escapeHtml(u.email || '-')}</div>
                  <div class="muted">Manager: ${mgr ? escapeHtml(mgr.name) : 'Not Assigned'}</div>
                </div>
                <div class="btn-row" style="margin-top:0;">
                  <button class="btn btn-secondary btn-sm" data-edit-user="${u.id}">Edit</button>
                  <button class="btn btn-danger btn-sm" data-archive-user="${u.id}">Delete</button>
                  <button class="btn btn-primary btn-sm" data-assign-modal="${u.id}" data-target-role="${targetRole}">Given Access Controller</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    if (top.id === 'admin_assign_controller') {
      const { targetUserId, targetRole } = top.params;
      const targetUser = state.users.find(u => u.id === targetUserId);
      const filteredManagers = managers.filter(m => {
        const q = managerSearchQuery.trim().toLowerCase();
        if (!q) return true;
        return (m.name || '').toLowerCase().includes(q) || (m.email || '').toLowerCase().includes(q) || (m.userId || '').toLowerCase().includes(q);
      });

      return `
        <div class="card">
          <div class="card-title">Given Access Controller → ${escapeHtml(targetUser ? targetUser.name : 'User')}</div>
          <p class="muted" style="margin:4px 0 10px;">Select a Manager. User moves from New to Old list and appears under that Manager.</p>
          <div class="form-group">
            <label>Search Manager</label>
            <input type="text" id="managerSearchInput" value="${escapeHtml(managerSearchQuery)}" placeholder="Search manager by name, user ID, or email..." />
          </div>
          ${filteredManagers.length === 0 ? `<div class="muted">No matching managers found.</div>` : ''}
          ${filteredManagers.map(m => `
            <div class="list-item">
              <div>
                <strong>${escapeHtml(m.name)}</strong> <span class="pill pill-blue">${escapeHtml(m.userId || m.email)}</span>
                <div class="muted">Email: ${escapeHtml(m.email)} • Mobile: ${escapeHtml(m.mobile || '-')}</div>
              </div>
              <button class="btn btn-success btn-sm" data-confirm-assign="${targetUserId}" data-manager-id="${m.id}" data-target-role="${targetRole}">Assign to Manager</button>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'admin_managers') {
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Total Manager (${managers.length})</div>
              <div class="muted">Edit/delete managers, inspect staff under manager, set permissions, or add manager.</div>
            </div>
            <button class="btn btn-primary" id="btnGoAddManager">+ Add Manager</button>
          </div>
          ${managers.length === 0 ? `<div class="muted">No managers created yet.</div>` : ''}
          ${managers.map(m => {
            const mStaff = getStaffUnderManager(m.id);
            const perms = getManagerPermissions(m);
            return `
              <div class="list-item">
                <div>
                  <strong>${escapeHtml(m.name)}</strong> <span class="pill pill-blue">${escapeHtml(m.userId || m.email)}</span>
                  <div class="muted">Email: ${escapeHtml(m.email)} • Mobile: ${escapeHtml(m.mobile || '-')}</div>
                  <div class="muted">Permissions: ${perms.length} granted • Staff under manager: ${mStaff.length}</div>
                </div>
                <div class="btn-row" style="margin-top:0;">
                  <button class="btn btn-secondary btn-sm" data-edit-user="${m.id}">Edit</button>
                  <button class="btn btn-danger btn-sm" data-archive-user="${m.id}">Delete</button>
                  <button class="btn btn-primary btn-sm" data-manager-perms="${m.id}">Manager Access</button>
                  <button class="btn btn-secondary btn-sm" data-manager-staff="${m.id}">Total Staff (${mStaff.length})</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    if (top.id === 'admin_add_manager') {
      return `
        <div class="card">
          <div class="card-title">Add New Manager</div>
          <form id="addManagerForm">
            <div class="grid-2">
              <div class="form-group">
                <label>Full Name</label>
                <input type="text" id="mgrName" required />
              </div>
              <div class="form-group">
                <label>User Name / User ID</label>
                <input type="text" id="mgrUserId" required />
              </div>
              <div class="form-group">
                <label>Email ID</label>
                <input type="email" id="mgrEmail" required />
              </div>
              <div class="form-group">
                <label>Mobile Number</label>
                <input type="tel" id="mgrMobile" required />
              </div>
              <div class="form-group">
                <label>Password</label>
                <input type="password" id="mgrPass" minlength="6" required />
              </div>
              <div class="form-group">
                <label>Department / Region Note</label>
                <input type="text" id="mgrNote" placeholder="e.g. North Zone Operations" />
              </div>
            </div>
            <div class="form-group">
              <label>Initial Access Permissions Granted by Admin</label>
              <div class="checkbox-grid">
                ${PERMISSION_CATALOG.map(p => `
                  <label class="check-chip">
                    <input type="checkbox" name="mgrPerm" value="${p.key}" checked />
                    <span>${escapeHtml(p.label)}</span>
                  </label>
                `).join('')}
              </div>
            </div>
            <div class="btn-row">
              <button type="submit" class="btn btn-primary">Save Manager</button>
            </div>
          </form>
        </div>
      `;
    }

    if (top.id === 'admin_manager_perms') {
      const mgr = state.users.find(u => u.id === top.params.managerId);
      const currentPerms = new Set(getManagerPermissions(mgr || {}));
      return `
        <div class="card">
          <div class="card-title">Manager Access Control — ${escapeHtml(mgr ? mgr.name : '')}</div>
          <p class="muted" style="margin:4px 0 12px;">Manager can only delegate permissions that are checked here.</p>
          <form id="saveManagerPermsForm" data-manager-id="${mgr.id}">
            <div class="checkbox-grid">
              ${PERMISSION_CATALOG.map(p => `
                <label class="check-chip">
                  <input type="checkbox" name="mp" value="${p.key}" ${currentPerms.has(p.key) ? 'checked' : ''} />
                  <span>${escapeHtml(p.label)}</span>
                </label>
              `).join('')}
            </div>
            <div class="btn-row">
              <button type="submit" class="btn btn-primary">Save Manager Access</button>
            </div>
          </form>
        </div>
      `;
    }

    if (top.id === 'admin_manager_staff') {
      const mgr = state.users.find(u => u.id === top.params.managerId);
      const mStaff = getStaffUnderManager(mgr.id);
      return `
        <div class="card">
          <div class="card-title">Staff Under ${escapeHtml(mgr.name)} (${mStaff.length})</div>
          ${mStaff.length === 0 ? `<div class="muted" style="margin-top:8px;">No staff under this manager yet.</div>` : ''}
          ${mStaff.map(st => renderStaffRow(st, true)).join('')}
        </div>
      `;
    }

    if (top.id === 'admin_staff') {
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Total Staff (${staffs.length})</div>
              <div class="muted">Every staff member belongs under a Manager. Admin can set/edit staff passwords.</div>
            </div>
            <button class="btn btn-primary" id="btnGoAdminAddStaff">+ Add Staff Under Manager</button>
          </div>
          ${staffs.length === 0 ? `<div class="muted">No staff created yet.</div>` : ''}
          ${staffs.map(st => renderStaffRow(st, true)).join('')}
        </div>
      `;
    }

    if (top.id === 'admin_add_staff') {
      return `
        <div class="card">
          <div class="card-title">Add Staff (Must Be Under a Manager)</div>
          ${managers.length === 0 ? `
            <div class="banner banner-err">Create at least one Manager first. Staff cannot be added without a Manager.</div>
          ` : `
            <form id="adminCreateStaffForm">
              <div class="grid-2">
                <div class="form-group">
                  <label>Select Manager (Required)</label>
                  <select id="admStaffMgr" required>
                    <option value="">-- Select Manager --</option>
                    ${managers.map(m => `<option value="${m.id}">${escapeHtml(m.name)} (${escapeHtml(m.userId || m.email)})</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label>Staff Name</label>
                  <input type="text" id="admStaffName" required />
                </div>
                <div class="form-group">
                  <label>User ID</label>
                  <input type="text" id="admStaffUserId" required />
                </div>
                <div class="form-group">
                  <label>Email ID</label>
                  <input type="email" id="admStaffEmail" required />
                </div>
                <div class="form-group">
                  <label>Mobile Number</label>
                  <input type="tel" id="admStaffMobile" required />
                </div>
                <div class="form-group">
                  <label>Create Password (Admin Control)</label>
                  <input type="password" id="admStaffPass" minlength="6" required />
                </div>
              </div>
              <button type="submit" class="btn btn-primary">Create Staff Account</button>
            </form>
          `}
        </div>
      `;
    }

    if (top.id === 'admin_staff_students') {
      const st = state.users.find(u => u.id === top.params.staffId);
      const assignedStudentIds = Object.entries(state.assignments.studentToStaff)
        .filter(([, sid]) => sid === st.id)
        .map(([uidVal]) => uidVal);
      const list = students.filter(s => assignedStudentIds.includes(s.id));
      return `
        <div class="card">
          <div class="card-title">Students Under Staff: ${escapeHtml(st.name)} (${list.length})</div>
          ${list.length === 0 ? `<div class="muted" style="margin-top:8px;">No students assigned to this staff yet.</div>` : ''}
          ${list.map(s => `
            <div class="list-item">
              <div>
                <strong>${escapeHtml(s.name)}</strong>
                <div class="muted">${escapeHtml(s.country || '-')} / ${escapeHtml(s.state || '-')} • Class: ${escapeHtml(s.className || '-')}</div>
              </div>
              <button class="btn btn-primary btn-sm" data-open-student-profile="${s.id}">Open Student Profile</button>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'admin_student_profile') {
      const s = state.users.find(u => u.id === top.params.studentId);
      if (!s) return `<div class="card">Student not found.</div>`;
      return `
        <div class="card">
          <div class="card-title">Student Complete Profile: ${escapeHtml(s.name)}</div>
          <div class="list-item" style="margin-top:10px;"><div><strong>Name:</strong> ${escapeHtml(s.name)}</div></div>
          <div class="list-item"><div><strong>DOB:</strong> ${escapeHtml(s.dob || '-')}</div></div>
          <div class="list-item"><div><strong>Email:</strong> ${escapeHtml(s.email || '-')}</div></div>
          <div class="list-item"><div><strong>Mobile:</strong> ${escapeHtml(s.mobile || '-')}</div></div>
          <div class="list-item"><div><strong>Country / State:</strong> ${escapeHtml(s.country || '-')} / ${escapeHtml(s.state || '-')}</div></div>
          <div class="list-item"><div><strong>Institute:</strong> ${escapeHtml(s.institute || '-')}</div></div>
          <div class="list-item"><div><strong>Board / University:</strong> ${escapeHtml(s.board || '-')}</div></div>
          <div class="list-item"><div><strong>Class:</strong> ${escapeHtml(s.className || '-')}</div></div>
          <div class="btn-row">
            <button class="btn btn-secondary" data-edit-user="${s.id}">Edit Student</button>
            <button class="btn btn-danger" data-archive-user="${s.id}">Archive / Delete</button>
          </div>
        </div>
      `;
    }

    if (top.id === 'admin_edit_user') {
      const target = state.users.find(u => u.id === top.params.targetUserId);
      if (!target) return `<div class="card">User not found.</div>`;
      return `
        <div class="card">
          <div class="card-title">Edit Account & Password — ${escapeHtml(target.name)} (${escapeHtml(target.role.toUpperCase())})</div>
          <form id="adminEditUserForm" data-target-id="${target.id}">
            <div class="grid-2">
              <div class="form-group">
                <label>Full Name</label>
                <input type="text" id="euName" value="${escapeHtml(target.name || '')}" required />
              </div>
              <div class="form-group">
                <label>User ID</label>
                <input type="text" id="euUserId" value="${escapeHtml(target.userId || '')}" />
              </div>
              <div class="form-group">
                <label>Email</label>
                <input type="email" id="euEmail" value="${escapeHtml(target.email || '')}" required />
              </div>
              <div class="form-group">
                <label>Mobile</label>
                <input type="tel" id="euMobile" value="${escapeHtml(target.mobile || '')}" />
              </div>
              <div class="form-group">
                <label>Country</label>
                <input type="text" id="euCountry" value="${escapeHtml(target.country || '')}" />
              </div>
              <div class="form-group">
                <label>State</label>
                <input type="text" id="euState" value="${escapeHtml(target.state || '')}" />
              </div>
              <div class="form-group">
                <label>Set / Reset Password (leave blank to keep current)</label>
                <input type="password" id="euPassword" placeholder="Enter new password" />
              </div>
              <div class="form-group">
                <label>Account Status</label>
                <select id="euStatus">
                  <option value="active" ${target.status !== 'archived' ? 'selected' : ''}>Active</option>
                  <option value="archived" ${target.status === 'archived' ? 'selected' : ''}>Archived</option>
                </select>
              </div>
            </div>
            <button type="submit" class="btn btn-primary">Save Changes</button>
          </form>
        </div>
      `;
    }

    return '';
  }

  function renderStaffRow(st, showAdminControls) {
    const mgr = state.users.find(m => m.id === st.managerId);
    const studentCount = Object.values(state.assignments.studentToStaff).filter(id => id === st.id).length;
    const hasPassword = Boolean(st.password);
    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(st.name)}</strong>
          <span class="pill ${hasPassword ? 'pill-green' : 'pill-warn'}">${hasPassword ? 'Password Set' : 'Password Pending (Admin)'}</span>
          <div class="muted">Manager: ${mgr ? escapeHtml(mgr.name) : 'Unlinked'} • Email: ${escapeHtml(st.email || '-')}</div>
        </div>
        <div class="btn-row" style="margin-top:0;">
          ${showAdminControls ? `
            <button class="btn btn-secondary btn-sm" data-edit-user="${st.id}">Edit / Set Password</button>
            <button class="btn btn-danger btn-sm" data-archive-user="${st.id}">Delete</button>
          ` : ''}
          <button class="btn btn-primary btn-sm" data-staff-students="${st.id}">Total Student (${studentCount})</button>
        </div>
      </div>
    `;
  }

  function renderManagerDashboard(user) {
    const top = roleNavStack[roleNavStack.length - 1];
    const perms = getManagerPermissions(user);
    const assignedStudentIds = Object.entries(state.assignments.studentToManager)
      .filter(([, mid]) => mid === user.id)
      .map(([uidVal]) => uidVal);
    const assignedTeacherIds = Object.entries(state.assignments.teacherToManager)
      .filter(([, mid]) => mid === user.id)
      .map(([uidVal]) => uidVal);
    const myStaff = getStaffUnderManager(user.id);

    if (top.id === 'manager_home') {
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Manager Workspace — ${escapeHtml(user.name)}</div>
              <div class="muted">Active delegated permissions: ${perms.length} of ${PERMISSION_CATALOG.length}</div>
            </div>
            <span class="pill pill-blue">MANAGER</span>
          </div>
          <div class="tag-list">
            ${perms.map(k => {
              const item = PERMISSION_CATALOG.find(p => p.key === k);
              return `<span class="pill pill-green">${escapeHtml(item ? item.label : k)}</span>`;
            }).join('') || '<span class="muted">No permissions granted yet.</span>'}
          </div>
        </div>

        <div class="grid-2">
          <button class="stat-tile" data-mgr-go="mgr_geo_countries" data-target-role="student">
            <div class="stat-label">Total Student</div>
            <div class="stat-value">${assignedStudentIds.length}</div>
            <div class="muted">Category-wise Country → State</div>
          </button>
          <button class="stat-tile" data-mgr-go="mgr_geo_countries" data-target-role="teacher">
            <div class="stat-label">Total Teachers</div>
            <div class="stat-value">${assignedTeacherIds.length}</div>
            <div class="muted">Category-wise Country → State</div>
          </button>
          <button class="stat-tile" data-mgr-go="mgr_staff">
            <div class="stat-label">Total Staff</div>
            <div class="stat-value">${myStaff.length}</div>
            <div class="muted">Add staff & delegate allowed access</div>
          </button>
        </div>
      `;
    }

    if (top.id === 'mgr_geo_countries') {
      const targetRole = top.params.targetRole;
      const allowedIds = targetRole === 'student' ? assignedStudentIds : assignedTeacherIds;
      const countries = getCountriesForRole(targetRole, allowedIds);
      return `
        <div class="card">
          <div class="card-title">Countries Under Your Access (${targetRole === 'student' ? 'Students' : 'Teachers'})</div>
          <p class="muted" style="margin:4px 0 12px;">Only countries with ${targetRole}s assigned to you are shown.</p>
          ${countries.length === 0 ? `<div class="muted">No ${targetRole}s assigned under your profile yet.</div>` : ''}
          ${countries.map(c => {
            const count = getActiveUsersByRole(targetRole).filter(u => allowedIds.includes(u.id) && (u.country || '').trim() === c).length;
            return `
              <div class="list-item">
                <div>
                  <strong>${escapeHtml(c)}</strong>
                  <div class="muted">${count} ${targetRole}(s)</div>
                </div>
                <button class="btn btn-primary btn-sm" data-mgr-country="${escapeHtml(c)}" data-target-role="${targetRole}">Open States</button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    if (top.id === 'mgr_geo_states') {
      const { targetRole, country } = top.params;
      const allowedIds = targetRole === 'student' ? assignedStudentIds : assignedTeacherIds;
      const statesList = getStatesForCountryAndRole(targetRole, country, allowedIds);
      return `
        <div class="card">
          <div class="card-title">States in ${escapeHtml(country)} (${targetRole === 'student' ? 'Students' : 'Teachers'})</div>
          <p class="muted" style="margin:4px 0 12px;">Only states with registered ${targetRole}s in ${escapeHtml(country)} are shown.</p>
          ${statesList.map(st => {
            const list = getActiveUsersByRole(targetRole).filter(
              u => allowedIds.includes(u.id) && (u.country || '').trim() === country && (u.state || '').trim() === st
            );
            return `
              <div class="list-item">
                <div>
                  <strong>${escapeHtml(st)}</strong>
                  <div class="muted">${list.length} ${targetRole}(s)</div>
                </div>
                <button class="btn btn-primary btn-sm" data-mgr-state-users="${escapeHtml(st)}" data-country="${escapeHtml(country)}" data-target-role="${targetRole}">View List</button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    if (top.id === 'mgr_geo_users') {
      const { targetRole, country, stateName } = top.params;
      const allowedIds = targetRole === 'student' ? assignedStudentIds : assignedTeacherIds;
      const list = getActiveUsersByRole(targetRole).filter(
        u => allowedIds.includes(u.id) && (u.country || '').trim() === country && (u.state || '').trim() === stateName
      );
      return `
        <div class="card">
          <div class="card-title">${targetRole === 'student' ? 'Students' : 'Teachers'} in ${escapeHtml(stateName)}, ${escapeHtml(country)}</div>
          ${list.map(u => {
            const staffId = state.assignments.studentToStaff[u.id];
            const stf = state.users.find(s => s.id === staffId);
            return `
              <div class="list-item">
                <div>
                  <strong>${escapeHtml(u.name)}</strong>
                  <div class="muted">Email: ${escapeHtml(u.email || '-')} • Mobile: ${escapeHtml(u.mobile || '-')}</div>
                  ${targetRole === 'student' ? `<div class="muted">Assigned Staff: ${stf ? escapeHtml(stf.name) : 'None'}</div>` : ''}
                </div>
                ${targetRole === 'student' && perms.includes('assign_students') ? `
                  <div class="form-group" style="margin-bottom:0; min-width:190px;">
                    <select class="mgr-assign-student-staff" data-student-id="${u.id}">
                      <option value="">-- Assign to Staff --</option>
                      ${myStaff.map(s => `<option value="${s.id}" ${staffId === s.id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}
                    </select>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    if (top.id === 'mgr_staff') {
      const canAddStaff = perms.includes('manage_staff');
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Total Staff Under ${escapeHtml(user.name)} (${myStaff.length})</div>
              <div class="muted">Manager adds staff (Admin sets/creates password). Staff access cannot exceed Manager's own access.</div>
            </div>
            ${canAddStaff ? `<button class="btn btn-primary" id="btnMgrGoAddStaff">+ Add Staff</button>` : `<span class="pill pill-warn">Add Staff Not Permitted</span>`}
          </div>
          ${myStaff.length === 0 ? `<div class="muted">No staff added under you yet.</div>` : ''}
          ${myStaff.map(st => {
            const count = Object.values(state.assignments.studentToStaff).filter(id => id === st.id).length;
            return `
              <div class="list-item">
                <div>
                  <strong>${escapeHtml(st.name)}</strong>
                  <span class="pill ${st.password ? 'pill-green' : 'pill-warn'}">${st.password ? 'Password Ready' : 'Awaiting Admin Password'}</span>
                  <div class="muted">Email: ${escapeHtml(st.email || '-')} • Mobile: ${escapeHtml(st.mobile || '-')}</div>
                  <div class="muted">Delegated Access: ${(st.permissions || []).length} permission(s)</div>
                </div>
                <div class="btn-row" style="margin-top:0;">
                  <button class="btn btn-secondary btn-sm" data-mgr-staff-access="${st.id}">Staff Access</button>
                  <button class="btn btn-primary btn-sm" data-mgr-staff-students="${st.id}">Total Student (${count})</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    if (top.id === 'mgr_add_staff') {
      return `
        <div class="card">
          <div class="card-title">Add Staff Form (Password Set by Admin)</div>
          <p class="muted" style="margin:4px 0 12px;">Enter complete staff details. Manager cannot create staff password; Admin will set/create it from Admin panel.</p>
          <form id="mgrAddStaffForm">
            <div class="grid-2">
              <div class="form-group">
                <label>Staff Full Name</label>
                <input type="text" id="msName" required />
              </div>
              <div class="form-group">
                <label>User ID</label>
                <input type="text" id="msUserId" required />
              </div>
              <div class="form-group">
                <label>Email ID</label>
                <input type="email" id="msEmail" required />
              </div>
              <div class="form-group">
                <label>Mobile Number</label>
                <input type="tel" id="msMobile" required />
              </div>
              <div class="form-group">
                <label>Role / Designation</label>
                <input type="text" id="msDesignation" placeholder="e.g. Academic Counselor" required />
              </div>
              <div class="form-group">
                <label>City / Region</label>
                <input type="text" id="msCity" required />
              </div>
            </div>
            <div class="form-group">
              <label>Grant Access (Only From Your Allowed Permissions)</label>
              <div class="checkbox-grid">
                ${PERMISSION_CATALOG.filter(p => perms.includes(p.key)).map(p => `
                  <label class="check-chip">
                    <input type="checkbox" name="msPerm" value="${p.key}" checked />
                    <span>${escapeHtml(p.label)}</span>
                  </label>
                `).join('') || '<div class="muted">No permissions available to delegate.</div>'}
              </div>
            </div>
            <div class="banner banner-info">Note: Password field is intentionally handled by Admin profile edit/create password.</div>
            <button type="submit" class="btn btn-primary">Submit Staff Profile</button>
          </form>
        </div>
      `;
    }

    if (top.id === 'mgr_staff_access') {
      const st = state.users.find(s => s.id === top.params.staffId);
      const currentSet = new Set(getStaffPermissions(st || {}));
      const allowedPool = PERMISSION_CATALOG.filter(p => perms.includes(p.key));
      return `
        <div class="card">
          <div class="card-title">Delegate Access to ${escapeHtml(st.name)}</div>
          <p class="muted" style="margin:4px 0 12px;">You can only grant permissions that Admin granted to you.</p>
          <form id="mgrSaveStaffPermsForm" data-staff-id="${st.id}">
            <div class="checkbox-grid">
              ${allowedPool.map(p => `
                <label class="check-chip">
                  <input type="checkbox" name="sp" value="${p.key}" ${currentSet.has(p.key) ? 'checked' : ''} />
                  <span>${escapeHtml(p.label)}</span>
                </label>
              `).join('') || '<div class="muted">No permissions available to grant.</div>'}
            </div>
            <div class="btn-row">
              <button type="submit" class="btn btn-primary">Update Staff Access</button>
            </div>
          </form>
        </div>
      `;
    }

    if (top.id === 'mgr_staff_students') {
      const st = state.users.find(s => s.id === top.params.staffId);
      const ids = Object.entries(state.assignments.studentToStaff)
        .filter(([, sid]) => sid === st.id)
        .map(([uidVal]) => uidVal);
      const list = getActiveUsersByRole('student').filter(s => ids.includes(s.id));
      return `
        <div class="card">
          <div class="card-title">Total Student Under ${escapeHtml(st.name)} (${list.length})</div>
          ${list.length === 0 ? `<div class="muted" style="margin-top:8px;">No students assigned to this staff.</div>` : ''}
          ${list.map(s => `
            <div class="list-item">
              <div>
                <strong>${escapeHtml(s.name)}</strong>
                <div class="muted">Email: ${escapeHtml(s.email || '-')} • Country/State: ${escapeHtml(s.country || '-')} / ${escapeHtml(s.state || '-')}</div>
              </div>
              <button class="btn btn-primary btn-sm" data-mgr-open-student="${s.id}">Open Profile</button>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'mgr_student_profile') {
      const s = state.users.find(u => u.id === top.params.studentId);
      if (!s) return `<div class="card">Student not found.</div>`;
      return `
        <div class="card">
          <div class="card-title">Student Profile: ${escapeHtml(s.name)}</div>
          <div class="list-item" style="margin-top:10px;"><div><strong>Name:</strong> ${escapeHtml(s.name)}</div></div>
          <div class="list-item"><div><strong>DOB:</strong> ${escapeHtml(s.dob || '-')}</div></div>
          <div class="list-item"><div><strong>Email:</strong> ${escapeHtml(s.email || '-')}</div></div>
          <div class="list-item"><div><strong>Mobile:</strong> ${escapeHtml(s.mobile || '-')}</div></div>
          <div class="list-item"><div><strong>Country / State:</strong> ${escapeHtml(s.country || '-')} / ${escapeHtml(s.state || '-')}</div></div>
          <div class="list-item"><div><strong>Institute / Board / Class:</strong> ${escapeHtml(s.institute || '-')} / ${escapeHtml(s.board || '-')} / ${escapeHtml(s.className || '-')}</div></div>
        </div>
      `;
    }

    return '';
  }

  function renderStaffDashboard(user) {
    const top = roleNavStack[roleNavStack.length - 1];
    const assignedStudentIds = Object.entries(state.assignments.studentToStaff)
      .filter(([, sid]) => sid === user.id)
      .map(([uidVal]) => uidVal);
    const assignedTeacherIds = Object.entries(state.assignments.teacherToStaff)
      .filter(([, sid]) => sid === user.id)
      .map(([uidVal]) => uidVal);

    if (top.id === 'staff_home') {
      return `
        <div class="grid-2">
          <button class="stat-tile" data-stf-go="stf_geo_countries" data-target-role="student">
            <div class="stat-label">Total Student</div>
            <div class="stat-value">${assignedStudentIds.length}</div>
            <div class="muted">Category-wise Country → State</div>
          </button>
          <button class="stat-tile" data-stf-go="stf_geo_countries" data-target-role="teacher">
            <div class="stat-label">Total Teachers</div>
            <div class="stat-value">${assignedTeacherIds.length}</div>
            <div class="muted">Category-wise Country → State</div>
          </button>
        </div>
      `;
    }

    if (top.id === 'stf_geo_countries') {
      const targetRole = top.params.targetRole;
      const allowedIds = targetRole === 'student' ? assignedStudentIds : assignedTeacherIds;
      const countries = getCountriesForRole(targetRole, allowedIds);
      return `
        <div class="card">
          <div class="card-title">Registered Countries (${targetRole === 'student' ? 'Students' : 'Teachers'})</div>
          <p class="muted" style="margin:4px 0 12px;">Showing only countries from registered ${targetRole}s under your access.</p>
          ${countries.length === 0 ? `<div class="muted">No ${targetRole}s assigned yet.</div>` : ''}
          ${countries.map(c => {
            const count = getActiveUsersByRole(targetRole).filter(u => allowedIds.includes(u.id) && (u.country || '').trim() === c).length;
            return `
              <div class="list-item">
                <div>
                  <strong>${escapeHtml(c)}</strong>
                  <div class="muted">${count} ${targetRole}(s)</div>
                </div>
                <button class="btn btn-primary btn-sm" data-stf-country="${escapeHtml(c)}" data-target-role="${targetRole}">Open States</button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    if (top.id === 'stf_geo_states') {
      const { targetRole, country } = top.params;
      const allowedIds = targetRole === 'student' ? assignedStudentIds : assignedTeacherIds;
      const statesList = getStatesForCountryAndRole(targetRole, country, allowedIds);
      return `
        <div class="card">
          <div class="card-title">States in ${escapeHtml(country)} (${targetRole === 'student' ? 'Students' : 'Teachers'})</div>
          <p class="muted" style="margin:4px 0 12px;">Showing only states with registered ${targetRole}s in ${escapeHtml(country)}.</p>
          ${statesList.map(st => {
            const list = getActiveUsersByRole(targetRole).filter(
              u => allowedIds.includes(u.id) && (u.country || '').trim() === country && (u.state || '').trim() === st
            );
            return `
              <div class="list-item">
                <div>
                  <strong>${escapeHtml(st)}</strong>
                  <div class="muted">${list.length} ${targetRole}(s)</div>
                </div>
                <button class="btn btn-primary btn-sm" data-stf-state-users="${escapeHtml(st)}" data-country="${escapeHtml(country)}" data-target-role="${targetRole}">View Profiles</button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    if (top.id === 'stf_geo_users') {
      const { targetRole, country, stateName } = top.params;
      const allowedIds = targetRole === 'student' ? assignedStudentIds : assignedTeacherIds;
      const list = getActiveUsersByRole(targetRole).filter(
        u => allowedIds.includes(u.id) && (u.country || '').trim() === country && (u.state || '').trim() === stateName
      );
      return `
        <div class="card">
          <div class="card-title">${targetRole === 'student' ? 'Students' : 'Teachers'} in ${escapeHtml(stateName)}, ${escapeHtml(country)}</div>
          ${list.map(u => `
            <div class="list-item">
              <div>
                <strong>${escapeHtml(u.name)}</strong>
                <div class="muted">Email: ${escapeHtml(u.email || '-')} • Mobile: ${escapeHtml(u.mobile || '-')}</div>
              </div>
              <button class="btn btn-primary btn-sm" data-stf-open-user="${u.id}">Open Details</button>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'stf_user_detail') {
      const u = state.users.find(x => x.id === top.params.targetUserId);
      if (!u) return `<div class="card">Profile not found.</div>`;
      return `
        <div class="card">
          <div class="card-title">Profile Details — ${escapeHtml(u.name)}</div>
          <div class="list-item" style="margin-top:10px;"><div><strong>Name:</strong> ${escapeHtml(u.name)}</div></div>
          <div class="list-item"><div><strong>DOB:</strong> ${escapeHtml(u.dob || '-')}</div></div>
          <div class="list-item"><div><strong>Email:</strong> ${escapeHtml(u.email || '-')}</div></div>
          <div class="list-item"><div><strong>Mobile:</strong> ${escapeHtml(u.mobile || '-')}</div></div>
          <div class="list-item"><div><strong>Country / State:</strong> ${escapeHtml(u.country || '-')} / ${escapeHtml(u.state || '-')}</div></div>
          <div class="list-item"><div><strong>Institute:</strong> ${escapeHtml(u.institute || '-')}</div></div>
          <div class="list-item"><div><strong>Board / University:</strong> ${escapeHtml(u.board || '-')}</div></div>
          <div class="list-item"><div><strong>Class:</strong> ${escapeHtml(u.className || '-')}</div></div>
        </div>
      `;
    }

    return '';
  }

  function getStudentSubjects(student) {
    return Array.isArray(student.subjects) ? student.subjects : [];
  }

  function getStudentChapters(studentId, subjectName) {
    const ownChapters = state.chapters.filter(
      c => c.ownerId === studentId && c.subjectName === subjectName
    );
    const sharedTeacherChapters = state.chapters.filter(
      c => c.ownerRole === 'teacher' && c.sharedToStudents && c.subjectName === subjectName
    );
    const merged = [...ownChapters];
    sharedTeacherChapters.forEach(tc => {
      if (!merged.some(m => m.id === tc.id)) {
        merged.push({ ...tc, isSharedTeacherChapter: true });
      }
    });
    return merged;
  }

  function renderStudentDashboard(user) {
    const top = roleNavStack[roleNavStack.length - 1];

    if (top.id === 'student_form' || top.id === 'student_edit_profile') {
      return `
        <div class="card">
          <div class="card-title">${top.id === 'student_form' ? 'Complete Student Profile Form' : 'Edit Student Details'}</div>
          <p class="muted" style="margin:4px 0 12px;">${top.id === 'student_form' ? 'Fill all details once. After submit, your Subjects page will open directly next time.' : 'Update your student profile details.'}</p>
          <form id="studentProfileForm" data-mode="${top.id}">
            <div class="grid-2">
              <div class="form-group">
                <label>Student Name</label>
                <input type="text" id="stName" value="${escapeHtml(user.name || '')}" required />
              </div>
              <div class="form-group">
                <label>Date of Birth</label>
                <input type="date" id="stDob" value="${escapeHtml(user.dob || '')}" required />
              </div>
              <div class="form-group">
                <label>Email ID</label>
                <input type="email" id="stEmail" value="${escapeHtml(user.email || '')}" required />
              </div>
              <div class="form-group">
                <label>Country</label>
                <input type="text" id="stCountry" value="${escapeHtml(user.country || '')}" placeholder="e.g. India" required />
              </div>
              <div class="form-group">
                <label>State</label>
                <input type="text" id="stState" value="${escapeHtml(user.state || '')}" placeholder="e.g. West Bengal" required />
              </div>
              <div class="form-group">
                <label>Mobile Number</label>
                <input type="tel" id="stMobile" value="${escapeHtml(user.mobile || '')}" required />
              </div>
              <div class="form-group">
                <label>Institute</label>
                <input type="text" id="stInstitute" value="${escapeHtml(user.institute || '')}" required />
              </div>
              <div class="form-group">
                <label>Board or University</label>
                <input type="text" id="stBoard" value="${escapeHtml(user.board || '')}" required />
              </div>
              <div class="form-group">
                <label>Class</label>
                <input type="text" id="stClass" value="${escapeHtml(user.className || '')}" placeholder="e.g. Class 12" required />
              </div>
            </div>
            <button type="submit" class="btn btn-primary">Submit & Continue</button>
          </form>
        </div>
      `;
    }

    if (top.id === 'student_drawer_profile') {
      return `
        <div class="card">
          <div class="card-title">My Student Details</div>
          <div class="list-item" style="margin-top:10px;"><div><strong>Name:</strong> ${escapeHtml(user.name || '-')}</div></div>
          <div class="list-item"><div><strong>Date of Birth:</strong> ${escapeHtml(user.dob || '-')}</div></div>
          <div class="list-item"><div><strong>Email ID:</strong> ${escapeHtml(user.email || '-')}</div></div>
          <div class="list-item"><div><strong>Mobile Number:</strong> ${escapeHtml(user.mobile || '-')}</div></div>
          <div class="list-item"><div><strong>Country / State:</strong> ${escapeHtml(user.country || '-')} / ${escapeHtml(user.state || '-')}</div></div>
          <div class="list-item"><div><strong>Institute:</strong> ${escapeHtml(user.institute || '-')}</div></div>
          <div class="list-item"><div><strong>Board / University:</strong> ${escapeHtml(user.board || '-')}</div></div>
          <div class="list-item"><div><strong>Class:</strong> ${escapeHtml(user.className || '-')}</div></div>
          <div class="btn-row">
            <button class="btn btn-primary" id="btnStudentEditDetails">Edit Details</button>
            <button class="btn btn-danger" id="btnStudentDeleteDetails">Delete / Archive Profile</button>
          </div>
        </div>
      `;
    }

    if (top.id === 'student_settings') {
      return `
        <div class="card">
          <div class="card-title">Student App Settings</div>
          <div class="list-item" style="margin-top:10px;">
            <div>
              <strong>Account Status</strong>
              <div class="muted">Active Student Profile • User ID: ${escapeHtml(user.userId || user.email)}</div>
            </div>
            <span class="pill pill-green">ACTIVE</span>
          </div>
          <div class="list-item">
            <div>
              <strong>Chapter Sync & Step Learning</strong>
              <div class="muted">Includes your created chapters plus shared teacher chapters</div>
            </div>
            <span class="pill pill-blue">ENABLED</span>
          </div>
        </div>
      `;
    }

    if (top.id === 'student_subjects') {
      const subjects = getStudentSubjects(user);
      return `
        <div class="card">
          <div class="card-header">
            <div class="card-title">My Subjects</div>
            <button class="btn btn-primary btn-sm" id="btnStudentAddSubject">+ Add Subject</button>
          </div>
          ${subjects.length === 0 ? `<div class="muted">No subjects added yet. Click "+ Add Subject" to start.</div>` : ''}
          ${subjects.map((sub, idx) => `
            <div class="list-item">
              <div><strong>${escapeHtml(sub)}</strong></div>
              <div class="btn-row" style="margin-top:0;">
                <button class="btn btn-secondary btn-sm" data-st-sub-edit="${idx}">Edit</button>
                <button class="btn btn-danger btn-sm" data-st-sub-del="${idx}">Delete</button>
                <button class="btn btn-secondary btn-sm" data-share-label="Subject: ${escapeHtml(sub)}">Share</button>
                <button class="btn btn-primary btn-sm" data-st-open-sub="${escapeHtml(sub)}">Open Chapter</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'student_chapters') {
      const subjectName = top.params.subjectName;
      const chList = getStudentChapters(user.id, subjectName);
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">${escapeHtml(subjectName)} — Chapters</div>
              <div class="muted">Add a chapter, then click Open Chapter to Save or Create chapter details.</div>
            </div>
            <button class="btn btn-primary btn-sm" id="btnStudentAddChapter" data-subject="${escapeHtml(subjectName)}">+ Add Chapter</button>
          </div>
          ${chList.length === 0 ? `<div class="muted">No chapters in ${escapeHtml(subjectName)} yet.</div>` : ''}
          ${chList.map(ch => `
            <div class="list-item">
              <div>
                <strong>${escapeHtml(ch.title)}</strong>
                ${ch.isSharedTeacherChapter ? `<span class="pill pill-blue">Shared by Teacher</span>` : ''}
              </div>
              <div class="btn-row" style="margin-top:0;">
                ${!ch.isSharedTeacherChapter ? `
                  <button class="btn btn-secondary btn-sm" data-edit-chapter="${ch.id}">Edit</button>
                  <button class="btn btn-danger btn-sm" data-delete-chapter="${ch.id}">Delete</button>
                ` : ''}
                <button class="btn btn-secondary btn-sm" data-share-label="Chapter: ${escapeHtml(ch.title)}">Share</button>
                <button class="btn btn-primary btn-sm" data-open-chapter-hub="${ch.id}" data-owner-role="student">Open Chapter</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'chapter_hub') {
      const ch = state.chapters.find(c => c.id === top.params.chapterId);
      if (!ch) return `<div class="card">Chapter not found.</div>`;
      return renderChapterHub(ch, 'student');
    }

    if (top.id === 'chapter_create') {
      const ch = state.chapters.find(c => c.id === top.params.chapterId);
      if (!ch) return `<div class="card">Chapter not found.</div>`;
      return renderChapterCreateView(ch, 'student');
    }

    if (top.id === 'chapter_saved') {
      const ch = state.chapters.find(c => c.id === top.params.chapterId);
      if (!ch) return `<div class="card">Chapter not found.</div>`;
      return renderChapterSavedView(ch, 'student');
    }

    if (top.id === 'chapter_saved_item') {
      const ch = state.chapters.find(c => c.id === top.params.chapterId);
      if (!ch) return `<div class="card">Chapter not found.</div>`;
      return renderChapterSavedItemView(ch, top.params.itemId, 'student');
    }

    return '';
  }

  function renderTeacherDashboard(user) {
    const top = roleNavStack[roleNavStack.length - 1];
    const boards = Array.isArray(user.boards) ? user.boards : [];
    const institutes = Array.isArray(user.institutes) ? user.institutes : [];
    const classesList = Array.isArray(user.classes) ? user.classes : [];
    const subjectsList = Array.isArray(user.subjects) ? user.subjects : [];

    if (top.id === 'teacher_form') {
      return `
        <div class="card">
          <div class="card-title">Complete Teacher Registration Form</div>
          <p class="muted" style="margin:4px 0 12px;">Add multiple Institutes, Boards/Universities, and Classes. After submit, your Boards/Universities page opens directly next time.</p>
          <form id="teacherProfileForm">
            <div class="grid-2">
              <div class="form-group">
                <label>Teacher Name</label>
                <input type="text" id="tcName" value="${escapeHtml(user.name || '')}" required />
              </div>
              <div class="form-group">
                <label>Date of Birth</label>
                <input type="date" id="tcDob" value="${escapeHtml(user.dob || '')}" required />
              </div>
              <div class="form-group">
                <label>Email ID</label>
                <input type="email" id="tcEmail" value="${escapeHtml(user.email || '')}" required />
              </div>
              <div class="form-group">
                <label>Country</label>
                <input type="text" id="tcCountry" value="${escapeHtml(user.country || '')}" required />
              </div>
              <div class="form-group">
                <label>State</label>
                <input type="text" id="tcState" value="${escapeHtml(user.state || '')}" required />
              </div>
              <div class="form-group">
                <label>Mobile Number</label>
                <input type="tel" id="tcMobile" value="${escapeHtml(user.mobile || '')}" required />
              </div>
            </div>
            <div class="form-group">
              <label>Institutes (Multiple — comma separated)</label>
              <input type="text" id="tcInstitutes" value="${escapeHtml(institutes.join(', '))}" placeholder="e.g. Apex Academy, Bright Coaching" required />
            </div>
            <div class="form-group">
              <label>Boards or Universities (Multiple — comma separated)</label>
              <input type="text" id="tcBoards" value="${escapeHtml(boards.join(', '))}" placeholder="e.g. CBSE, WBBSE" required />
            </div>
            <div class="form-group">
              <label>Classes (Multiple — comma separated)</label>
              <input type="text" id="tcClasses" value="${escapeHtml(classesList.join(', '))}" placeholder="e.g. Class 10, Class 11, Class 12" required />
            </div>
            <button type="submit" class="btn btn-primary">Submit Teacher Profile</button>
          </form>
        </div>
      `;
    }

    if (top.id === 'teacher_boards') {
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Boards & Universities</div>
              <div class="muted">Edit, delete, or open institutes; or add a new Board/University.</div>
            </div>
            <button class="btn btn-primary btn-sm" id="btnTeacherAddBoard">+ Add Board / Institute</button>
          </div>
          ${boards.length === 0 ? `<div class="muted">No boards/universities added yet.</div>` : ''}
          ${boards.map((b, idx) => `
            <div class="list-item">
              <div><strong>${escapeHtml(b)}</strong></div>
              <div class="btn-row" style="margin-top:0;">
                <button class="btn btn-secondary btn-sm" data-tc-board-edit="${idx}">Edit</button>
                <button class="btn btn-danger btn-sm" data-tc-board-del="${idx}">Delete</button>
                <button class="btn btn-primary btn-sm" data-tc-open-institutes="${escapeHtml(b)}">Open Institute</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'teacher_institutes') {
      const boardName = top.params.boardName;
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Institutes under ${escapeHtml(boardName)}</div>
              <div class="muted">Edit, delete, or open classes for each institute.</div>
            </div>
            <button class="btn btn-primary btn-sm" id="btnTeacherAddInstitute">+ Add Institute</button>
          </div>
          ${institutes.length === 0 ? `<div class="muted">No institutes added yet.</div>` : ''}
          ${institutes.map((inst, idx) => `
            <div class="list-item">
              <div><strong>${escapeHtml(inst)}</strong></div>
              <div class="btn-row" style="margin-top:0;">
                <button class="btn btn-secondary btn-sm" data-tc-inst-edit="${idx}">Edit</button>
                <button class="btn btn-danger btn-sm" data-tc-inst-del="${idx}">Delete</button>
                <button class="btn btn-primary btn-sm" data-tc-open-classes="${escapeHtml(boardName)}" data-inst="${escapeHtml(inst)}">Open Class</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'teacher_classes') {
      const { boardName, instituteName } = top.params;
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Classes — ${escapeHtml(instituteName)} (${escapeHtml(boardName)})</div>
              <div class="muted">Add a class or click Open Subject to manage subjects.</div>
            </div>
            <button class="btn btn-primary btn-sm" id="btnTeacherAddClass">+ Add Class</button>
          </div>
          ${classesList.length === 0 ? `<div class="muted">No classes added yet.</div>` : ''}
          ${classesList.map((cls, idx) => `
            <div class="list-item">
              <div><strong>${escapeHtml(cls)}</strong></div>
              <div class="btn-row" style="margin-top:0;">
                <button class="btn btn-secondary btn-sm" data-tc-cls-edit="${idx}">Edit</button>
                <button class="btn btn-danger btn-sm" data-tc-cls-del="${idx}">Delete</button>
                <button class="btn btn-primary btn-sm" data-tc-open-subjects="${escapeHtml(boardName)}" data-inst="${escapeHtml(instituteName)}" data-cls="${escapeHtml(cls)}">Open Subject</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'teacher_subjects') {
      const { boardName, instituteName, className } = top.params;
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Subjects — ${escapeHtml(className)}</div>
              <div class="muted">${escapeHtml(instituteName)} • ${escapeHtml(boardName)}</div>
            </div>
            <button class="btn btn-primary btn-sm" id="btnTeacherAddSubject">+ Add Subject</button>
          </div>
          ${subjectsList.length === 0 ? `<div class="muted">No subjects added yet. Click "+ Add Subject".</div>` : ''}
          ${subjectsList.map((sub, idx) => `
            <div class="list-item">
              <div><strong>${escapeHtml(sub)}</strong></div>
              <div class="btn-row" style="margin-top:0;">
                <button class="btn btn-secondary btn-sm" data-tc-sub-edit="${idx}">Edit</button>
                <button class="btn btn-danger btn-sm" data-tc-sub-del="${idx}">Delete</button>
                <button class="btn btn-secondary btn-sm" data-share-label="Subject: ${escapeHtml(sub)}">Share</button>
                <button class="btn btn-primary btn-sm" data-tc-open-chapters="${escapeHtml(sub)}" data-cls="${escapeHtml(className)}" data-inst="${escapeHtml(instituteName)}" data-board="${escapeHtml(boardName)}">Open Chapter</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'teacher_chapters') {
      const { subjectName } = top.params;
      const list = state.chapters.filter(c => c.ownerId === user.id && c.subjectName === subjectName);
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">${escapeHtml(subjectName)} — Chapters</div>
              <div class="muted">Add a chapter, then open it to Create or Save chapter details.</div>
            </div>
            <button class="btn btn-primary btn-sm" id="btnTeacherAddChapter" data-subject="${escapeHtml(subjectName)}">+ Add Chapter</button>
          </div>
          ${list.length === 0 ? `<div class="muted">No chapters added yet for ${escapeHtml(subjectName)}.</div>` : ''}
          ${list.map(ch => `
            <div class="list-item">
              <div>
                <strong>${escapeHtml(ch.title)}</strong>
                ${ch.sharedToStudents ? `<span class="pill pill-green">Shared to Students</span>` : `<span class="pill pill-warn">Teacher Only</span>`}
              </div>
              <div class="btn-row" style="margin-top:0;">
                <button class="btn btn-secondary btn-sm" data-edit-chapter="${ch.id}">Edit</button>
                <button class="btn btn-danger btn-sm" data-delete-chapter="${ch.id}">Delete</button>
                <button class="btn btn-secondary btn-sm" data-toggle-share-chapter="${ch.id}">${ch.sharedToStudents ? 'Unshare' : 'Share'}</button>
                <button class="btn btn-primary btn-sm" data-open-chapter-hub="${ch.id}" data-owner-role="teacher">Open Chapter</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (top.id === 'chapter_hub') {
      const ch = state.chapters.find(c => c.id === top.params.chapterId);
      if (!ch) return `<div class="card">Chapter not found.</div>`;
      return renderChapterHub(ch, 'teacher');
    }

    if (top.id === 'chapter_create') {
      const ch = state.chapters.find(c => c.id === top.params.chapterId);
      if (!ch) return `<div class="card">Chapter not found.</div>`;
      return renderChapterCreateView(ch, 'teacher');
    }

    if (top.id === 'chapter_saved') {
      const ch = state.chapters.find(c => c.id === top.params.chapterId);
      if (!ch) return `<div class="card">Chapter not found.</div>`;
      return renderChapterSavedView(ch, 'teacher');
    }

    if (top.id === 'chapter_saved_item') {
      const ch = state.chapters.find(c => c.id === top.params.chapterId);
      if (!ch) return `<div class="card">Chapter not found.</div>`;
      return renderChapterSavedItemView(ch, top.params.itemId, 'teacher');
    }

    return '';
  }

  function renderChapterHub(ch, role) {
    const savedCount = Array.isArray(ch.savedDetails) ? ch.savedDetails.length : 0;
    return `
      <div class="card">
        <div class="card-title">${escapeHtml(ch.title)} — Chapter Options</div>
        <p class="muted" style="margin:4px 0 14px;">Subject: ${escapeHtml(ch.subjectName)}. First create chapter details, save them to folder, and view/delete saved items.</p>
        <div class="grid-2">
          <button class="stat-tile" data-go-saved-details="${ch.id}" data-role="${role}">
            <div class="pill pill-green">1. SAVE CHAPTER DETAILS</div>
            <div class="stat-value">${savedCount}</div>
            <div class="muted">View or delete saved chapter details</div>
          </button>
          <button class="stat-tile" data-go-create-details="${ch.id}" data-role="${role}">
            <div class="pill pill-blue">2. CREATE CHAPTER DETAILS</div>
            <div class="stat-value" style="font-size:20px; margin-top:8px;">Teach & Save</div>
            <div class="muted">PDF / Text / Image → Step Teach → Save Folder</div>
          </button>
        </div>
      </div>
    `;
  }

  function renderChapterCreateView(ch, role) {
    const activeFolderName = draftFolderName || `${ch.title} Folder`;
    const activeSource = draftSourceType || 'text';
    const hasAttachments = attachedImages.length > 0 || Boolean(attachedDocFile);

    const unclearCount = ((draftOriginalOcrText || draftRawText).match(/\[UNCLEAR\]/g) || []).length;
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">EduNexus Zero-Modification OCR & Teaching — ${escapeHtml(ch.title)}</div>
            <div class="muted">Exact OCR Mode preserves raw text without auto-correction. Verify text before Teaching Mode.</div>
          </div>
          <span class="pill ${draftVerificationStatus === 'verified' ? 'pill-green' : 'pill-warn'}">${draftVerificationStatus === 'verified' ? 'VERIFIED' : 'PENDING VERIFICATION'}</span>
        </div>
        <div class="ocr-mode-tabs">
          <button type="button" class="ocr-mode-tab ${draftAppMode === 'exact_ocr' ? 'active' : ''}" data-switch-app-mode="exact_ocr">1. Exact OCR & Verification Mode</button>
          <button type="button" class="ocr-mode-tab ${draftAppMode === 'teaching' ? 'active' : ''}" data-switch-app-mode="teaching">2. Teaching Mode (Verified Content)</button>
        </div>
        <form id="chapterCreateForm" data-chapter-id="${ch.id}" data-role="${role}">
          <div class="grid-2">
            <div class="form-group">
              <label>Source Type</label>
              <select id="chSourceType">
                <option value="pdf" ${activeSource === 'pdf' ? 'selected' : ''}>PDF</option>
                <option value="text" ${activeSource === 'text' ? 'selected' : ''}>Text</option>
                <option value="image" ${activeSource === 'image' ? 'selected' : ''}>Image</option>
              </select>
            </div>
            <div class="form-group">
              <label>Answer Type (Cache-Enabled)</label>
              <select id="chAnswerType">
                ${(ANSWER_TYPES.length ? ANSWER_TYPES : [{ key: 'step_by_step', label: 'Step-by-Step Teaching' }]).map(t => `
                  <option value="${escapeHtml(t.key)}" ${draftAnswerType === t.key ? 'selected' : ''}>${escapeHtml(t.label)}</option>
                `).join('')}
              </select>
            </div>
          </div>

          <div class="form-group">
            <label>Upload File (Photos Unlimited + Crop / 1 PDF / 1 TXT)</label>
            <div class="upload-bar">
              <button type="button" class="plus-trigger-btn" id="btnOpenPlusPicker" title="Add Photos, Camera, PDF, or TXT">+</button>
            </div>
            <input type="file" id="plusPhotoInput" accept="image/*" multiple style="display:none;" />
            <input type="file" id="plusCameraInput" accept="image/*" capture="environment" style="display:none;" />
            <input type="file" id="plusPdfInput" accept=".pdf,application/pdf" style="display:none;" />
            <input type="file" id="plusTxtInput" accept=".txt,.md,text/plain" style="display:none;" />

            ${hasAttachments ? `
              <div class="attachment-strip">
                ${attachedDocFile ? `
                  <div class="attach-chip">
                    <span class="pill pill-blue">${/\.pdf$/i.test(attachedDocFile.name) ? 'PDF' : 'TXT'}</span>
                    <span class="attach-name">${escapeHtml(attachedDocFile.name)}</span>
                    <button type="button" class="attach-remove" id="btnRemoveDocFile" title="Remove">×</button>
                  </div>
                ` : ''}
                ${attachedImages.map((img, idx) => `
                  <div class="attach-chip attach-chip-photo" data-preview-img="${img.id}" title="Click to open photo" style="cursor:pointer;">
                    <img src="${img.url}" class="attach-thumb" alt="Cropped ${idx + 1}" />
                    <span class="attach-name">${escapeHtml(img.name)}</span>
                    <button type="button" class="attach-remove" data-remove-img="${img.id}" title="Remove">×</button>
                  </div>
                `).join('')}
              </div>
            ` : (draftFileName ? `<div class="muted" style="margin-top:4px;">Selected: ${escapeHtml(draftFileName)}</div>` : '')}
          </div>

          <div class="banner banner-info" id="chOcrStatus" style="margin-bottom:10px;">
            ${escapeHtml(draftOcrStatus || 'OCR / File Reader ready. + button se photo crop karke ya PDF/TXT select karein.')}
          </div>
          <div class="form-group">
            <label>Chapter Content / Notes / Question Text</label>
            <textarea id="chRawText" rows="4" placeholder="Paste chapter text, question, or notes here (ya upar file upload karein)...">${escapeHtml(draftRawText)}</textarea>
          </div>
          ${draftAnswerType === 'custom' ? `
          <div class="form-group">
            <label>Apna Sawal / Topic Manually Likhein (Custom Question)</label>
            <input type="text" id="chCustomQuestion" value="${escapeHtml(draftCustomQuestion)}" placeholder="e.g. Is content se kaun-kaun se important formulas ya questions ban sakte hain?" required />
          </div>
          ` : ''}
          <div class="form-group">
            <label>Folder Name</label>
            <input type="text" id="chFolderName" value="${escapeHtml(activeFolderName)}" required />
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-secondary" id="btnRunOcr">File Read / OCR</button>
            <button type="submit" class="btn btn-primary" ${isGeneratingAI ? 'disabled' : ''}>${isGeneratingAI ? 'AI Teaching Generate Ho Raha Hai...' : 'Selected step teach karein'}</button>
            <button type="button" class="btn btn-success" id="btnSaveToFolder" data-chapter-id="${ch.id}" data-role="${role}">Folder mein save karein</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">OCR Verification System (Two-Panel Review)</div>
            <div class="muted">Compare Original Image with Raw OCR Text. [UNCLEAR] words: ${unclearCount}</div>
          </div>
          <button type="button" class="btn btn-success btn-sm" id="btnApproveVerifiedText">Approve & Verify Text</button>
        </div>
        <div class="ocr-verify-grid">
          <div class="ocr-panel">
            <div class="ocr-panel-title">
              <span>Panel 1: Original Image(s)</span>
              <span class="pill pill-blue">${attachedImages.length} Image(s)</span>
            </div>
            <div class="ocr-img-preview-box">
              ${attachedImages.length > 0
                ? attachedImages.map(img => `<img src="${img.url}" alt="${escapeHtml(img.name)}" />`).join('')
                : '<div class="muted">No image attached. Upload photo(s) via + button to compare side-by-side.</div>'}
            </div>
          </div>
          <div class="ocr-panel">
            <div class="ocr-panel-title">
              <span>Panel 2: original_ocr_text (Immutable Raw)</span>
              <span class="pill pill-danger">[UNCLEAR]: ${unclearCount}</span>
            </div>
            <div class="ocr-raw-readonly">${draftOriginalOcrText ? highlightUnclearHtml(draftOriginalOcrText) : '<span class="muted">Run "File Read / OCR" to capture immutable raw OCR text.</span>'}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Step-by-Step Teaching Result</div>
        ${draftSteps.length === 0 ? `<div class="muted" style="margin-top:8px;">No teaching steps generated yet. Click "Selected step teach karein".</div>` : ''}
        ${renderDualFormatTeachingHtml({
          topic: ch.title,
          subject: ch.subjectName,
          sourceMode: activeSource,
          rawText: draftRawText,
          steps: draftSteps
        })}
      </div>
    `;
  }

  function renderPlusPickerModal() {
    if (!plusMenuOpen) return '';
    return `
      <div class="picker-backdrop" id="plusPickerBackdrop">
        <div class="picker-sheet">
          <div class="picker-handle"></div>
          <div class="card-header" style="margin-bottom:12px;">
            <div class="card-title" style="font-size:15px;">Select File / Media</div>
            <button type="button" class="icon-btn" id="btnClosePlusPicker">✕</button>
          </div>
          <div class="picker-grid">
            <button type="button" class="picker-tile" id="pickPhotosBtn">
              <span class="picker-icon">🖼️</span>
              <span>Photos</span>
              <span class="muted" style="font-size:10px;">Unlimited + Crop</span>
            </button>
            <button type="button" class="picker-tile" id="pickCameraBtn">
              <span class="picker-icon">📷</span>
              <span>Camera</span>
              <span class="muted" style="font-size:10px;">Capture + Crop</span>
            </button>
            <button type="button" class="picker-tile" id="pickPdfBtn">
              <span class="picker-icon">📄</span>
              <span>PDF</span>
              <span class="muted" style="font-size:10px;">Only 1 PDF</span>
            </button>
            <button type="button" class="picker-tile" id="pickTxtBtn">
              <span class="picker-icon">📝</span>
              <span>TXT</span>
              <span class="muted" style="font-size:10px;">Only 1 TXT</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderCropperModal() {
    if (!activeCropFile || !activeCropUrl) return '';
    const remaining = cropQueue.length;
    return `
      <div class="cropper-backdrop" id="cropperModal">
        <div class="cropper-header">
          <div>
            <strong style="font-size:15px;">Crop Image</strong>
            <span class="muted" style="margin-left:8px;">${escapeHtml(activeCropFile.name)}${remaining ? ` (+${remaining} more)` : ''}</span>
          </div>
          <button type="button" class="icon-btn" id="btnCancelCrop">Cancel</button>
        </div>
        <div class="cropper-stage">
          <div class="cropper-img-wrap" id="cropperImgWrap">
            <img src="${activeCropUrl}" id="cropperTargetImg" alt="Crop preview" />
            <div class="crop-box" id="cropBox" style="left:${cropRect.x}%; top:${cropRect.y}%; width:${cropRect.w}%; height:${cropRect.h}%;">
              <div class="crop-handle" id="cropResizeHandle"></div>
            </div>
          </div>
        </div>
        <div class="cropper-footer">
          <span class="muted" style="font-size:12px;">Box ko drag karke move karein ya corner dot se resize karein.</span>
          <div class="btn-row" style="margin-top:0;">
            <button type="button" class="btn btn-secondary btn-sm" id="btnUseFullImg">Use Full Image</button>
            <button type="button" class="btn btn-success" id="btnConfirmCrop">Confirm Crop & Attach</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderPhotoPreviewModal() {
    if (!previewPhotoItem) return '';
    return `
      <div class="cropper-backdrop" id="photoPreviewModal" style="z-index:96;">
        <div class="cropper-header">
          <div>
            <strong style="font-size:15px;">Photo Preview</strong>
            <span class="muted" style="margin-left:8px;">${escapeHtml(previewPhotoItem.name)}</span>
          </div>
          <button type="button" class="icon-btn" id="btnClosePhotoPreview">✕ Close</button>
        </div>
        <div class="cropper-stage">
          <img src="${previewPhotoItem.url}" alt="${escapeHtml(previewPhotoItem.name)}" style="max-width:100%; max-height:78vh; border-radius:10px; border:1px solid var(--border);" />
        </div>
      </div>
    `;
  }

  function renderChapterSavedView(ch, role) {
    const items = Array.isArray(ch.savedDetails) ? ch.savedDetails : [];
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Saved Chapter Details — ${escapeHtml(ch.title)}</div>
            <div class="muted">Click Open on any folder to view its saved lesson inside.</div>
          </div>
          <button class="btn btn-primary btn-sm" data-go-create-details="${ch.id}" data-role="${role}">+ Create New</button>
        </div>
        ${items.length === 0 ? `<div class="muted">No saved chapter details yet.</div>` : ''}
        ${items.map(item => `
          <div class="list-item">
            <div>
              <strong>${escapeHtml(item.folderName || 'Saved Folder')}</strong>
              <span class="pill pill-blue">${escapeHtml((item.sourceType || 'TEXT').toUpperCase())}</span>
              <div class="muted">Saved on ${escapeHtml(item.savedAt || '')} • Steps: ${(item.steps || []).length}</div>
            </div>
            <div class="btn-row" style="margin-top:0;">
              <button class="btn btn-primary btn-sm" data-open-saved-item="${ch.id}" data-item-id="${item.id}" data-role="${role}">Open</button>
              <button class="btn btn-danger btn-sm" data-del-saved-item="${ch.id}" data-item-id="${item.id}">Delete</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderChapterSavedItemView(ch, itemId, role) {
    const items = Array.isArray(ch.savedDetails) ? ch.savedDetails : [];
    const item = items.find(x => x.id === itemId);
    if (!item) {
      return `
        <div class="card">
          <div class="card-title">Saved Folder Not Found</div>
          <p class="muted" style="margin-top:6px;">This saved item may have been deleted.</p>
        </div>
      `;
    }
    const defaultType = item.answerType || 'step_by_step';
    const activeType = savedItemActiveType || defaultType;
    const answersByType = item.answersByType && typeof item.answersByType === 'object'
      ? item.answersByType
      : { [defaultType]: Array.isArray(item.steps) ? item.steps : [] };
    const cacheKey = item.rawText ? makeCacheKey(item.rawText, activeType, ch.title) : '';
    const cachedEntry = cacheKey && state.answerCache ? state.answerCache[cacheKey] : null;
    const steps = Array.isArray(answersByType[activeType])
      ? answersByType[activeType]
      : (cachedEntry && Array.isArray(cachedEntry.steps) ? cachedEntry.steps : []);
    const activeTypeObj = ANSWER_TYPES.find(t => t.key === activeType);
    const activeTypeLabel = activeType.startsWith('custom:')
      ? `Custom: ${activeType.slice(7)}`
      : (activeTypeObj ? activeTypeObj.label : activeType);
    const customKeys = Object.keys(answersByType).filter(k => k.startsWith('custom:') && Array.isArray(answersByType[k]) && answersByType[k].length > 0);

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">${escapeHtml(item.folderName || 'Saved Folder')}</div>
            <div class="muted">Chapter: ${escapeHtml(ch.title)} • Source: ${escapeHtml((item.sourceType || 'TEXT').toUpperCase())} • Saved: ${escapeHtml(item.savedAt || '')}</div>
          </div>
          <button class="btn btn-danger btn-sm" data-del-saved-item-and-back="${ch.id}" data-item-id="${item.id}">Delete</button>
        </div>
        ${item.fileName ? `<div class="muted" style="margin-bottom:8px;"><strong>Uploaded File:</strong> ${escapeHtml(item.fileName)}</div>` : ''}
        ${item.rawText ? (() => {
          const sourceBlocks = typeof parseSavedSourceBlocks === 'function'
            ? parseSavedSourceBlocks(item.rawText)
            : [{ index: 1, type: 'theory', itemNumber: 1, badge: 'Theory 1', title: 'Saved OCR / Source Text', content: item.rawText }];
          const theoryTotal = sourceBlocks.filter(b => b.type === 'theory').length;
          const questionTotal = sourceBlocks.filter(b => b.type === 'question').length;
          return `
            <div style="margin-top:10px;">
              <div class="card-header" style="margin-bottom:8px;">
                <strong>Saved OCR / Source Text (${sourceBlocks.length} Step Box${sourceBlocks.length > 1 ? 'es' : ''})</strong>
                <div class="btn-row" style="margin-top:0;">
                  ${theoryTotal > 0 ? `<span class="pill pill-green">Theory: ${theoryTotal}</span>` : ''}
                  ${questionTotal > 0 ? `<span class="pill pill-blue">Questions: ${questionTotal}</span>` : ''}
                </div>
              </div>
              ${sourceBlocks.map(blk => `
                <div class="step-box ${blk.type === 'question' ? 'step-box-question' : 'step-box-theory'}">
                  <div class="step-box-header">
                    <strong>${escapeHtml(blk.badge)}${blk.title && blk.title !== blk.badge ? ` — ${formatRichText(blk.title)}` : ''}</strong>
                    <span class="pill ${blk.type === 'question' ? 'pill-blue' : 'pill-green'}">${blk.type === 'question' ? 'QUESTION' : 'THEORY'}</span>
                  </div>
                  <div class="step-explanation">${formatRichText(blk.content)}</div>
                </div>
              `).join('')}
            </div>
          `;
        })() : ''}
      </div>

      <div class="card">
        <div class="card-title">Answer Types (Same Input — Zero Repeat Cost)</div>
        <div class="btn-row" style="margin-top:10px;">
          ${(ANSWER_TYPES.length ? ANSWER_TYPES : [{ key: 'step_by_step', label: 'Step-by-Step Teaching' }]).map(t => {
            const hasSaved = Array.isArray(answersByType[t.key]) && answersByType[t.key].length > 0;
            const isSelected = activeType === t.key;
            return `<button type="button" class="btn btn-sm ${isSelected ? 'btn-primary' : (hasSaved ? 'btn-success' : 'btn-secondary')}" data-saved-switch-type="${escapeHtml(t.key)}" data-ch-id="${ch.id}" data-item-id="${item.id}">${escapeHtml(t.label)}${hasSaved ? ' ✓' : ''}</button>`;
          }).join('')}
        </div>
        ${steps.length === 0 && item.rawText && !activeType.startsWith('custom:') ? `
          <div class="btn-row" style="margin-top:10px;">
            <button type="button" class="btn btn-primary" id="btnGenSavedType" data-ch-id="${ch.id}" data-item-id="${item.id}" data-answer-type="${escapeHtml(activeType)}" ${isGeneratingAI ? 'disabled' : ''}>
              ${isGeneratingAI ? 'Generating...' : `Generate ${escapeHtml(activeTypeLabel)}`}
            </button>
          </div>
        ` : ''}
        ${item.rawText ? `
          <div class="form-group" style="margin-top:12px; margin-bottom:6px;">
            <label>Manual / Custom Question (Jo aapko jaanna hai likhein)</label>
            <div class="password-row">
              <input type="text" id="savedCustomQuestionInput" value="${escapeHtml(savedCustomQuestion)}" placeholder="e.g. Ismein se important formulas ya points samjhao..." />
              <button type="button" class="btn btn-primary btn-sm" id="btnAskCustomSaved" data-ch-id="${ch.id}" data-item-id="${item.id}" ${isGeneratingAI ? 'disabled' : ''}>${isGeneratingAI ? 'Generating...' : 'Ask'}</button>
            </div>
          </div>
          ${customKeys.length ? `
            <div class="btn-row" style="margin-top:8px;">
              ${customKeys.map(ck => {
                const isSelected = activeType === ck;
                const shortLabel = ck.slice(7).length > 28 ? ck.slice(7, 35) + '...' : ck.slice(7);
                return `<button type="button" class="btn btn-sm ${isSelected ? 'btn-primary' : 'btn-success'}" data-saved-switch-type="${escapeHtml(ck)}" data-ch-id="${ch.id}" data-item-id="${item.id}">${escapeHtml(shortLabel)} ✓</button>`;
              }).join('')}
            </div>
          ` : ''}
        ` : ''}
      </div>

      <div class="card">
        <div class="card-title">${escapeHtml(activeTypeLabel)} (${steps.length})</div>
        ${steps.length === 0 ? `<div class="muted" style="margin-top:8px;">Is answer type ka result abhi generate nahi hua hai. Upar "Generate" dabayein.</div>` : ''}
        ${renderDualFormatTeachingHtml({
          topic: ch.title,
          subject: ch.subjectName,
          sourceMode: item.sourceType || 'text',
          rawText: item.rawText || '',
          steps
        })}
      </div>
    `;
  }

  function renderStudentDrawer(user) {
    return `
      <div class="drawer-backdrop ${drawerOpen ? 'open' : ''}" id="studentDrawerBackdrop">
        <div class="drawer-panel">
          <div class="card-header">
            <div class="card-title">Student Menu</div>
            <button class="icon-btn" id="btnCloseDrawer">✕</button>
          </div>
          <p class="muted" style="margin-bottom:12px;">Complete access for <strong>${escapeHtml(user.name)}</strong> only.</p>
          <div class="btn-row" style="flex-direction:column; align-items:stretch;">
            <button class="btn btn-secondary" id="drawerGoSubjects">My Subjects</button>
            <button class="btn btn-secondary" id="drawerGoDetails">Student Details (View / Edit / Delete)</button>
            <button class="btn btn-secondary" id="drawerGoSettings">Settings</button>
            <button class="btn btn-danger" id="drawerLogout">Logout</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderBreadcrumbs() {
    if (!roleNavStack.length) return '';
    return `
      <div class="breadcrumb-bar">
        ${roleNavStack.map((item, idx) => {
          const isLast = idx === roleNavStack.length - 1;
          return `
            <button type="button" class="crumb-btn ${isLast ? 'active' : ''}" data-crumb="${idx}">${escapeHtml(item.label)}</button>
            ${!isLast ? '<span>›</span>' : ''}
          `;
        }).join('')}
      </div>
    `;
  }

  function render() {
    const appEl = document.getElementById('app');
    if (!appEl) return;
    try {

    const user = getCurrentUser();
    if (!user) {
      appEl.innerHTML = `<div class="app-shell">${renderAuthView()}</div>`;
      bindAuthEvents();
      return;
    }

    const isStudent = user.role === 'student';
    const canGoBack = roleNavStack.length > 1;
    let bodyHtml = '';

    if (user.role === 'admin') bodyHtml = renderAdminDashboard(user);
    else if (user.role === 'manager') bodyHtml = renderManagerDashboard(user);
    else if (user.role === 'staff') bodyHtml = renderStaffDashboard(user);
    else if (user.role === 'student') bodyHtml = renderStudentDashboard(user);
    else if (user.role === 'teacher') bodyHtml = renderTeacherDashboard(user);

    const activeCrumb = roleNavStack[roleNavStack.length - 1];
    appEl.innerHTML = `
      <div class="app-shell">
        ${renderTopbar(activeCrumb ? activeCrumb.label : 'Dashboard', isStudent, canGoBack)}
        <div class="container">
          ${renderFlash()}
          ${renderBreadcrumbs()}
          ${bodyHtml}
        </div>
        ${isStudent ? renderStudentDrawer(user) : ''}
        ${renderPlusPickerModal()}
        ${renderCropperModal()}
        ${renderPhotoPreviewModal()}
      </div>
    `;

      bindDashboardEvents(user);
      typesetMathIfAvailable(appEl);
    } catch (err) {
      console.error('Render error:', err);
      appEl.innerHTML = `<div class="app-shell"><div class="container"><div class="banner banner-err"><strong>UI Render Error:</strong> ${escapeHtml(err && err.message ? err.message : String(err))}</div></div></div>`;
    }
  }

  function bindPasswordToggles() {
    document.querySelectorAll('[data-toggle-pass]').forEach(btn => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.getAttribute('data-toggle-pass'));
        if (!input) return;
        input.type = input.type === 'password' ? 'text' : 'password';
        btn.textContent = input.type === 'password' ? 'Show' : 'Hide';
      });
    });
  }

  function bindAuthEvents() {
    bindPasswordToggles();

    const goSetupBtn = document.getElementById('btnGoAdminSetup');
    if (goSetupBtn) {
      goSetupBtn.addEventListener('click', () => {
        authScreen = 'admin_setup';
        render();
      });
    }

    const backToLoginFromSetup = document.getElementById('btnBackToLoginFromSetup');
    if (backToLoginFromSetup) {
      backToLoginFromSetup.addEventListener('click', () => {
        authScreen = 'login';
        render();
      });
    }

    const adminSetupForm = document.getElementById('adminSetupForm');
    if (adminSetupForm) {
      adminSetupForm.addEventListener('submit', e => {
        e.preventDefault();
        const setupSecret = document.getElementById('setupSecretInput').value.trim();
        const name = document.getElementById('adminName').value.trim();
        const userId = document.getElementById('adminUserId').value.trim();
        const email = document.getElementById('adminEmail').value.trim().toLowerCase();
        const mobile = document.getElementById('adminMobile').value.trim();
        const password = document.getElementById('adminPass').value;
        const confirmPassword = document.getElementById('adminPassConfirm').value;
        const recoveryPin = document.getElementById('adminRecoveryPin').value.trim();

        if (setupSecret !== state.setupKey) {
          setFlash('Invalid Setup Secret Key. Use MASTER-SETUP-2026.', 'err');
          render();
          return;
        }
        if (password !== confirmPassword) {
          setFlash('Password and Confirm Password do not match.', 'err');
          render();
          return;
        }

        pendingAdminDraft = { setupSecret, name, userId, email, mobile, password, confirmPassword, recoveryPin };
        authScreen = 'admin_review';
        render();
      });
    }

    const btnEditAdminDraft = document.getElementById('btnEditAdminDraft');
    if (btnEditAdminDraft) {
      btnEditAdminDraft.addEventListener('click', () => {
        authScreen = 'admin_setup';
        render();
      });
    }

    const btnConfirmCreateAdmin = document.getElementById('btnConfirmCreateAdmin');
    if (btnConfirmCreateAdmin && pendingAdminDraft) {
      btnConfirmCreateAdmin.addEventListener('click', () => {
        const d = pendingAdminDraft;
        const adminUser = {
          id: uid('adm'),
          role: 'admin',
          name: d.name,
          userId: d.userId,
          email: d.email,
          mobile: d.mobile,
          password: d.password,
          recoveryPin: d.recoveryPin,
          status: 'active',
          createdAt: formatDateNow()
        };
        const nextUsers = state.users.filter(u => u.role !== 'admin');
        nextUsers.push(adminUser);
        persist({
          ...state,
          adminInitialized: true,
          users: nextUsers
        });
        pendingAdminDraft = null;
        authScreen = 'login';
        setFlash('First-time Admin account created and setup locked.', 'ok');
        openRoleDashboard(adminUser);
      });
    }

    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', e => {
        e.preventDefault();
        const identifier = document.getElementById('loginIdentifier').value.trim().toLowerCase();
        const pass = document.getElementById('loginPassword').value;

        const found = state.users.find(u => {
          if (u.status === 'archived') return false;
          const matchId =
            (u.userId || '').toLowerCase() === identifier ||
            (u.email || '').toLowerCase() === identifier ||
            (u.mobile || '').toLowerCase() === identifier;
          return matchId && u.password === pass;
        });

        if (!found) {
          setFlash('Invalid credentials or account not active.', 'err');
          render();
          return;
        }
        openRoleDashboard(found);
      });
    }

    const btnOpenRoleChoice = document.getElementById('btnOpenRoleChoice');
    if (btnOpenRoleChoice) {
      btnOpenRoleChoice.addEventListener('click', () => {
        authScreen = 'role_choice';
        render();
      });
    }

    const chooseTeacher = document.getElementById('chooseRoleTeacher');
    if (chooseTeacher) {
      chooseTeacher.addEventListener('click', () => {
        pendingSignupRole = 'teacher';
        authScreen = 'signup';
        render();
      });
    }

    const chooseStudent = document.getElementById('chooseRoleStudent');
    if (chooseStudent) {
      chooseStudent.addEventListener('click', () => {
        pendingSignupRole = 'student';
        authScreen = 'signup';
        render();
      });
    }

    const btnBackToRoleChoice = document.getElementById('btnBackToRoleChoice');
    if (btnBackToRoleChoice) {
      btnBackToRoleChoice.addEventListener('click', () => {
        authScreen = 'role_choice';
        render();
      });
    }

    const btnBackToLogin = document.getElementById('btnBackToLogin');
    if (btnBackToLogin) {
      btnBackToLogin.addEventListener('click', () => {
        authScreen = 'login';
        render();
      });
    }

    const signupForm = document.getElementById('signupForm');
    if (signupForm) {
      signupForm.addEventListener('submit', e => {
        e.preventDefault();
        const name = document.getElementById('suName').value.trim();
        const userId = document.getElementById('suUserId').value.trim();
        const email = document.getElementById('suEmail').value.trim().toLowerCase();
        const mobile = document.getElementById('suMobile').value.trim();
        const password = document.getElementById('suPass').value;

        const duplicate = state.users.some(
          u => (u.email || '').toLowerCase() === email || (u.userId || '').toLowerCase() === userId.toLowerCase()
        );
        if (duplicate) {
          setFlash('Email or User ID already exists.', 'err');
          render();
          return;
        }

        const newUser = {
          id: uid(pendingSignupRole === 'teacher' ? 'tch' : 'stu'),
          role: pendingSignupRole || 'student',
          name,
          userId,
          email,
          mobile,
          password,
          profileCompleted: false,
          subjects: pendingSignupRole === 'student' ? ['Mathematics', 'Science'] : [],
          boards: pendingSignupRole === 'teacher' ? ['CBSE'] : [],
          institutes: pendingSignupRole === 'teacher' ? ['Main Institute'] : [],
          classes: pendingSignupRole === 'teacher' ? ['Class 10'] : [],
          status: 'active',
          createdAt: formatDateNow()
        };

        persist({
          ...state,
          users: [...state.users, newUser]
        });
        pendingSignupRole = null;
        authScreen = 'login';
        setFlash('Account created! Please complete your profile details.', 'ok');
        openRoleDashboard(newUser);
      });
    }

    const btnOpenForgot = document.getElementById('btnOpenForgot');
    if (btnOpenForgot) {
      btnOpenForgot.addEventListener('click', () => {
        authScreen = 'forgot';
        render();
      });
    }

    const forgotForm = document.getElementById('forgotForm');
    if (forgotForm) {
      forgotForm.addEventListener('submit', e => {
        e.preventDefault();
        const identifier = document.getElementById('fpIdentifier').value.trim().toLowerCase();
        const verifyVal = document.getElementById('fpVerify').value.trim();
        const newPass = document.getElementById('fpNewPass').value;

        const idx = state.users.findIndex(u => {
          const matchUser =
            (u.email || '').toLowerCase() === identifier ||
            (u.userId || '').toLowerCase() === identifier;
          const matchVerify =
            (u.mobile || '') === verifyVal ||
            (u.role === 'admin' && (u.recoveryPin || '') === verifyVal);
          return matchUser && matchVerify;
        });

        if (idx === -1) {
          setFlash('Verification failed. Check Email/User ID and Mobile or Admin Recovery Pin.', 'err');
          render();
          return;
        }

        const updatedUsers = [...state.users];
        updatedUsers[idx] = { ...updatedUsers[idx], password: newPass };
        persist({ ...state, users: updatedUsers });
        authScreen = 'login';
        setFlash('Password updated successfully. Sign in with your new password.', 'ok');
        render();
      });
    }

    const resetSetupForm = document.getElementById('resetSetupForm');
    if (resetSetupForm) {
      resetSetupForm.addEventListener('submit', e => {
        e.preventDefault();
        const key = document.getElementById('resetKeyInput').value.trim();
        if (key !== state.setupKey) {
          setFlash('Invalid Setup Secret Key. Setup reset denied.', 'err');
          render();
          return;
        }
        persist({
          ...state,
          adminInitialized: false
        });
        pendingAdminDraft = null;
        authScreen = 'admin_setup';
        setFlash('Initial Admin Setup unlocked with Setup Secret Key.', 'ok');
        render();
      });
    }
  }

  function bindCropperEvents() {
    const wrap = document.getElementById('cropperImgWrap');
    const box = document.getElementById('cropBox');
    const handle = document.getElementById('cropResizeHandle');
    const imgEl = document.getElementById('cropperTargetImg');
    if (!wrap || !box || !handle || !imgEl) return;

    let mode = null;
    let startX = 0;
    let startY = 0;
    let startRect = { ...cropRect };

    function getClientXY(ev) {
      if (ev.touches && ev.touches[0]) {
        return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
      }
      return { x: ev.clientX, y: ev.clientY };
    }

    function onStart(ev, nextMode) {
      ev.preventDefault();
      ev.stopPropagation();
      mode = nextMode;
      const pt = getClientXY(ev);
      startX = pt.x;
      startY = pt.y;
      startRect = { ...cropRect };
    }

    function onMove(ev) {
      if (!mode) return;
      const rect = wrap.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const pt = getClientXY(ev);
      const dxPct = ((pt.x - startX) / rect.width) * 100;
      const dyPct = ((pt.y - startY) / rect.height) * 100;

      if (mode === 'move') {
        cropRect.x = Math.max(0, Math.min(100 - startRect.w, startRect.x + dxPct));
        cropRect.y = Math.max(0, Math.min(100 - startRect.h, startRect.y + dyPct));
      } else if (mode === 'resize') {
        cropRect.w = Math.max(15, Math.min(100 - startRect.x, startRect.w + dxPct));
        cropRect.h = Math.max(15, Math.min(100 - startRect.y, startRect.h + dyPct));
      }

      box.style.left = `${cropRect.x}%`;
      box.style.top = `${cropRect.y}%`;
      box.style.width = `${cropRect.w}%`;
      box.style.height = `${cropRect.h}%`;
    }

    function onEnd() {
      mode = null;
    }

    box.addEventListener('mousedown', e => onStart(e, 'move'));
    box.addEventListener('touchstart', e => onStart(e, 'move'), { passive: false });
    handle.addEventListener('mousedown', e => onStart(e, 'resize'));
    handle.addEventListener('touchstart', e => onStart(e, 'resize'), { passive: false });

    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchend', onEnd);

    const btnCancel = document.getElementById('btnCancelCrop');
    if (btnCancel) {
      btnCancel.addEventListener('click', () => {
        if (activeCropUrl) URL.revokeObjectURL(activeCropUrl);
        activeCropFile = null;
        activeCropUrl = '';
        cropQueue = [];
        render();
      });
    }

    const btnUseFull = document.getElementById('btnUseFullImg');
    if (btnUseFull) {
      btnUseFull.addEventListener('click', () => {
        const url = URL.createObjectURL(activeCropFile);
        attachedImages.push({
          id: uid('img'),
          file: activeCropFile,
          url,
          name: activeCropFile.name
        });
        draftSourceType = 'image';
        draftFileName = attachedImages.map(i => i.name).join(', ');
        if (activeCropUrl) URL.revokeObjectURL(activeCropUrl);
        activeCropFile = null;
        activeCropUrl = '';
        startNextCropIfAny();
        render();
        if (!activeCropFile && cropQueue.length === 0) {
          updateOcrStatusUI(`${attachedImages.length} file(s) attached. Photo par click karke preview dekhein, phir "File Read / OCR" button dabayein.`);
        }
      });
    }

    const btnConfirm = document.getElementById('btnConfirmCrop');
    if (btnConfirm) {
      btnConfirm.addEventListener('click', () => {
        const natW = imgEl.naturalWidth || imgEl.width;
        const natH = imgEl.naturalHeight || imgEl.height;
        const sx = Math.round((cropRect.x / 100) * natW);
        const sy = Math.round((cropRect.y / 100) * natH);
        const sw = Math.max(10, Math.round((cropRect.w / 100) * natW));
        const sh = Math.max(10, Math.round((cropRect.h / 100) * natH));

        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, sw, sh);

        canvas.toBlob(blob => {
          const croppedFile = blob
            ? new File([blob], `cropped_${activeCropFile.name.replace(/\.[^.]+$/, '')}.png`, { type: 'image/png' })
            : activeCropFile;
          const url = URL.createObjectURL(croppedFile);
          attachedImages.push({
            id: uid('img'),
            file: croppedFile,
            url,
            name: croppedFile.name
          });
          draftSourceType = 'image';
          draftFileName = attachedImages.map(i => i.name).join(', ');
          if (activeCropUrl) URL.revokeObjectURL(activeCropUrl);
          activeCropFile = null;
          activeCropUrl = '';
          startNextCropIfAny();
          render();
          if (!activeCropFile && cropQueue.length === 0) {
            updateOcrStatusUI(`${attachedImages.length} file(s) attached. Photo par click karke preview dekhein, phir "File Read / OCR" button dabayein.`);
          }
        }, 'image/png');
      });
    }
  }

  function bindDashboardEvents(user) {
    const btnBack = document.getElementById('btnTopBack');
    if (btnBack) btnBack.addEventListener('click', popView);

    const btnLogout = document.getElementById('btnLogout');
    if (btnLogout) btnLogout.addEventListener('click', logout);

    document.querySelectorAll('[data-crumb]').forEach(btn => {
      btn.addEventListener('click', () => jumpToCrumb(Number(btn.getAttribute('data-crumb'))));
    });

    const btnOpenDrawer = document.getElementById('btnOpenDrawer');
    if (btnOpenDrawer) {
      btnOpenDrawer.addEventListener('click', () => {
        drawerOpen = true;
        render();
      });
    }
    const btnCloseDrawer = document.getElementById('btnCloseDrawer');
    if (btnCloseDrawer) {
      btnCloseDrawer.addEventListener('click', () => {
        drawerOpen = false;
        render();
      });
    }
    const drawerBackdrop = document.getElementById('studentDrawerBackdrop');
    if (drawerBackdrop) {
      drawerBackdrop.addEventListener('click', e => {
        if (e.target === drawerBackdrop) {
          drawerOpen = false;
          render();
        }
      });
    }
    const drawerGoSubjects = document.getElementById('drawerGoSubjects');
    if (drawerGoSubjects) {
      drawerGoSubjects.addEventListener('click', () => {
        drawerOpen = false;
        roleNavStack = [{ id: 'student_subjects', label: 'My Subjects' }];
        render();
      });
    }
    const drawerGoDetails = document.getElementById('drawerGoDetails');
    if (drawerGoDetails) {
      drawerGoDetails.addEventListener('click', () => {
        drawerOpen = false;
        pushView('student_drawer_profile', 'Student Details');
      });
    }
    const drawerGoSettings = document.getElementById('drawerGoSettings');
    if (drawerGoSettings) {
      drawerGoSettings.addEventListener('click', () => {
        drawerOpen = false;
        pushView('student_settings', 'Settings');
      });
    }
    const drawerLogout = document.getElementById('drawerLogout');
    if (drawerLogout) drawerLogout.addEventListener('click', logout);

    document.querySelectorAll('[data-admin-go]').forEach(btn => {
      btn.addEventListener('click', () => {
        const dest = btn.getAttribute('data-admin-go');
        const targetRole = btn.getAttribute('data-target-role');
        if (dest === 'admin_countries') {
          pushView('admin_countries', targetRole === 'student' ? 'Countries (Students)' : 'Countries (Teachers)', { targetRole });
        } else if (dest === 'admin_managers') {
          pushView('admin_managers', 'Total Manager');
        } else if (dest === 'admin_staff') {
          pushView('admin_staff', 'Total Staff');
        }
      });
    });

    document.querySelectorAll('[data-admin-country]').forEach(btn => {
      btn.addEventListener('click', () => {
        const country = btn.getAttribute('data-admin-country');
        const targetRole = btn.getAttribute('data-target-role');
        pushView('admin_states', `${country} States`, { country, targetRole });
      });
    });

    document.querySelectorAll('[data-admin-state]').forEach(btn => {
      btn.addEventListener('click', () => {
        const stateName = btn.getAttribute('data-admin-state');
        const country = btn.getAttribute('data-country');
        const targetRole = btn.getAttribute('data-target-role');
        pushView('admin_bucket_choice', `${stateName} List Type`, { country, stateName, targetRole });
      });
    });

    document.querySelectorAll('[data-admin-bucket]').forEach(btn => {
      btn.addEventListener('click', () => {
        const bucket = btn.getAttribute('data-admin-bucket');
        const country = btn.getAttribute('data-country');
        const stateName = btn.getAttribute('data-state');
        const targetRole = btn.getAttribute('data-target-role');
        pushView('admin_user_list', `${bucket === 'new' ? 'New' : 'Old'} ${targetRole}s`, { bucket, country, stateName, targetRole });
      });
    });

    document.querySelectorAll('[data-assign-modal]').forEach(btn => {
      btn.addEventListener('click', () => {
        managerSearchQuery = '';
        pushView('admin_assign_controller', 'Given Access Controller', {
          targetUserId: btn.getAttribute('data-assign-modal'),
          targetRole: btn.getAttribute('data-target-role')
        });
      });
    });

    const mgrSearchInput = document.getElementById('managerSearchInput');
    if (mgrSearchInput) {
      mgrSearchInput.addEventListener('input', e => {
        managerSearchQuery = e.target.value;
        render();
        const el = document.getElementById('managerSearchInput');
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      });
    }

    document.querySelectorAll('[data-confirm-assign]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetUserId = btn.getAttribute('data-confirm-assign');
        const managerId = btn.getAttribute('data-manager-id');
        const targetRole = btn.getAttribute('data-target-role');
        const nextAssignments = {
          ...state.assignments,
          studentToManager: { ...state.assignments.studentToManager },
          teacherToManager: { ...state.assignments.teacherToManager }
        };
        if (targetRole === 'student') nextAssignments.studentToManager[targetUserId] = managerId;
        else nextAssignments.teacherToManager[targetUserId] = managerId;

        persist({ ...state, assignments: nextAssignments });
        setFlash('Assigned to Manager and moved to Old list.', 'ok');
        popView();
      });
    });

    const btnGoAddManager = document.getElementById('btnGoAddManager');
    if (btnGoAddManager) {
      btnGoAddManager.addEventListener('click', () => pushView('admin_add_manager', 'Add Manager'));
    }

    const addManagerForm = document.getElementById('addManagerForm');
    if (addManagerForm) {
      addManagerForm.addEventListener('submit', e => {
        e.preventDefault();
        const perms = Array.from(document.querySelectorAll('input[name="mgrPerm"]:checked')).map(i => i.value);
        const newMgr = {
          id: uid('mgr'),
          role: 'manager',
          name: document.getElementById('mgrName').value.trim(),
          userId: document.getElementById('mgrUserId').value.trim(),
          email: document.getElementById('mgrEmail').value.trim().toLowerCase(),
          mobile: document.getElementById('mgrMobile').value.trim(),
          password: document.getElementById('mgrPass').value,
          note: document.getElementById('mgrNote').value.trim(),
          permissions: perms,
          status: 'active',
          createdAt: formatDateNow()
        };
        persist({ ...state, users: [...state.users, newMgr] });
        setFlash('Manager created.', 'ok');
        popView();
      });
    }

    document.querySelectorAll('[data-manager-perms]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('admin_manager_perms', 'Manager Access', { managerId: btn.getAttribute('data-manager-perms') });
      });
    });

    const saveMgrPermsForm = document.getElementById('saveManagerPermsForm');
    if (saveMgrPermsForm) {
      saveMgrPermsForm.addEventListener('submit', e => {
        e.preventDefault();
        const managerId = saveMgrPermsForm.getAttribute('data-manager-id');
        const chosen = Array.from(document.querySelectorAll('input[name="mp"]:checked')).map(i => i.value);
        const nextUsers = state.users.map(u => {
          if (u.id !== managerId) return u;
          const nextStaffUsers = state.users.map(s => {
            if (s.role === 'staff' && s.managerId === managerId) {
              return { ...s, permissions: (s.permissions || []).filter(p => chosen.includes(p)) };
            }
            return s;
          });
          return { ...u, permissions: chosen, _subUpdate: nextStaffUsers };
        });
        const flattened = nextUsers.map(u => {
          const copy = { ...u };
          delete copy._subUpdate;
          return copy;
        });
        const mgrObj = nextUsers.find(u => u.id === managerId);
        const finalUsers = mgrObj && mgrObj._subUpdate ? mgrObj._subUpdate.map(x => x.id === managerId ? { ...x, permissions: chosen } : x) : flattened;
        persist({ ...state, users: finalUsers });
        setFlash('Manager permissions updated (and cascaded to staff ceiling).', 'ok');
        popView();
      });
    }

    document.querySelectorAll('[data-manager-staff]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('admin_manager_staff', 'Manager Staff', { managerId: btn.getAttribute('data-manager-staff') });
      });
    });

    const btnGoAdminAddStaff = document.getElementById('btnGoAdminAddStaff');
    if (btnGoAdminAddStaff) {
      btnGoAdminAddStaff.addEventListener('click', () => pushView('admin_add_staff', 'Add Staff'));
    }

    const adminCreateStaffForm = document.getElementById('adminCreateStaffForm');
    if (adminCreateStaffForm) {
      adminCreateStaffForm.addEventListener('submit', e => {
        e.preventDefault();
        const managerId = document.getElementById('admStaffMgr').value;
        if (!managerId) {
          setFlash('Manager is required to add Staff.', 'err');
          render();
          return;
        }
        const mgr = state.users.find(m => m.id === managerId);
        const newStaff = {
          id: uid('stf'),
          role: 'staff',
          managerId,
          name: document.getElementById('admStaffName').value.trim(),
          userId: document.getElementById('admStaffUserId').value.trim(),
          email: document.getElementById('admStaffEmail').value.trim().toLowerCase(),
          mobile: document.getElementById('admStaffMobile').value.trim(),
          password: document.getElementById('admStaffPass').value,
          permissions: mgr ? getManagerPermissions(mgr) : [],
          status: 'active',
          createdAt: formatDateNow()
        };
        persist({ ...state, users: [...state.users, newStaff] });
        setFlash('Staff created under Manager.', 'ok');
        popView();
      });
    }

    document.querySelectorAll('[data-staff-students]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('admin_staff_students', 'Staff Students', { staffId: btn.getAttribute('data-staff-students') });
      });
    });

    document.querySelectorAll('[data-open-student-profile]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('admin_student_profile', 'Student Profile', { studentId: btn.getAttribute('data-open-student-profile') });
      });
    });

    document.querySelectorAll('[data-edit-user]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('admin_edit_user', 'Edit User & Password', { targetUserId: btn.getAttribute('data-edit-user') });
      });
    });

    const adminEditUserForm = document.getElementById('adminEditUserForm');
    if (adminEditUserForm) {
      adminEditUserForm.addEventListener('submit', e => {
        e.preventDefault();
        const targetId = adminEditUserForm.getAttribute('data-target-id');
        const newPass = document.getElementById('euPassword').value;
        const nextUsers = state.users.map(u => {
          if (u.id !== targetId) return u;
          return {
            ...u,
            name: document.getElementById('euName').value.trim(),
            userId: document.getElementById('euUserId').value.trim(),
            email: document.getElementById('euEmail').value.trim().toLowerCase(),
            mobile: document.getElementById('euMobile').value.trim(),
            country: document.getElementById('euCountry').value.trim(),
            state: document.getElementById('euState').value.trim(),
            status: document.getElementById('euStatus').value,
            password: newPass ? newPass : u.password
          };
        });
        persist({ ...state, users: nextUsers });
        setFlash('User details and/or password updated.', 'ok');
        popView();
      });
    }

    document.querySelectorAll('[data-archive-user]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-archive-user');
        const nextUsers = state.users.map(u => u.id === targetId ? { ...u, status: 'archived' } : u);
        persist({ ...state, users: nextUsers });
        setFlash('Record archived cleanly.', 'ok');
        render();
      });
    });

    document.querySelectorAll('[data-mgr-go]').forEach(btn => {
      btn.addEventListener('click', () => {
        const dest = btn.getAttribute('data-mgr-go');
        const targetRole = btn.getAttribute('data-target-role');
        if (dest === 'mgr_geo_countries') {
          pushView('mgr_geo_countries', targetRole === 'student' ? 'Countries (Students)' : 'Countries (Teachers)', { targetRole });
        } else if (dest === 'mgr_staff') {
          pushView('mgr_staff', 'Total Staff');
        }
      });
    });

    document.querySelectorAll('[data-mgr-country]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('mgr_geo_states', `${btn.getAttribute('data-mgr-country')} States`, {
          country: btn.getAttribute('data-mgr-country'),
          targetRole: btn.getAttribute('data-target-role')
        });
      });
    });

    document.querySelectorAll('[data-mgr-state-users]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('mgr_geo_users', `${btn.getAttribute('data-mgr-state-users')} List`, {
          stateName: btn.getAttribute('data-mgr-state-users'),
          country: btn.getAttribute('data-country'),
          targetRole: btn.getAttribute('data-target-role')
        });
      });
    });

    document.querySelectorAll('.mgr-assign-student-staff').forEach(sel => {
      sel.addEventListener('change', () => {
        const studentId = sel.getAttribute('data-student-id');
        const staffId = sel.value;
        const nextMap = { ...state.assignments.studentToStaff };
        if (staffId) nextMap[studentId] = staffId;
        else delete nextMap[studentId];
        persist({
          ...state,
          assignments: { ...state.assignments, studentToStaff: nextMap }
        });
        setFlash('Student staff assignment updated.', 'ok');
        render();
      });
    });

    const btnMgrGoAddStaff = document.getElementById('btnMgrGoAddStaff');
    if (btnMgrGoAddStaff) {
      btnMgrGoAddStaff.addEventListener('click', () => pushView('mgr_add_staff', 'Add Staff'));
    }

    const mgrAddStaffForm = document.getElementById('mgrAddStaffForm');
    if (mgrAddStaffForm) {
      mgrAddStaffForm.addEventListener('submit', e => {
        e.preventDefault();
        const mgrPerms = new Set(getManagerPermissions(user));
        const chosenPerms = Array.from(document.querySelectorAll('input[name="msPerm"]:checked'))
          .map(i => i.value)
          .filter(k => mgrPerms.has(k));

        const newStaff = {
          id: uid('stf'),
          role: 'staff',
          managerId: user.id,
          name: document.getElementById('msName').value.trim(),
          userId: document.getElementById('msUserId').value.trim(),
          email: document.getElementById('msEmail').value.trim().toLowerCase(),
          mobile: document.getElementById('msMobile').value.trim(),
          designation: document.getElementById('msDesignation').value.trim(),
          city: document.getElementById('msCity').value.trim(),
          password: null,
          permissions: chosenPerms,
          status: 'active',
          createdAt: formatDateNow()
        };
        persist({ ...state, users: [...state.users, newStaff] });
        setFlash('Staff added under your profile. Admin will create/set password.', 'ok');
        popView();
      });
    }

    document.querySelectorAll('[data-mgr-staff-access]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('mgr_staff_access', 'Staff Access', { staffId: btn.getAttribute('data-mgr-staff-access') });
      });
    });

    const mgrSaveStaffPermsForm = document.getElementById('mgrSaveStaffPermsForm');
    if (mgrSaveStaffPermsForm) {
      mgrSaveStaffPermsForm.addEventListener('submit', e => {
        e.preventDefault();
        const staffId = mgrSaveStaffPermsForm.getAttribute('data-staff-id');
        const mgrPerms = new Set(getManagerPermissions(user));
        const chosen = Array.from(document.querySelectorAll('input[name="sp"]:checked'))
          .map(i => i.value)
          .filter(k => mgrPerms.has(k));
        const nextUsers = state.users.map(u => u.id === staffId ? { ...u, permissions: chosen } : u);
        persist({ ...state, users: nextUsers });
        setFlash('Staff access updated within your permission ceiling.', 'ok');
        popView();
      });
    }

    document.querySelectorAll('[data-mgr-staff-students]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('mgr_staff_students', 'Staff Students', { staffId: btn.getAttribute('data-mgr-staff-students') });
      });
    });

    document.querySelectorAll('[data-mgr-open-student]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('mgr_student_profile', 'Student Profile', { studentId: btn.getAttribute('data-mgr-open-student') });
      });
    });

    document.querySelectorAll('[data-stf-go]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetRole = btn.getAttribute('data-target-role');
        pushView('stf_geo_countries', targetRole === 'student' ? 'Countries (Students)' : 'Countries (Teachers)', { targetRole });
      });
    });

    document.querySelectorAll('[data-stf-country]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('stf_geo_states', `${btn.getAttribute('data-stf-country')} States`, {
          country: btn.getAttribute('data-stf-country'),
          targetRole: btn.getAttribute('data-target-role')
        });
      });
    });

    document.querySelectorAll('[data-stf-state-users]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('stf_geo_users', `${btn.getAttribute('data-stf-state-users')} Profiles`, {
          stateName: btn.getAttribute('data-stf-state-users'),
          country: btn.getAttribute('data-country'),
          targetRole: btn.getAttribute('data-target-role')
        });
      });
    });

    document.querySelectorAll('[data-stf-open-user]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('stf_user_detail', 'Profile Details', { targetUserId: btn.getAttribute('data-stf-open-user') });
      });
    });

    const studentProfileForm = document.getElementById('studentProfileForm');
    if (studentProfileForm) {
      studentProfileForm.addEventListener('submit', e => {
        e.preventDefault();
        const mode = studentProfileForm.getAttribute('data-mode');
        const nextUsers = state.users.map(u => {
          if (u.id !== user.id) return u;
          return {
            ...u,
            name: document.getElementById('stName').value.trim(),
            dob: document.getElementById('stDob').value,
            email: document.getElementById('stEmail').value.trim().toLowerCase(),
            country: document.getElementById('stCountry').value.trim(),
            state: document.getElementById('stState').value.trim(),
            mobile: document.getElementById('stMobile').value.trim(),
            institute: document.getElementById('stInstitute').value.trim(),
            board: document.getElementById('stBoard').value.trim(),
            className: document.getElementById('stClass').value.trim(),
            profileCompleted: true
          };
        });
        persist({ ...state, users: nextUsers });
        setFlash('Student profile saved.', 'ok');
        if (mode === 'student_form') {
          roleNavStack = [{ id: 'student_subjects', label: 'My Subjects' }];
          render();
        } else {
          popView();
        }
      });
    }

    const btnStudentEditDetails = document.getElementById('btnStudentEditDetails');
    if (btnStudentEditDetails) {
      btnStudentEditDetails.addEventListener('click', () => {
        pushView('student_edit_profile', 'Edit Student Details');
      });
    }

    const btnStudentDeleteDetails = document.getElementById('btnStudentDeleteDetails');
    if (btnStudentDeleteDetails) {
      btnStudentDeleteDetails.addEventListener('click', () => {
        const nextUsers = state.users.map(u => u.id === user.id ? { ...u, status: 'archived' } : u);
        persist({ ...state, users: nextUsers });
        setFlash('Student profile archived/deleted cleanly.', 'info');
        logout();
      });
    }

    const btnStudentAddSubject = document.getElementById('btnStudentAddSubject');
    if (btnStudentAddSubject) {
      btnStudentAddSubject.addEventListener('click', () => {
        const subName = prompt('Enter new subject name:');
        if (!subName || !subName.trim()) return;
        const clean = subName.trim();
        const nextUsers = state.users.map(u => u.id === user.id ? { ...u, subjects: [...getStudentSubjects(u), clean] } : u);
        persist({ ...state, users: nextUsers });
        setFlash(`Added subject "${clean}".`, 'ok');
        render();
      });
    }

    document.querySelectorAll('[data-st-sub-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-st-sub-edit'));
        const subs = [...getStudentSubjects(user)];
        const updated = prompt('Edit subject name:', subs[idx]);
        if (!updated || !updated.trim()) return;
        subs[idx] = updated.trim();
        const nextUsers = state.users.map(u => u.id === user.id ? { ...u, subjects: subs } : u);
        persist({ ...state, users: nextUsers });
        render();
      });
    });

    document.querySelectorAll('[data-st-sub-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-st-sub-del'));
        const subs = getStudentSubjects(user).filter((_, i) => i !== idx);
        const nextUsers = state.users.map(u => u.id === user.id ? { ...u, subjects: subs } : u);
        persist({ ...state, users: nextUsers });
        render();
      });
    });

    document.querySelectorAll('[data-st-open-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sub = btn.getAttribute('data-st-open-sub');
        pushView('student_chapters', `${sub} Chapters`, { subjectName: sub });
      });
    });

    const btnStudentAddChapter = document.getElementById('btnStudentAddChapter');
    if (btnStudentAddChapter) {
      btnStudentAddChapter.addEventListener('click', () => {
        const subjectName = btnStudentAddChapter.getAttribute('data-subject');
        const title = prompt('Enter chapter name:');
        if (!title || !title.trim()) return;
        const newCh = {
          id: uid('ch'),
          ownerId: user.id,
          ownerRole: 'student',
          subjectName,
          title: title.trim(),
          sharedToStudents: false,
          savedDetails: []
        };
        persist({ ...state, chapters: [...state.chapters, newCh] });
        setFlash('Chapter added.', 'ok');
        render();
      });
    }

    const teacherProfileForm = document.getElementById('teacherProfileForm');
    if (teacherProfileForm) {
      teacherProfileForm.addEventListener('submit', e => {
        e.preventDefault();
        const splitComma = id => document.getElementById(id).value.split(',').map(s => s.trim()).filter(Boolean);
        const nextUsers = state.users.map(u => {
          if (u.id !== user.id) return u;
          return {
            ...u,
            name: document.getElementById('tcName').value.trim(),
            dob: document.getElementById('tcDob').value,
            email: document.getElementById('tcEmail').value.trim().toLowerCase(),
            country: document.getElementById('tcCountry').value.trim(),
            state: document.getElementById('tcState').value.trim(),
            mobile: document.getElementById('tcMobile').value.trim(),
            institutes: splitComma('tcInstitutes'),
            boards: splitComma('tcBoards'),
            classes: splitComma('tcClasses'),
            subjects: Array.isArray(u.subjects) && u.subjects.length ? u.subjects : ['Mathematics', 'Physics'],
            profileCompleted: true
          };
        });
        persist({ ...state, users: nextUsers });
        setFlash('Teacher registration completed.', 'ok');
        roleNavStack = [{ id: 'teacher_boards', label: 'Boards & Universities' }];
        render();
      });
    }

    const btnTeacherAddBoard = document.getElementById('btnTeacherAddBoard');
    if (btnTeacherAddBoard) {
      btnTeacherAddBoard.addEventListener('click', () => {
        const val = prompt('Enter Board or University name:');
        if (!val || !val.trim()) return;
        const nextUsers = state.users.map(u => u.id === user.id ? { ...u, boards: [...(u.boards || []), val.trim()] } : u);
        persist({ ...state, users: nextUsers });
        render();
      });
    }

    document.querySelectorAll('[data-tc-board-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-tc-board-edit'));
        const list = [...(user.boards || [])];
        const val = prompt('Edit Board / University:', list[idx]);
        if (!val || !val.trim()) return;
        list[idx] = val.trim();
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, boards: list } : u) });
        render();
      });
    });

    document.querySelectorAll('[data-tc-board-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-tc-board-del'));
        const list = (user.boards || []).filter((_, i) => i !== idx);
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, boards: list } : u) });
        render();
      });
    });

    document.querySelectorAll('[data-tc-open-institutes]').forEach(btn => {
      btn.addEventListener('click', () => {
        const b = btn.getAttribute('data-tc-open-institutes');
        pushView('teacher_institutes', `${b} Institutes`, { boardName: b });
      });
    });

    const btnTeacherAddInstitute = document.getElementById('btnTeacherAddInstitute');
    if (btnTeacherAddInstitute) {
      btnTeacherAddInstitute.addEventListener('click', () => {
        const val = prompt('Enter Institute name:');
        if (!val || !val.trim()) return;
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, institutes: [...(u.institutes || []), val.trim()] } : u) });
        render();
      });
    }

    document.querySelectorAll('[data-tc-inst-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-tc-inst-edit'));
        const list = [...(user.institutes || [])];
        const val = prompt('Edit Institute:', list[idx]);
        if (!val || !val.trim()) return;
        list[idx] = val.trim();
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, institutes: list } : u) });
        render();
      });
    });

    document.querySelectorAll('[data-tc-inst-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-tc-inst-del'));
        const list = (user.institutes || []).filter((_, i) => i !== idx);
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, institutes: list } : u) });
        render();
      });
    });

    document.querySelectorAll('[data-tc-open-classes]').forEach(btn => {
      btn.addEventListener('click', () => {
        const inst = btn.getAttribute('data-inst');
        const boardName = btn.getAttribute('data-tc-open-classes');
        pushView('teacher_classes', `${inst} Classes`, { boardName, instituteName: inst });
      });
    });

    const btnTeacherAddClass = document.getElementById('btnTeacherAddClass');
    if (btnTeacherAddClass) {
      btnTeacherAddClass.addEventListener('click', () => {
        const val = prompt('Enter Class name (e.g. Class 12):');
        if (!val || !val.trim()) return;
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, classes: [...(u.classes || []), val.trim()] } : u) });
        render();
      });
    }

    document.querySelectorAll('[data-tc-cls-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-tc-cls-edit'));
        const list = [...(user.classes || [])];
        const val = prompt('Edit Class:', list[idx]);
        if (!val || !val.trim()) return;
        list[idx] = val.trim();
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, classes: list } : u) });
        render();
      });
    });

    document.querySelectorAll('[data-tc-cls-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-tc-cls-del'));
        const list = (user.classes || []).filter((_, i) => i !== idx);
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, classes: list } : u) });
        render();
      });
    });

    document.querySelectorAll('[data-tc-open-subjects]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cls = btn.getAttribute('data-cls');
        pushView('teacher_subjects', `${cls} Subjects`, {
          boardName: btn.getAttribute('data-tc-open-subjects'),
          instituteName: btn.getAttribute('data-inst'),
          className: cls
        });
      });
    });

    const btnTeacherAddSubject = document.getElementById('btnTeacherAddSubject');
    if (btnTeacherAddSubject) {
      btnTeacherAddSubject.addEventListener('click', () => {
        const val = prompt('Enter Subject name:');
        if (!val || !val.trim()) return;
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, subjects: [...(u.subjects || []), val.trim()] } : u) });
        render();
      });
    }

    document.querySelectorAll('[data-tc-sub-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-tc-sub-edit'));
        const list = [...(user.subjects || [])];
        const val = prompt('Edit Subject:', list[idx]);
        if (!val || !val.trim()) return;
        list[idx] = val.trim();
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, subjects: list } : u) });
        render();
      });
    });

    document.querySelectorAll('[data-tc-sub-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-tc-sub-del'));
        const list = (user.subjects || []).filter((_, i) => i !== idx);
        persist({ ...state, users: state.users.map(u => u.id === user.id ? { ...u, subjects: list } : u) });
        render();
      });
    });

    document.querySelectorAll('[data-tc-open-chapters]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sub = btn.getAttribute('data-tc-open-chapters');
        pushView('teacher_chapters', `${sub} Chapters`, {
          subjectName: sub,
          className: btn.getAttribute('data-cls'),
          instituteName: btn.getAttribute('data-inst'),
          boardName: btn.getAttribute('data-board')
        });
      });
    });

    const btnTeacherAddChapter = document.getElementById('btnTeacherAddChapter');
    if (btnTeacherAddChapter) {
      btnTeacherAddChapter.addEventListener('click', () => {
        const subjectName = btnTeacherAddChapter.getAttribute('data-subject');
        const title = prompt('Enter Chapter name:');
        if (!title || !title.trim()) return;
        const newCh = {
          id: uid('ch'),
          ownerId: user.id,
          ownerRole: 'teacher',
          subjectName,
          title: title.trim(),
          sharedToStudents: true,
          savedDetails: []
        };
        persist({ ...state, chapters: [...state.chapters, newCh] });
        setFlash('Chapter added and shared to matching student subject view.', 'ok');
        render();
      });
    }

    document.querySelectorAll('[data-toggle-share-chapter]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-toggle-share-chapter');
        const nextChapters = state.chapters.map(c => c.id === chId ? { ...c, sharedToStudents: !c.sharedToStudents } : c);
        persist({ ...state, chapters: nextChapters });
        render();
      });
    });

    document.querySelectorAll('[data-share-label]').forEach(btn => {
      btn.addEventListener('click', () => {
        const label = btn.getAttribute('data-share-label');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(label).catch(() => {});
        }
        setFlash(`Share info ready: ${label}`, 'info');
        render();
      });
    });

    document.querySelectorAll('[data-edit-chapter]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-edit-chapter');
        const ch = state.chapters.find(c => c.id === chId);
        if (!ch) return;
        const nextTitle = prompt('Edit Chapter Name:', ch.title);
        if (!nextTitle || !nextTitle.trim()) return;
        persist({
          ...state,
          chapters: state.chapters.map(c => c.id === chId ? { ...c, title: nextTitle.trim() } : c)
        });
        render();
      });
    });

    document.querySelectorAll('[data-delete-chapter]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-delete-chapter');
        persist({
          ...state,
          chapters: state.chapters.filter(c => c.id !== chId)
        });
        setFlash('Chapter deleted.', 'info');
        render();
      });
    });

    document.querySelectorAll('[data-open-chapter-hub]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-open-chapter-hub');
        const ch = state.chapters.find(c => c.id === chId);
        draftSteps = [];
        draftRawText = '';
        draftFileName = '';
        draftFolderName = '';
        draftOcrStatus = '';
        draftSourceType = 'text';
        clearDraftAttachments();
        pushView('chapter_hub', ch ? ch.title : 'Chapter Options', { chapterId: chId });
      });
    });

    document.querySelectorAll('[data-go-create-details]').forEach(btn => {
      btn.addEventListener('click', () => {
        draftSteps = [];
        draftRawText = '';
        draftFileName = '';
        draftFolderName = '';
        draftOcrStatus = '';
        draftSourceType = 'text';
        clearDraftAttachments();
        pushView('chapter_create', 'Create Chapter Details', { chapterId: btn.getAttribute('data-go-create-details') });
      });
    });

    document.querySelectorAll('[data-go-saved-details]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushView('chapter_saved', 'Save Chapter Details', { chapterId: btn.getAttribute('data-go-saved-details') });
      });
    });

    const chSourceEl = document.getElementById('chSourceType');
    if (chSourceEl) {
      chSourceEl.addEventListener('change', e => {
        draftSourceType = e.target.value;
      });
    }

    const chAnswerTypeEl = document.getElementById('chAnswerType');
    if (chAnswerTypeEl) {
      chAnswerTypeEl.addEventListener('change', e => {
        draftAnswerType = e.target.value;
        render();
        if (draftAnswerType === 'custom') {
          const cqEl = document.getElementById('chCustomQuestion');
          if (cqEl) cqEl.focus();
        }
      });
    }

    const chCustomQuestionEl = document.getElementById('chCustomQuestion');
    if (chCustomQuestionEl) {
      chCustomQuestionEl.addEventListener('input', e => {
        draftCustomQuestion = e.target.value;
      });
    }

    document.querySelectorAll('[data-switch-app-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        draftAppMode = btn.getAttribute('data-switch-app-mode') || 'exact_ocr';
        render();
      });
    });

    const btnApproveVerified = document.getElementById('btnApproveVerifiedText');
    if (btnApproveVerified) {
      btnApproveVerified.addEventListener('click', () => {
        const rawEl = document.getElementById('chRawText');
        draftVerifiedText = rawEl ? rawEl.value : draftRawText;
        draftRawText = draftVerifiedText;
        if (!String(draftVerifiedText || '').trim()) {
          setFlash('No text to verify. Run OCR or enter text first.', 'err');
          render();
          return;
        }
        draftVerificationStatus = 'verified';
        draftAppMode = 'teaching';
        setFlash('Text verified! Teaching Mode unlocked with verified_text.', 'ok');
        render();
      });
    }

    const chRawEl = document.getElementById('chRawText');
    if (chRawEl) {
      chRawEl.addEventListener('input', e => {
        draftRawText = e.target.value;
        draftVerifiedText = e.target.value;
      });
    }

    const chFolderEl = document.getElementById('chFolderName');
    if (chFolderEl) {
      chFolderEl.addEventListener('input', e => {
        draftFolderName = e.target.value;
      });
    }

    const chFileInputEl = document.getElementById('chFileInput');
    if (chFileInputEl) {
      chFileInputEl.addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const isImg = f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name);
        if (isImg) {
          enqueueImagesForCrop([f]);
        } else {
          attachedDocFile = f;
          draftFileName = f.name;
          draftOcrStatus = `File attached (${f.name}). OCR chalu karne ke liye "File Read / OCR" button dabayein.`;
          render();
        }
      });
    }

    const btnOpenPlus = document.getElementById('btnOpenPlusPicker');
    if (btnOpenPlus) {
      btnOpenPlus.addEventListener('click', () => {
        plusMenuOpen = true;
        render();
      });
    }

    const plusBackdrop = document.getElementById('plusPickerBackdrop');
    if (plusBackdrop) {
      plusBackdrop.addEventListener('click', e => {
        if (e.target === plusBackdrop) {
          plusMenuOpen = false;
          render();
        }
      });
    }

    const btnClosePlus = document.getElementById('btnClosePlusPicker');
    if (btnClosePlus) {
      btnClosePlus.addEventListener('click', () => {
        plusMenuOpen = false;
        render();
      });
    }

    const pickPhotosBtn = document.getElementById('pickPhotosBtn');
    const plusPhotoInput = document.getElementById('plusPhotoInput');
    if (pickPhotosBtn && plusPhotoInput) {
      pickPhotosBtn.addEventListener('click', () => {
        plusMenuOpen = false;
        plusPhotoInput.click();
      });
      plusPhotoInput.addEventListener('change', e => {
        if (e.target.files && e.target.files.length) {
          enqueueImagesForCrop(e.target.files);
        }
      });
    }

    const pickCameraBtn = document.getElementById('pickCameraBtn');
    const plusCameraInput = document.getElementById('plusCameraInput');
    if (pickCameraBtn && plusCameraInput) {
      pickCameraBtn.addEventListener('click', () => {
        plusMenuOpen = false;
        plusCameraInput.click();
      });
      plusCameraInput.addEventListener('change', e => {
        if (e.target.files && e.target.files.length) {
          enqueueImagesForCrop(e.target.files);
        }
      });
    }

    const pickPdfBtn = document.getElementById('pickPdfBtn');
    const plusPdfInput = document.getElementById('plusPdfInput');
    if (pickPdfBtn && plusPdfInput) {
      pickPdfBtn.addEventListener('click', () => {
        plusMenuOpen = false;
        plusPdfInput.click();
      });
      plusPdfInput.addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        attachedDocFile = f;
        draftSourceType = 'pdf';
        draftFileName = f.name;
        draftOcrStatus = `PDF attached (${f.name}). OCR chalu karne ke liye "File Read / OCR" button dabayein.`;
        render();
      });
    }

    const pickTxtBtn = document.getElementById('pickTxtBtn');
    const plusTxtInput = document.getElementById('plusTxtInput');
    if (pickTxtBtn && plusTxtInput) {
      pickTxtBtn.addEventListener('click', () => {
        plusMenuOpen = false;
        plusTxtInput.click();
      });
      plusTxtInput.addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        attachedDocFile = f;
        draftSourceType = 'text';
        draftFileName = f.name;
        draftOcrStatus = `TXT attached (${f.name}). OCR chalu karne ke liye "File Read / OCR" button dabayein.`;
        render();
      });
    }

    const btnRemoveDoc = document.getElementById('btnRemoveDocFile');
    if (btnRemoveDoc) {
      btnRemoveDoc.addEventListener('click', () => {
        attachedDocFile = null;
        render();
      });
    }

    document.querySelectorAll('[data-remove-img]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-remove-img');
        const target = attachedImages.find(i => i.id === id);
        if (target && target.url) URL.revokeObjectURL(target.url);
        attachedImages = attachedImages.filter(i => i.id !== id);
        render();
        if (attachedImages.length > 0 || attachedDocFile) {
          updateOcrStatusUI('File list updated. OCR chalu karne ke liye "File Read / OCR" button dabayein.');
        } else {
          updateOcrStatusUI('OCR / File Reader ready. + button se photo crop karke ya PDF/TXT select karein.');
        }
      });
    });

    document.querySelectorAll('[data-preview-img]').forEach(chip => {
      chip.addEventListener('click', e => {
        if (e.target && e.target.closest('[data-remove-img]')) return;
        const id = chip.getAttribute('data-preview-img');
        const found = attachedImages.find(i => i.id === id);
        if (found) {
          previewPhotoItem = { url: found.url, name: found.name };
          render();
        }
      });
    });

    const btnClosePhotoPreview = document.getElementById('btnClosePhotoPreview');
    if (btnClosePhotoPreview) {
      btnClosePhotoPreview.addEventListener('click', () => {
        previewPhotoItem = null;
        render();
      });
    }

    const photoPreviewModal = document.getElementById('photoPreviewModal');
    if (photoPreviewModal) {
      photoPreviewModal.addEventListener('click', e => {
        if (e.target === photoPreviewModal) {
          previewPhotoItem = null;
          render();
        }
      });
    }

    bindCropperEvents();

    const btnRunOcr = document.getElementById('btnRunOcr');
    if (btnRunOcr) {
      btnRunOcr.addEventListener('click', () => {
        runChapterFileOcr();
      });
    }

    const chapterCreateForm = document.getElementById('chapterCreateForm');
    if (chapterCreateForm) {
      chapterCreateForm.addEventListener('submit', async e => {
        e.preventDefault();
        const chId = chapterCreateForm.getAttribute('data-chapter-id');
        const ch = state.chapters.find(c => c.id === chId);
        const sourceType = document.getElementById('chSourceType').value;
        const rawText = document.getElementById('chRawText').value;
        const folderName = document.getElementById('chFolderName').value;
        const fileInput = document.getElementById('chFileInput');
        const fileName = (attachedDocFile ? attachedDocFile.name : '') ||
          (attachedImages.length ? attachedImages.map(i => i.name).join(', ') : '') ||
          (fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0].name : '') ||
          draftFileName;

        draftSourceType = sourceType;
        draftRawText = rawText;
        draftFolderName = folderName;
        draftFileName = fileName;

        if (!String(rawText || '').trim()) {
          setFlash('Pehle file upload karein ya Chapter Content box mein text/question likhein.', 'err');
          render();
          return;
        }

        const answerType = (document.getElementById('chAnswerType') || {}).value || draftAnswerType || 'step_by_step';
        draftAnswerType = answerType;
        const customQuestion = ((document.getElementById('chCustomQuestion') || {}).value || draftCustomQuestion || '').trim();
        draftCustomQuestion = customQuestion;
        if (answerType === 'custom' && !customQuestion) {
          setFlash('Pehle apna custom sawal ya topic likhein.', 'err');
          render();
          return;
        }
        const effectiveTypeKey = answerType === 'custom' ? `custom:${customQuestion}` : answerType;
        const cacheKey = makeCacheKey(rawText, effectiveTypeKey, ch ? ch.title : '');
        const cached = state.answerCache && state.answerCache[cacheKey];

        if (cached && Array.isArray(cached.steps) && cached.steps.length > 0) {
          draftSteps = cached.steps;
          setFlash('Loaded from Answer Cache (0 tokens used)! Click "Folder mein save karein" to store.', 'ok');
          render();
          return;
        }

        if (typeof generateAISteps === 'function') {
          isGeneratingAI = true;
          render();
          const result = await generateAISteps({
            topic: ch ? ch.title : 'Chapter',
            subject: ch ? ch.subjectName : 'General',
            board: user.board || '',
            className: user.className || '',
            sourceMode: sourceType,
            answerType,
            customQuestion,
            rawText
          });
          isGeneratingAI = false;
          draftSteps = result.steps || [];
          if (result.ok && result.source === 'ai') {
            const nextCache = {
              ...(state.answerCache || {}),
              [cacheKey]: {
                answerType,
                topic: ch ? ch.title : '',
                steps: draftSteps,
                cachedAt: formatDateNow()
              }
            };
            persist({ ...state, answerCache: nextCache });
            setFlash(`AI Teaching generated & cached (${result.provider || 'Groq'} ${result.model || ''}). Click "Folder mein save karein" to store.`, 'ok');
          } else {
            setFlash(`Dual-format guide ready (${result.error || 'Local micro-steps generated.'})`, 'info');
          }
          render();
          return;
        }

        draftSteps = generateMicroSteps(
          `${ch ? ch.title : 'Chapter'} (${fileName || sourceType.toUpperCase()})`,
          sourceType,
          rawText
        );
        setFlash('Step-by-step teaching generated below. Click "Folder mein save karein" to store.', 'ok');
        render();
      });
    }

    const btnSaveToFolder = document.getElementById('btnSaveToFolder');
    if (btnSaveToFolder) {
      btnSaveToFolder.addEventListener('click', () => {
        const chId = btnSaveToFolder.getAttribute('data-chapter-id');
        const sourceType = (document.getElementById('chSourceType') || {}).value || 'text';
        const rawText = (document.getElementById('chRawText') || {}).value || '';
        const folderName = ((document.getElementById('chFolderName') || {}).value || 'Saved Folder').trim();
        const fileName = draftFileName || '';

        const stepsToSave = draftSteps.length > 0
          ? draftSteps
          : generateMicroSteps(folderName, sourceType, rawText);

        const rawAnswerType = (document.getElementById('chAnswerType') || {}).value || draftAnswerType || 'step_by_step';
        const customQuestion = ((document.getElementById('chCustomQuestion') || {}).value || draftCustomQuestion || '').trim();
        const answerType = rawAnswerType === 'custom' && customQuestion ? `custom:${customQuestion}` : rawAnswerType;
        const record = {
          id: uid('sav'),
          folderName,
          sourceType,
          fileName,
          original_ocr_text: draftOriginalOcrText || rawText,
          verified_text: draftVerifiedText || rawText,
          verificationStatus: draftVerificationStatus || 'unverified',
          rawText: draftVerifiedText || rawText,
          answerType,
          steps: stepsToSave,
          answersByType: {
            [answerType]: stepsToSave
          },
          savedAt: formatDateNow()
        };

        const nextChapters = state.chapters.map(c => {
          if (c.id !== chId) return c;
          return {
            ...c,
            savedDetails: [...(c.savedDetails || []), record]
          };
        });

        persist({ ...state, chapters: nextChapters });
        draftSteps = [];
        clearDraftAttachments();
        setFlash(`Saved into "${folderName}" under Save Chapter Details.`, 'ok');
        pushView('chapter_saved', 'Save Chapter Details', { chapterId: chId });
      });
    }

    document.querySelectorAll('[data-open-saved-item]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-open-saved-item');
        const itemId = btn.getAttribute('data-item-id');
        const ch = state.chapters.find(c => c.id === chId);
        const savedItem = ch && Array.isArray(ch.savedDetails) ? ch.savedDetails.find(x => x.id === itemId) : null;
        savedItemActiveType = (savedItem && savedItem.answerType) || 'step_by_step';
        pushView('chapter_saved_item', savedItem ? (savedItem.folderName || 'Saved Folder') : 'Saved Folder', {
          chapterId: chId,
          itemId
        });
      });
    });

    document.querySelectorAll('[data-saved-switch-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        savedItemActiveType = btn.getAttribute('data-saved-switch-type') || 'step_by_step';
        render();
      });
    });

    const savedCustomInput = document.getElementById('savedCustomQuestionInput');
    if (savedCustomInput) {
      savedCustomInput.addEventListener('input', e => {
        savedCustomQuestion = e.target.value;
      });
    }

    const btnAskCustomSaved = document.getElementById('btnAskCustomSaved');
    if (btnAskCustomSaved) {
      btnAskCustomSaved.addEventListener('click', async () => {
        const chId = btnAskCustomSaved.getAttribute('data-ch-id');
        const itemId = btnAskCustomSaved.getAttribute('data-item-id');
        const q = ((document.getElementById('savedCustomQuestionInput') || {}).value || savedCustomQuestion || '').trim();
        if (!q) {
          setFlash('Pehle apna sawal likhein.', 'err');
          render();
          return;
        }
        const ch = state.chapters.find(c => c.id === chId);
        const item = ch && Array.isArray(ch.savedDetails) ? ch.savedDetails.find(x => x.id === itemId) : null;
        if (!ch || !item || !item.rawText) return;

        const customKey = 'custom:' + q;
        savedItemActiveType = customKey;
        const cacheKey = makeCacheKey(item.rawText, customKey, ch.title);
        const cached = state.answerCache && state.answerCache[cacheKey];
        let newSteps = cached && Array.isArray(cached.steps) ? cached.steps : null;

        if (!newSteps) {
          isGeneratingAI = true;
          render();
          const result = await generateAISteps({
            topic: ch.title,
            subject: ch.subjectName || 'General',
            board: user.board || '',
            className: user.className || '',
            sourceMode: item.sourceType || 'text',
            answerType: 'custom',
            customQuestion: q,
            rawText: item.rawText
          });
          isGeneratingAI = false;
          newSteps = result.steps || [];
          if (result.ok && result.source === 'ai') {
            state = {
              ...state,
              answerCache: {
                ...(state.answerCache || {}),
                [cacheKey]: {
                  answerType: customKey,
                  topic: ch.title,
                  steps: newSteps,
                  cachedAt: formatDateNow()
                }
              }
            };
            setFlash('Custom question answered & saved inside this folder + cache!', 'ok');
          } else {
            setFlash(`Dual-format guide ready (${result.error || 'Local micro-steps generated.'})`, 'info');
          }
        } else {
          setFlash('Loaded from Answer Cache (0 tokens used) & saved to folder!', 'ok');
        }

        const nextChapters = state.chapters.map(c => {
          if (c.id !== chId) return c;
          return {
            ...c,
            savedDetails: (c.savedDetails || []).map(x => {
              if (x.id !== itemId) return x;
              const prevMap = x.answersByType && typeof x.answersByType === 'object'
                ? x.answersByType
                : { [x.answerType || 'step_by_step']: x.steps || [] };
              return {
                ...x,
                answersByType: {
                  ...prevMap,
                  [customKey]: newSteps
                }
              };
            })
          };
        });

        savedCustomQuestion = '';
        persist({ ...state, chapters: nextChapters });
        render();
      });
    }

    const btnGenSavedType = document.getElementById('btnGenSavedType');
    if (btnGenSavedType) {
      btnGenSavedType.addEventListener('click', async () => {
        const chId = btnGenSavedType.getAttribute('data-ch-id');
        const itemId = btnGenSavedType.getAttribute('data-item-id');
        const answerType = btnGenSavedType.getAttribute('data-answer-type') || 'step_by_step';
        const ch = state.chapters.find(c => c.id === chId);
        const item = ch && Array.isArray(ch.savedDetails) ? ch.savedDetails.find(x => x.id === itemId) : null;
        if (!ch || !item || !item.rawText) return;

        const cacheKey = makeCacheKey(item.rawText, answerType, ch.title);
        const cached = state.answerCache && state.answerCache[cacheKey];
        let newSteps = cached && Array.isArray(cached.steps) ? cached.steps : null;

        if (!newSteps) {
          isGeneratingAI = true;
          render();
          const result = await generateAISteps({
            topic: ch.title,
            subject: ch.subjectName || 'General',
            board: user.board || '',
            className: user.className || '',
            sourceMode: item.sourceType || 'text',
            answerType,
            rawText: item.rawText
          });
          isGeneratingAI = false;
          newSteps = result.steps || [];
          if (result.ok && result.source === 'ai') {
            state = {
              ...state,
              answerCache: {
                ...(state.answerCache || {}),
                [cacheKey]: {
                  answerType,
                  topic: ch.title,
                  steps: newSteps,
                  cachedAt: formatDateNow()
                }
              }
            };
            setFlash('Generated & saved inside this folder + cache!', 'ok');
          } else {
            setFlash(`Dual-format guide ready (${result.error || 'Local micro-steps generated.'})`, 'info');
          }
        } else {
          setFlash('Loaded from Answer Cache (0 tokens used) & saved to folder!', 'ok');
        }

        const nextChapters = state.chapters.map(c => {
          if (c.id !== chId) return c;
          return {
            ...c,
            savedDetails: (c.savedDetails || []).map(x => {
              if (x.id !== itemId) return x;
              const prevMap = x.answersByType && typeof x.answersByType === 'object'
                ? x.answersByType
                : { [x.answerType || 'step_by_step']: x.steps || [] };
              return {
                ...x,
                answersByType: {
                  ...prevMap,
                  [answerType]: newSteps
                }
              };
            })
          };
        });

        persist({ ...state, chapters: nextChapters });
        render();
      });
    }

    document.querySelectorAll('[data-del-saved-item-and-back]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-del-saved-item-and-back');
        const itemId = btn.getAttribute('data-item-id');
        const nextChapters = state.chapters.map(c => {
          if (c.id !== chId) return c;
          return {
            ...c,
            savedDetails: (c.savedDetails || []).filter(item => item.id !== itemId)
          };
        });
        persist({ ...state, chapters: nextChapters });
        setFlash('Saved chapter detail deleted.', 'info');
        popView();
      });
    });

    document.querySelectorAll('[data-del-saved-item]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-del-saved-item');
        const itemId = btn.getAttribute('data-item-id');
        const nextChapters = state.chapters.map(c => {
          if (c.id !== chId) return c;
          return {
            ...c,
            savedDetails: (c.savedDetails || []).filter(item => item.id !== itemId)
          };
        });
        persist({ ...state, chapters: nextChapters });
        setFlash('Saved chapter detail deleted.', 'info');
        render();
      });
    });
  }

  syncFromServerIfAvailable().then(latest => {
    state = latest;
    render();
  });
})();
