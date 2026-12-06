// Modular UI & Workflow Patches for app_3_2.js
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
      // Fallback for restricted mobile WebViews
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
})();
