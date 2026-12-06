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

  const engineRef = window.ChapterEngine || {};
  const ANSWER_TYPES = Array.isArray(engineRef.ANSWER_TYPES) ? engineRef.ANSWER_TYPES : [];
  const generateMicroSteps = engineRef.generateMicroSteps;
  const generateAISteps = engineRef.generateAISteps;

  function getMicroStepsFn() {
    return (window.ChapterEngine && window.ChapterEngine.generateMicroSteps) || generateMicroSteps;
  }

  function getAIStepsFn() {
    return (window.ChapterEngine && window.ChapterEngine.generateAISteps) || generateAISteps;
  }

  let state = loadState();
  let session = {
    userId: null,
    role: null
  };

  // UI flow & nested stack state
  let authScreen = 'login'; // 'login' | 'role_choice' | 'signup' | 'forgot' | 'admin_setup' | 'admin_review'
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
  let savedItemActiveType = 'step_by_step';
  let savedCustomQuestion = '';
  let isGeneratingAI = false;
  let managerSearchQuery = '';
  let currentSavedStepsForFs = [];
  let currentSavedHeadingForFs = '';
  let currentOcrStepsForFs = [];
  let fullScreenStepState = {
    open: false,
    steps: [],
    index: 0,
    heading: ''
  };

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

  function openRoleDashboard(user) {
    session = { userId: user.id, role: user.role };
    drawerOpen = false;
    draftSteps = [];
    managerSearchQuery = '';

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

  async function extractTextFromImageFile(imgSource, labelPrefix) {
    await ensureTesseract();
    const res = await window.Tesseract.recognize(imgSource, 'eng', {
      logger: m => {
        if (m && m.status === 'recognizing text' && typeof m.progress === 'number') {
          updateOcrStatusUI(`${labelPrefix}OCR chal raha hai: ${Math.round(m.progress * 100)}%`);
        } else if (m && m.status) {
          updateOcrStatusUI(`${labelPrefix}OCR status: ${m.status}`);
        }
      }
    });
    return (res && res.data && res.data.text) || '';
  }

  async function runChapterFileOcr(file) {
    if (!file) {
      updateOcrStatusUI('Pehle koi PDF, Image, ya TXT file select karein.');
      return;
    }
    draftFileName = file.name;
    updateOcrStatusUI(`File read ho rahi hai: ${file.name}...`);

    try {
      let text = '';
      const isText = file.type === 'text/plain' || file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(file.name);
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      const isImg = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);

      if (isText) {
        draftSourceType = 'text';
        text = await file.text();
      } else if (isPdf) {
        draftSourceType = 'pdf';
        updateOcrStatusUI('PDF reader load ho raha hai...');
        await ensurePdfJs();
        const buf = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
        for (let p = 1; p <= pdf.numPages; p++) {
          updateOcrStatusUI(`PDF page ${p}/${pdf.numPages} read ho raha hai...`);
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
            const ocrText = await extractTextFromImageFile(canvas, `Page ${p}/${pdf.numPages} `);
            if (ocrText.trim()) text += ocrText.trim() + '\n';
          }
        }
        if (!text.trim()) {
          throw new Error('PDF mein text nahi mila. Clear scanned image upload karein.');
        }
      } else if (isImg) {
        draftSourceType = 'image';
        updateOcrStatusUI('Image OCR engine taiyar ho raha hai...');
        text = await extractTextFromImageFile(file, '');
        if (!text.trim()) {
          throw new Error('Image mein clear text nahi mila. Saaf photo try karein.');
        }
      } else {
        throw new Error(`Unsupported file format (${file.type || file.name}). PDF, TXT, ya Image use karein.`);
      }

      draftRawText = text.trim();
      const rawEl = document.getElementById('chRawText');
      if (rawEl) rawEl.value = draftRawText;
      const srcEl = document.getElementById('chSourceType');
      if (srcEl) srcEl.value = draftSourceType;
      updateOcrStatusUI(`OCR / File read complete (${draftRawText.length} chars). Ab "Selected step teach karein" dabayein.`);
    } catch (err) {
      updateOcrStatusUI(`File / OCR error: ${err && err.message ? err.message : String(err)}`);
    }
  }

  function formatRichText(str) {
    const escaped = escapeHtml(str || '');
    return escaped
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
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

  // ==================== SHARED CHAPTER HUB, CREATE & SAVED VIEWS ====================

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
    return `
      <div class="card">
        <div class="card-title">Create Chapter Details — ${escapeHtml(ch.title)}</div>
        <p class="muted" style="margin:4px 0 12px;">Upload PDF / Text / Image (auto OCR), click "Selected step teach karein", then save into folder.</p>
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
            <label>Upload File (PDF / Image / TXT)</label>
            <input type="file" id="chFileInput" accept=".pdf,.txt,.md,image/*" />
            ${draftFileName ? `<div class="muted" style="margin-top:4px;">Selected: ${escapeHtml(draftFileName)}</div>` : ''}
          </div>
          <div class="banner banner-info" id="chOcrStatus" style="margin-bottom:10px;">
            ${escapeHtml(draftOcrStatus || 'OCR / File Reader ready. File select karte hi text extract hoga.')}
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
        <div class="card-title">Step-by-Step Teaching Result</div>
        ${draftSteps.length === 0 ? `<div class="muted" style="margin-top:8px;">No teaching steps generated yet. Click "Selected step teach karein".</div>` : ''}
        ${draftSteps.map((s, idx) => `
          <div class="step-box">
            <div class="step-box-header">
              <strong>Step ${escapeHtml(s.step || idx + 1)}: ${formatRichText(s.title || '')}</strong>
              <button type="button" class="btn btn-secondary btn-sm step-fs-btn" data-fs-open="draft" data-fs-index="${idx}">⛶ Full Screen</button>
            </div>
            <div class="muted">Rule: ${formatRichText(s.rule || '-')} • Analogy: ${formatRichText(s.analogy || '-')}</div>
            <div class="step-explanation">${formatRichText(s.explanation || '')}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function splitOcrTextToSteps(rawText) {
    const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
    if (!text) return [];
    const qRegex = /(?=^(?:Q\.?\s*\d+[.):]|Question\s*\d+[.:)]|\d+[.)]\s+))/gim;
    let parts = text.split(qRegex).map(s => s.trim()).filter(Boolean);
    if (parts.length <= 1) {
      parts = text.split(/\n\s*\n+/).map(s => s.trim()).filter(Boolean);
    }
    if (parts.length <= 1 && text.includes('\n')) {
      parts = text.split(/\n+/).map(s => s.trim()).filter(Boolean);
    }
    return parts.map((chunk, idx) => {
      const firstLine = chunk.split('\n')[0].trim();
      const shortTitle = firstLine.length > 55 ? firstLine.slice(0, 55) + '...' : firstLine;
      return {
        step: idx + 1,
        title: shortTitle || `Part ${idx + 1}`,
        explanation: chunk
      };
    });
  }

  // Note: Full app-v2_2.js module bundled in edunexus-step-fix.zip
  console.log('EduNexus app-v2_2.js updated with safe Selected step teach karein flow.');
})();
