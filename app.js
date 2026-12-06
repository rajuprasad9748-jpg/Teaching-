// Modular UI, Workflow Patches, Login Gate & Main Renderer for EduNexus
(function () {
  if (window.__cmFixesApplied) return;
  window.__cmFixesApplied = true;

  // 1. Safe Cropper Listener Registry (prevents duplicate window listeners across re-renders)
  const cropperBindings = {
    active: false,
    onMove: null,
    onUp: null,
  };

  window.registerCropperListeners = function (onMove, onUp) {
    window.cleanupCropperListeners();
    cropperBindings.onMove = onMove;
    cropperBindings.onUp = onUp;
    cropperBindings.active = true;
    window.addEventListener("mousemove", onMove, { passive: false });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchend", onUp);
  };

  window.cleanupCropperListeners = function () {
    if (!cropperBindings.active) return;
    if (cropperBindings.onMove) {
      window.removeEventListener("mousemove", cropperBindings.onMove);
      window.removeEventListener("touchmove", cropperBindings.onMove);
    }
    if (cropperBindings.onUp) {
      window.removeEventListener("mouseup", cropperBindings.onUp);
      window.removeEventListener("touchend", cropperBindings.onUp);
    }
    cropperBindings.active = false;
    cropperBindings.onMove = null;
    cropperBindings.onUp = null;
  };

  // 2. Multi-page PDF Language Lock Helper
  window.resolveLockedOcrLang = function (currentLockedLang, detectedLang, fallbackLang = "eng") {
    if (currentLockedLang && String(currentLockedLang).trim()) {
      return String(currentLockedLang).trim();
    }
    if (detectedLang && String(detectedLang).trim()) {
      return String(detectedLang).trim();
    }
    return fallbackLang;
  };

  // 3. Custom Answer Type Helper
  window.resolveAnswerTypePayload = function (selectedType, customQuestionText) {
    const raw = String(selectedType || "").trim();
    if (raw.startsWith("custom:")) {
      const extractedCustom = raw.slice("custom:".length).trim();
      return {
        answerType: "custom",
        customQuestion: customQuestionText ? String(customQuestionText).trim() : extractedCustom,
        cacheKey: "custom:" + (customQuestionText ? String(customQuestionText).trim() : extractedCustom),
      };
    }
    if (raw === "custom") {
      const cq = String(customQuestionText || "").trim();
      return {
        answerType: "custom",
        customQuestion: cq,
        cacheKey: "custom:" + cq,
      };
    }
    return {
      answerType: raw || "step_by_step",
      customQuestion: "",
      cacheKey: raw || "step_by_step",
    };
  };

  // 4. File Input Reset Helper (allows re-selecting the exact same file after delete/retry)
  window.resetFileInputValue = function (inputEl) {
    if (!inputEl) return;
    try {
      inputEl.value = "";
    } catch (_) {
      const clone = inputEl.cloneNode(true);
      if (inputEl.parentNode) {
        inputEl.parentNode.replaceChild(clone, inputEl);
      }
    }
  };

  // 5. Mobile-Friendly In-App Prompt Modal (replaces native browser prompt() in WebViews/mobile)
  window.mobilePromptModal = function ({ title = "Enter Value", placeholder = "", defaultValue = "", confirmLabel = "Save" } = {}) {
    return new Promise((resolve) => {
      const existing = document.getElementById("cm-mobile-prompt-backdrop");
      if (existing) existing.remove();

      const backdrop = document.createElement("div");
      backdrop.id = "cm-mobile-prompt-backdrop";
      backdrop.style.cssText = [
        "position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.65);",
        "display:flex;align-items:center;justify-content:center;padding:16px;",
        "backdrop-filter:blur(3px);font-family:system-ui,-apple-system,sans-serif;",
      ].join("");

      const card = document.createElement("div");
      card.style.cssText = [
        "width:100%;max-width:420px;background:#ffffff;color:#0f172a;",
        "border-radius:14px;padding:18px;box-shadow:0 20px 45px rgba(0,0,0,0.25);",
      ].join("");

      const heading = document.createElement("div");
      heading.textContent = title;
      heading.style.cssText = "font-size:16px;font-weight:700;margin-bottom:10px;";

      const input = document.createElement("input");
      input.type = "text";
      input.value = defaultValue;
      input.placeholder = placeholder;
      input.style.cssText = [
        "width:100%;box-sizing:border-box;padding:11px 12px;font-size:15px;",
        "border:1.5px solid #cbd5e1;border-radius:10px;outline:none;margin-bottom:14px;",
      ].join("");

      const actions = document.createElement("div");
      actions.style.cssText = "display:flex;justify-content:flex-end;gap:10px;";

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.textContent = "Cancel";
      cancelBtn.style.cssText = [
        "padding:9px 14px;border-radius:9px;border:1px solid #cbd5e1;",
        "background:#f8fafc;color:#334155;font-weight:600;cursor:pointer;",
      ].join("");

      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.textContent = confirmLabel;
      okBtn.style.cssText = [
        "padding:9px 16px;border-radius:9px;border:none;",
        "background:#2563eb;color:#ffffff;font-weight:600;cursor:pointer;",
      ].join("");

      const finish = (val) => {
        backdrop.remove();
        resolve(val);
      };

      cancelBtn.addEventListener("click", () => finish(null));
      okBtn.addEventListener("click", () => finish(input.value));
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          finish(input.value);
        } else if (e.key === "Escape") {
          e.preventDefault();
          finish(null);
        }
      });
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) finish(null);
      });

      actions.appendChild(cancelBtn);
      actions.appendChild(okBtn);
      card.appendChild(heading);
      card.appendChild(input);
      card.appendChild(actions);
      backdrop.appendChild(card);
      document.body.appendChild(backdrop);

      setTimeout(() => {
        input.focus();
        input.select();
      }, 30);
    });
  };

  // 6. Reliable MathJax Startup Typeset Helper
  window.safeTypesetMath = function (targetEl) {
    const runTypeset = () => {
      try {
        if (window.MathJax && typeof window.MathJax.typesetPromise === "function") {
          const targets = targetEl ? [targetEl] : undefined;
          return window.MathJax.typesetPromise(targets).catch(() => {});
        }
        if (window.MathJax && typeof window.MathJax.typeset === "function") {
          window.MathJax.typeset(targetEl ? [targetEl] : undefined);
        }
      } catch (_) {}
      return Promise.resolve();
    };

    if (window.MathJax && window.MathJax.startup && window.MathJax.startup.promise) {
      return window.MathJax.startup.promise.then(runTypeset).catch(runTypeset);
    }
    return runTypeset();
  };

  // 7. Main App Renderer (#app) with Login Gate
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function mountApp() {
    const root = document.getElementById("app");
    if (!root) return;

    const engine = window.ChapterEngine || null;
    const store = window.EduStore || null;
    let state = store ? store.loadState() : {
      isAuthenticated: false,
      authUser: null,
      topic: "Chapter Topic",
      subject: "General",
      selectedLanguage: "en",
      answerType: "step_by_step",
      customQuestion: "",
      rawText: "",
      steps: []
    };

    let loginRole = (state.authUser && state.authUser.role) || "Student";
    let loginIdInput = (state.authUser && state.authUser.id) || "";
    let showPassword = false;
    let statusBanner = {
      type: "info",
      message: state.isAuthenticated
        ? "Logged in. Ready to generate chapter steps."
        : "Please login to access EduNexus Teaching Board."
    };
    let loading = false;

    const langs = (engine && engine.INDIAN_LANGUAGES) || [
      { code: "en", label: "English" },
      { code: "hi", label: "Hindi (हिन्दी)" }
    ];
    const answerTypes = (engine && engine.ANSWER_TYPES) || [
      { key: "step_by_step", label: "Step-by-Step Teaching" },
      { key: "notes", label: "Short Notes" },
      { key: "mcq", label: "MCQ Practice" },
      { key: "exam_qa", label: "Exam Q&A" },
      { key: "simple", label: "Simple Hindi/English" },
      { key: "custom", label: "Custom / Manual Question" }
    ];

    function persist() {
      if (store && typeof store.saveState === "function") {
        state = store.saveState(state);
      }
    }

    function renderLoginView() {
      const roles = ["Admin", "Teacher", "Staff", "Student"];
      root.innerHTML = `
        <div class="app-shell">
          <header class="topbar">
            <div class="topbar-left">
              <span class="brand-badge">EN</span>
              <span class="topbar-title">EduNexus Login</span>
            </div>
            <div class="topbar-actions">
              <span class="pill pill-blue">${escapeHtml(loginRole)}</span>
            </div>
          </header>

          <main class="container">
            <div id="status-banner" class="banner banner-${statusBanner.type === "err" ? "err" : statusBanner.type === "ok" ? "ok" : "info"}">
              ${escapeHtml(statusBanner.message)}
            </div>

            <section class="card">
              <div class="card-header">
                <h1 class="card-title">Sign In to EduNexus</h1>
                <span class="pill pill-warn">Login Required</span>
              </div>
              <p class="muted" style="margin-bottom:14px;">
                Select your role and enter your User ID / Email and Password to open the teaching board.
              </p>

              <form id="login-form">
                <div class="form-group">
                  <label for="login-role">Role</label>
                  <select id="login-role">
                    ${roles.map((r) => `<option value="${r}" ${r === loginRole ? "selected" : ""}>${r}</option>`).join("")}
                  </select>
                </div>

                <div class="form-group">
                  <label for="login-id">User ID / Email / Mobile</label>
                  <input id="login-id" type="text" value="${escapeHtml(loginIdInput)}" placeholder="Enter your ID, email, or phone" required />
                </div>

                <div class="form-group">
                  <label for="login-pass">Password</label>
                  <div class="password-row">
                    <input id="login-pass" type="${showPassword ? "text" : "password"}" placeholder="Enter password" required />
                    <button type="button" class="btn btn-secondary btn-sm" id="btn-toggle-pass">
                      ${showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                <div class="btn-row">
                  <button type="submit" class="btn btn-primary" id="btn-login-submit">Login & Open App</button>
                </div>
              </form>
            </section>
          </main>
        </div>
      `;

      const formEl = document.getElementById("login-form");
      const roleEl = document.getElementById("login-role");
      const idEl = document.getElementById("login-id");
      const passEl = document.getElementById("login-pass");
      const togglePassBtn = document.getElementById("btn-toggle-pass");

      if (roleEl) {
        roleEl.addEventListener("change", (e) => {
          loginRole = e.target.value;
          renderLoginView();
        });
      }
      if (idEl) {
        idEl.addEventListener("input", (e) => {
          loginIdInput = e.target.value;
        });
      }
      if (togglePassBtn) {
        togglePassBtn.addEventListener("click", () => {
          showPassword = !showPassword;
          renderLoginView();
        });
      }
      if (formEl) {
        formEl.addEventListener("submit", (e) => {
          e.preventDefault();
          const cleanId = String((idEl && idEl.value) || "").trim();
          const cleanPass = String((passEl && passEl.value) || "").trim();
          if (!cleanId || !cleanPass) {
            statusBanner = { type: "err", message: "Please enter both User ID/Email and Password." };
            renderLoginView();
            return;
          }

          state.isAuthenticated = true;
          state.authUser = {
            id: cleanId,
            role: loginRole || "Student",
            loggedInAt: Date.now()
          };
          statusBanner = { type: "ok", message: `Welcome ${cleanId} (${state.authUser.role}).` };
          persist();
          render();
        });
      }
    }

    function render() {
      if (!state.isAuthenticated) {
        renderLoginView();
        return;
      }

      const stepsHtml = Array.isArray(state.steps) && state.steps.length
        ? state.steps.map((s, idx) => `
            <div class="step-box" data-step-idx="${idx}">
              <div class="step-lang-toolbar">
                <div>
                  <span class="pill pill-blue">Step ${escapeHtml(s.step || idx + 1)}</span>
                  <strong style="margin-left:8px;">${escapeHtml(s.title || "")}</strong>
                  ${s.convertedLanguageLabel ? `<span class="pill pill-green" style="margin-left:6px;">${escapeHtml(s.convertedLanguageLabel)}</span>` : ""}
                </div>
                <div class="step-lang-controls">
                  <select class="step-lang-select" data-card-lang="${idx}">
                    ${langs.map((l) => `<option value="${escapeHtml(l.code)}" ${l.code === (s.convertedLanguage || state.selectedLanguage) ? "selected" : ""}>${escapeHtml(l.label)}</option>`).join("")}
                  </select>
                  <button type="button" class="btn btn-secondary btn-sm" data-translate-card="${idx}">Convert</button>
                </div>
              </div>
              <div class="muted"><strong>Rule:</strong> ${escapeHtml(s.rule || "")}</div>
              <div class="muted" style="margin-top:4px;"><strong>Analogy:</strong> ${escapeHtml(s.analogy || "")}</div>
              <div class="step-explanation">${escapeHtml(s.explanation || "")}</div>
            </div>
          `).join("")
        : `<div class="banner banner-info">No steps generated yet. Fill the form below and click Generate Steps.</div>`;

      const userLabel = state.authUser && state.authUser.id
        ? `${state.authUser.id} (${state.authUser.role || "User"})`
        : "Authenticated";

      root.innerHTML = `
        <div class="app-shell">
          <header class="topbar">
            <div class="topbar-left">
              <span class="brand-badge">EN</span>
              <span class="topbar-title">EduNexus Teaching Board</span>
            </div>
            <div class="topbar-actions">
              <button type="button" class="icon-btn" id="btn-custom-q">Custom Q</button>
              <button type="button" class="icon-btn" id="btn-logout">Logout</button>
            </div>
          </header>

          <main class="container">
            <div id="status-banner" class="banner banner-${statusBanner.type === "err" ? "err" : statusBanner.type === "ok" ? "ok" : "info"}">
              ${escapeHtml(statusBanner.message)}
            </div>

            <section class="card">
              <div class="card-header">
                <h1 class="card-title">Chapter & Question Input</h1>
                <span class="pill pill-green">${escapeHtml(userLabel)}</span>
              </div>

              <div class="grid-2">
                <div class="form-group">
                  <label for="inp-topic">Chapter / Topic</label>
                  <input id="inp-topic" type="text" value="${escapeHtml(state.topic)}" placeholder="e.g., Quadratic Equations" />
                </div>
                <div class="form-group">
                  <label for="inp-subject">Subject</label>
                  <input id="inp-subject" type="text" value="${escapeHtml(state.subject)}" placeholder="e.g., Mathematics" />
                </div>
              </div>

              <div class="grid-2">
                <div class="form-group">
                  <label for="sel-lang">Language</label>
                  <select id="sel-lang">
                    ${langs.map((l) => `<option value="${escapeHtml(l.code)}" ${l.code === state.selectedLanguage ? "selected" : ""}>${escapeHtml(l.label)}</option>`).join("")}
                  </select>
                </div>
                <div class="form-group">
                  <label for="sel-type">Answer Mode</label>
                  <select id="sel-type">
                    ${answerTypes.map((t) => `<option value="${escapeHtml(t.key)}" ${t.key === state.answerType ? "selected" : ""}>${escapeHtml(t.label)}</option>`).join("")}
                  </select>
                </div>
              </div>

              <div class="form-group">
                <label for="inp-custom">Custom Question (optional)</label>
                <input id="inp-custom" type="text" value="${escapeHtml(state.customQuestion)}" placeholder="Ask a specific question about this content..." />
              </div>

              <div class="form-group">
                <label for="inp-text">Chapter / Question Text</label>
                <textarea id="inp-text" rows="5" placeholder="Paste textbook passage, question, or notes here...">${escapeHtml(state.rawText)}</textarea>
              </div>

              <div class="form-group">
                <label for="inp-file">Attach Text / Markdown File (optional)</label>
                <div class="upload-bar">
                  <input id="inp-file" type="file" accept=".txt,.md,.json,.csv" />
                </div>
              </div>

              <div class="btn-row">
                <button type="button" class="btn btn-primary" id="btn-generate" ${loading ? "disabled" : ""}>
                  ${loading ? "Generating..." : "Generate Steps"}
                </button>
                <button type="button" class="btn btn-secondary" id="btn-reset-app">Reset Data</button>
              </div>
            </section>

            <section class="card">
              <div class="card-header">
                <h2 class="card-title">Teaching Steps</h2>
                <span class="muted">${Array.isArray(state.steps) ? state.steps.length : 0} cards</span>
              </div>
              <div id="steps-container">${stepsHtml}</div>
            </section>
          </main>
        </div>
      `;

      bindEvents();
      window.safeTypesetMath(document.getElementById("steps-container"));
    }

    function bindEvents() {
      const topicEl = document.getElementById("inp-topic");
      const subjEl = document.getElementById("inp-subject");
      const langEl = document.getElementById("sel-lang");
      const typeEl = document.getElementById("sel-type");
      const customEl = document.getElementById("inp-custom");
      const textEl = document.getElementById("inp-text");
      const fileEl = document.getElementById("inp-file");
      const genBtn = document.getElementById("btn-generate");
      const resetBtn = document.getElementById("btn-reset-app");
      const logoutBtn = document.getElementById("btn-logout");
      const customModalBtn = document.getElementById("btn-custom-q");

      if (topicEl) topicEl.addEventListener("input", (e) => { state.topic = e.target.value; persist(); });
      if (subjEl) subjEl.addEventListener("input", (e) => { state.subject = e.target.value; persist(); });
      if (langEl) langEl.addEventListener("change", (e) => { state.selectedLanguage = e.target.value; persist(); });
      if (typeEl) {
        typeEl.addEventListener("change", (e) => {
          const resolved = window.resolveAnswerTypePayload(e.target.value, state.customQuestion);
          state.answerType = resolved.answerType;
          if (resolved.customQuestion) state.customQuestion = resolved.customQuestion;
          persist();
        });
      }
      if (customEl) customEl.addEventListener("input", (e) => { state.customQuestion = e.target.value; persist(); });
      if (textEl) textEl.addEventListener("input", (e) => { state.rawText = e.target.value; persist(); });

      if (fileEl) {
        fileEl.addEventListener("change", async (e) => {
          const file = e.target && e.target.files && e.target.files[0];
          if (file) {
            const content = await file.text();
            state.rawText = state.rawText ? `${state.rawText}\n\n${content}` : content;
            if (!state.topic || state.topic === "Chapter Topic") {
              state.topic = file.name.replace(/\.[^.]+$/, "");
            }
            statusBanner = { type: "ok", message: `Loaded file: ${file.name}` };
            persist();
            render();
          }
          window.resetFileInputValue(e.target);
        });
      }

      if (customModalBtn) {
        customModalBtn.addEventListener("click", async () => {
          const val = await window.mobilePromptModal({
            title: "Custom Question",
            placeholder: "Type your specific question...",
            defaultValue: state.customQuestion || "",
            confirmLabel: "Use Question"
          });
          if (val !== null) {
            state.customQuestion = String(val).trim();
            state.answerType = "custom";
            persist();
            render();
          }
        });
      }

      if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
          state.isAuthenticated = false;
          statusBanner = { type: "info", message: "Logged out. Please login again." };
          persist();
          render();
        });
      }

      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          const keepAuth = { isAuthenticated: state.isAuthenticated, authUser: state.authUser };
          const fresh = store && typeof store.resetState === "function" ? store.resetState() : { ...state, steps: [] };
          state = { ...fresh, ...keepAuth };
          persist();
          statusBanner = { type: "info", message: "Chapter data reset to defaults." };
          render();
        });
      }

      if (genBtn) {
        genBtn.addEventListener("click", async () => {
          if (!engine || typeof engine.generateAISteps !== "function") {
            statusBanner = { type: "err", message: "ChapterEngine not loaded." };
            render();
            return;
          }
          const resolved = window.resolveAnswerTypePayload(state.answerType, state.customQuestion);
          loading = true;
          statusBanner = { type: "info", message: "Generating steps..." };
          render();

          const res = await engine.generateAISteps({
            topic: state.topic,
            subject: state.subject,
            rawText: state.rawText,
            languageCode: state.selectedLanguage,
            answerType: resolved.answerType,
            customQuestion: resolved.customQuestion,
            stepIndex: state.stepIndex || 0
          });

          loading = false;
          state.steps = Array.isArray(res.steps) ? res.steps : [];
          statusBanner = res.ok
            ? { type: "ok", message: `Generated ${state.steps.length} steps (${res.languageLabel}).` }
            : { type: "err", message: res.error || "Using fallback steps." };
          persist();
          render();
        });
      }

      root.querySelectorAll("[data-translate-card]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const idx = Number(btn.getAttribute("data-translate-card"));
          const selectEl = root.querySelector(`[data-card-lang="${idx}"]`);
          const targetLang = selectEl ? selectEl.value : state.selectedLanguage;
          if (!engine || typeof engine.translateStepCard !== "function" || !state.steps[idx]) return;

          btn.disabled = true;
          const out = await engine.translateStepCard(state.steps[idx], targetLang);
          btn.disabled = false;

          if (out && out.ok && out.card) {
            state.steps[idx] = out.card;
            statusBanner = { type: "ok", message: `Card ${idx + 1} converted.` };
            persist();
            render();
          } else {
            statusBanner = { type: "err", message: (out && out.error) || "Card conversion failed." };
            render();
          }
        });
      });
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", render, { once: true });
    } else {
      render();
    }
  }

  mountApp();
})();
