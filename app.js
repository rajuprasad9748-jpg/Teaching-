/**
 * EduNexus OCR & Step Teaching — Language-Synchronized Pipeline
 * Rule:
 * 1. Detect language directly from uploaded file / OCR text (or TXT content).
 * 2. Lock that detected language as the target output language for teaching.
 * 3. When "Selected step teach karein" is clicked, generate step-by-step teaching
 *    STRICTLY in that same detected/selected language (sending `targetLanguage` to backend LLM).
 */

const LANG_META = {
  hi: {
    code: "hi",
    label: "Hindi (हिन्दी)",
    tesseract: "hin+eng",
    heading: "चरण-दर-चरण शिक्षण परिणाम",
    step1Title: "चरण 1 — मुख्य अवधारणा (Core Concept)",
    step2Title: "चरण 2 — नियम / सूत्र और व्याख्या (Rule / Formula & Explanation)",
    step3Title: "चरण 3 — व्यावहारिक उदाहरण और अभ्यास (Example & Practice)",
    explainPrefix: "अपलोड की गई सामग्री के आधार पर इस विषय को सरल शब्दों में समझते हैं:",
    rulePrefix: "मुख्य नियम या सूत्र:",
    examplePrefix: "उदाहरण:",
    sourceLabel: "विश्लेषित सामग्री"
  },
  bn: {
    code: "bn",
    label: "Bengali (বাংলা)",
    tesseract: "ben+eng",
    heading: "ধাপে ধাপে পাঠ্য বিশ্লেষণ (Step-by-Step Teaching)",
    step1Title: "ধাপ ১ — মূল ধারণা (Core Concept)",
    step2Title: "ধাপ ২ — নিয়ম / সূত্র ও ব্যাখ্যা (Rule / Formula & Explanation)",
    step3Title: "ধাপ ৩ — উদাহরণ ও অনুশীলন (Example & Practice)",
    explainPrefix: "আপলোড করা বিষয়বস্তু অনুযায়ী মূল বিষয়টি সহজভাবে বুঝে নেওয়া যাক:",
    rulePrefix: "প্রধান নিয়ম বা সূত্র:",
    examplePrefix: "উদাহরণ:",
    sourceLabel: "বিশ্লেষিত বিষয়বস্তু"
  },
  mr: {
    code: "mr",
    label: "Marathi (मराठी)",
    tesseract: "mar+eng",
    heading: "टप्प्याटप्प्याने अध्यापन निकाल",
    step1Title: "टप्पा १ — मुख्य संकल्पना",
    step2Title: "टप्पा २ — नियम / सूत्र आणि स्पष्टीकरण",
    step3Title: "टप्पा ३ — उदाहरण आणि सराव",
    explainPrefix: "अपलोड केलेल्या मजकुरावर आधारित मुख्य भाग सोप्या भाषेत पाहूया:",
    rulePrefix: "मुख्य नियम किंवा सूत्र:",
    examplePrefix: "उदाहरण:",
    sourceLabel: "विश्लेषित मजकूर"
  },
  gu: {
    code: "gu",
    label: "Gujarati (ગુજરાતી)",
    tesseract: "guj+eng",
    heading: "તબક્કાવાર શિક્ષણ પરિણામ",
    step1Title: "તબક્કો ૧ — મુખ્ય ખ્યાલ",
    step2Title: "તબક્કો ૨ — નિયમ / સૂત્ર અને સમજૂતી",
    step3Title: "તબક્કો ૩ — ઉદાહરણ અને મહાવરો",
    explainPrefix: "અપલોડ કરેલી સામગ્રી મુજબ મુખ્ય વિષય સરળ રીતે સમજીએ:",
    rulePrefix: "મુખ્ય નિયમ અથવા સૂત્ર:",
    examplePrefix: "ઉદાહરણ:",
    sourceLabel: "વિશ્લેષિત સામગ્રી"
  },
  ta: {
    code: "ta",
    label: "Tamil (தமிழ்)",
    tesseract: "tam+eng",
    heading: "படிப்படியான கற்பித்தல் விளக்கம்",
    step1Title: "படி 1 — அடிப்படை கருத்து",
    step2Title: "படி 2 — விதி / சூத்திரம் மற்றும் விளக்கம்",
    step3Title: "படி 3 — எடுத்துக்காட்டு மற்றும் பயிற்சி",
    explainPrefix: "பதிவேற்றப்பட்ட உள்ளடக்கத்தின் அடிப்படையில் முக்கிய கருத்தை எளிமையாகப் பார்ப்போம்:",
    rulePrefix: "முக்கிய விதி அல்லது சூத்திரம்:",
    examplePrefix: "எடுத்துக்காட்டு:",
    sourceLabel: "பகுப்பாய்வு செய்யப்பட்ட உள்ளடக்கம்"
  },
  te: {
    code: "te",
    label: "Telugu (తెలుగు)",
    tesseract: "tel+eng",
    heading: "దశలవారీ బోధనా ఫలితం",
    step1Title: "దశ 1 — ప్రధాన భావన",
    step2Title: "దశ 2 — నియమం / సూత్రం మరియు వివరణ",
    step3Title: "దశ 3 — ఉదాహరణ మరియు అభ్యాసం",
    explainPrefix: "అప్‌లోడ్ చేసిన విషయాన్ని బట్టి ప్రధాన అంశాన్ని సులభంగా అర్థం చేసుకుందాం:",
    rulePrefix: "ప్రధాన నియమం లేదా సూత్రం:",
    examplePrefix: "ఉదాహరణ:",
    sourceLabel: "విశ్లేషించిన విషయం"
  },
  kn: {
    code: "kn",
    label: "Kannada (ಕನ್ನಡ)",
    tesseract: "kan+eng",
    heading: "ಹಂತ ಹಂತದ ಬೋಧನಾ ವಿವರಣೆ",
    step1Title: "ಹಂತ 1 — ಮೂಲ ಪರಿಕಲ್ಪನೆ",
    step2Title: "ಹಂತ 2 — ನಿಯಮ / ಸೂತ್ರ ಮತ್ತು ವಿವರಣೆ",
    step3Title: "ಹಂತ 3 — ಉದಾಹರಣೆ ಮತ್ತು ಅಭ್ಯಾಸ",
    explainPrefix: "ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ ವಿಷಯದ ಆಧಾರದ ಮೇಲೆ ಮುಖ್ಯ ಅಂಶವನ್ನು ಸರಳವಾಗಿ ತಿಳಿಯೋಣ:",
    rulePrefix: "ಮುಖ್ಯ ನಿಯಮ ಅಥವಾ ಸೂತ್ರ:",
    examplePrefix: "ಉದಾಹರಣೆ:",
    sourceLabel: "ವಿಶ್ಲೇಷಿಸಿದ ವಿಷಯ"
  },
  ur: {
    code: "ur",
    label: "Urdu (اردو)",
    tesseract: "urd+eng",
    heading: "مرحلہ وار تدریسی نتیجہ",
    step1Title: "مرحلہ 1 — بنیادی تصور",
    step2Title: "مرحلہ 2 — اصول / فارمولا اور وضاحت",
    step3Title: "مرحلہ 3 — مثال اور مشق",
    explainPrefix: "اپ لوڈ کیے گئے متن کے مطابق اہم نکتے کو آسان الفاظ میں سمجھتے ہیں:",
    rulePrefix: "اہم اصول یا فارمولا:",
    examplePrefix: "مثال:",
    sourceLabel: "تجزیہ شدہ متن"
  },
  en: {
    code: "en",
    label: "English",
    tesseract: "eng",
    heading: "Step-by-Step Teaching Result",
    step1Title: "Step 1 — Core Concept",
    step2Title: "Step 2 — Rule / Formula & Explanation",
    step3Title: "Step 3 — Worked Example & Practice",
    explainPrefix: "Based on your uploaded material, let's break down the core idea clearly:",
    rulePrefix: "Key Rule or Formula:",
    examplePrefix: "Example:",
    sourceLabel: "Analyzed Content"
  }
};

const state = {
  items: [], // { id, name, file, dataUrl, text }
  lockedLanguage: null, // e.g., "hi", "bn", "en" once detected from OCR/file
  cropTargetId: null,
  cropSourceImg: null
};

const els = {
  sourceType: document.getElementById("sourceType"),
  answerType: document.getElementById("answerType"),
  manualLangOverride: document.getElementById("manualLangOverride"),
  detectedLangLabel: document.getElementById("detectedLangLabel"),
  langSyncHint: document.getElementById("langSyncHint"),
  langStatusDot: document.getElementById("langStatusDot"),
  fileInput: document.getElementById("fileInput"),
  filePickerLabel: document.getElementById("filePickerLabel"),
  fileList: document.getElementById("fileList"),
  statusBanner: document.getElementById("statusBanner"),
  chapterContent: document.getElementById("chapterContent"),
  folderName: document.getElementById("folderName"),
  fileReadOcrBtn: document.getElementById("fileReadOcrBtn"),
  teachSelectedBtn: document.getElementById("teachSelectedBtn"),
  teachingOutputSection: document.getElementById("teachingOutputSection"),
  outputLangBadge: document.getElementById("outputLangBadge"),
  outputTitle: document.getElementById("outputTitle"),
  teachingResultBody: document.getElementById("teachingResultBody"),
  copyResultBtn: document.getElementById("copyResultBtn"),
  addCropBtn: document.getElementById("addCropBtn"),
  cropModal: document.getElementById("cropModal"),
  closeCropModal: document.getElementById("closeCropModal"),
  cancelCropBtn: document.getElementById("cancelCropBtn"),
  applyCropBtn: document.getElementById("applyCropBtn"),
  cropCanvas: document.getElementById("cropCanvas"),
  cropZoom: document.getElementById("cropZoom")
};

/**
 * Detects dominant script/language from text.
 */
function detectLanguageFromText(text) {
  if (!text || !text.trim()) return null;

  const counts = {
    bn: (text.match(/[ঀ-৿]/g) || []).length,
    gu: (text.match(/[઀-૿]/g) || []).length,
    ta: (text.match(/[஀-௿]/g) || []).length,
    te: (text.match(/[ఀ-౿]/g) || []).length,
    kn: (text.match(/[ಀ-೿]/g) || []).length,
    ur: (text.match(/[؀-ۿ]/g) || []).length,
    devanagari: (text.match(/[ऀ-ॿ]/g) || []).length,
    latin: (text.match(/[A-Za-z]/g) || []).length
  };

  if (counts.bn > 0 && counts.bn >= counts.latin * 0.5) return "bn";
  if (counts.gu > 0 && counts.gu >= counts.latin * 0.5) return "gu";
  if (counts.ta > 0 && counts.ta >= counts.latin * 0.5) return "ta";
  if (counts.te > 0 && counts.te >= counts.latin * 0.5) return "te";
  if (counts.kn > 0 && counts.kn >= counts.latin * 0.5) return "kn";
  if (counts.ur > 0 && counts.ur >= counts.latin * 0.5) return "ur";

  if (counts.devanagari > 0 && counts.devanagari >= counts.latin * 0.5) {
    // Marathi often uses 'ळ', 'ऱ', or specific words; default Devanagari to Hindi unless Marathi markers dominate
    const marathiMarkers = (text.match(/(आहे|आणि|नाही|करणे|मध्ये|साठी|हा|ही|हे)/g) || []).length;
    return marathiMarkers >= 2 ? "mr" : "hi";
  }

  if (counts.latin > 0) return "en";
  return null;
}

/**
 * Infers initial language hint from filename if present.
 */
function detectLanguageFromFileName(name) {
  const lower = (name || "").toLowerCase();
  if (lower.includes("hindi") || lower.includes("_hi") || lower.includes("-hi")) return "hi";
  if (lower.includes("bengali") || lower.includes("bangla") || lower.includes("_bn")) return "bn";
  if (lower.includes("marathi") || lower.includes("_mr")) return "mr";
  if (lower.includes("gujarati") || lower.includes("_gu")) return "gu";
  if (lower.includes("tamil") || lower.includes("_ta")) return "ta";
  if (lower.includes("telugu") || lower.includes("_te")) return "te";
  if (lower.includes("kannada") || lower.includes("_kn")) return "kn";
  if (lower.includes("urdu") || lower.includes("_ur")) return "ur";
  return null;
}

function getEffectiveTargetLanguage() {
  const overrideVal = els.manualLangOverride.value;
  if (overrideVal && overrideVal !== "auto") {
    return overrideVal;
  }
  if (state.lockedLanguage) {
    return state.lockedLanguage;
  }
  const fromTextarea = detectLanguageFromText(els.chapterContent.value);
  return fromTextarea || "en";
}

function syncLanguageUI(lockedLangCode) {
  if (lockedLangCode) {
    state.lockedLanguage = lockedLangCode;
  }
  const effectiveCode = getEffectiveTargetLanguage();
  const meta = LANG_META[effectiveCode] || LANG_META.en;

  els.detectedLangLabel.textContent = meta.label;
  els.langStatusDot.classList.toggle("active", Boolean(state.lockedLanguage || els.manualLangOverride.value !== "auto"));
  els.langSyncHint.textContent = `OCR / File language synced: ${meta.label}. "Selected step teach karein" ka result isi language mein aayega.`;
}

function setStatus(message, type = "info") {
  els.statusBanner.textContent = message;
  els.statusBanner.classList.remove("success", "error");
  if (type === "success") els.statusBanner.classList.add("success");
  if (type === "error") els.statusBanner.classList.add("error");
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result || "");
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

function renderFileList() {
  els.fileList.innerHTML = "";
  if (state.items.length === 0) {
    els.filePickerLabel.textContent = "No file chosen";
    return;
  }

  els.filePickerLabel.textContent = `${state.items.length} file(s) selected`;

  state.items.forEach((item) => {
    const li = document.createElement("li");
    li.className = "file-chip";

    const info = document.createElement("div");
    info.className = "file-chip-info";

    if (item.dataUrl && item.file?.type?.startsWith("image/")) {
      const img = document.createElement("img");
      img.src = item.dataUrl;
      img.alt = item.name;
      img.className = "file-thumb";
      info.appendChild(img);
    }

    const span = document.createElement("span");
    span.className = "file-chip-name";
    span.textContent = item.name;
    info.appendChild(span);

    const actions = document.createElement("div");
    actions.className = "file-chip-actions";

    if (item.file?.type?.startsWith("image/")) {
      const cropBtn = document.createElement("button");
      cropBtn.type = "button";
      cropBtn.className = "chip-btn";
      cropBtn.textContent = "Crop";
      cropBtn.addEventListener("click", () => openCropModal(item.id));
      actions.appendChild(cropBtn);
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "chip-btn";
    delBtn.textContent = "×";
    delBtn.title = "Remove file";
    delBtn.addEventListener("click", () => {
      state.items = state.items.filter((x) => x.id !== item.id);
      renderFileList();
    });
    actions.appendChild(delBtn);

    li.appendChild(info);
    li.appendChild(actions);
    els.fileList.appendChild(li);
  });
}

async function handleFilesSelected(fileListObj) {
  const files = Array.from(fileListObj || []);
  if (!files.length) return;

  for (const file of files) {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const entry = {
      id,
      name: file.name,
      file,
      dataUrl: null,
      text: ""
    };

    if (file.type.startsWith("image/")) {
      entry.dataUrl = await readFileAsDataUrl(file);
    } else if (file.type === "text/plain" || file.name.toLowerCase().endsWith(".txt")) {
      entry.text = await readFileAsText(file);
    }

    state.items.push(entry);

    const hintLang = detectLanguageFromFileName(file.name);
    if (hintLang && !state.lockedLanguage) {
      syncLanguageUI(hintLang);
    }
  }

  renderFileList();
  setStatus(`${files.length} file attach ho gayi. Ab "File Read / OCR" dabayein.`, "info");
}

function openCropModal(itemId) {
  const target = state.items.find((x) => x.id === itemId);
  if (!target || !target.dataUrl) return;

  state.cropTargetId = itemId;
  const img = new Image();
  img.onload = () => {
    state.cropSourceImg = img;
    els.cropZoom.value = 85;
    drawCropPreview();
    els.cropModal.hidden = false;
  };
  img.src = target.dataUrl;
}

function drawCropPreview() {
  const img = state.cropSourceImg;
  if (!img) return;
  const ratio = Number(els.cropZoom.value) / 100;
  const cropW = Math.max(40, img.width * ratio);
  const cropH = Math.max(40, img.height * ratio);
  const sx = (img.width - cropW) / 2;
  const sy = (img.height - cropH) / 2;

  els.cropCanvas.width = Math.min(460, cropW);
  els.cropCanvas.height = Math.round((els.cropCanvas.width / cropW) * cropH);

  const ctx = els.cropCanvas.getContext("2d");
  ctx.clearRect(0, 0, els.cropCanvas.width, els.cropCanvas.height);
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, els.cropCanvas.width, els.cropCanvas.height);
}

function applyCrop() {
  const target = state.items.find((x) => x.id === state.cropTargetId);
  const img = state.cropSourceImg;
  if (!target || !img) return;

  const ratio = Number(els.cropZoom.value) / 100;
  const cropW = Math.max(40, img.width * ratio);
  const cropH = Math.max(40, img.height * ratio);
  const sx = (img.width - cropW) / 2;
  const sy = (img.height - cropH) / 2;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = Math.round(cropW);
  outCanvas.height = Math.round(cropH);
  const ctx = outCanvas.getContext("2d");
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, outCanvas.width, outCanvas.height);

  target.dataUrl = outCanvas.toDataURL("image/jpeg", 0.92);
  if (!target.name.startsWith("cropped_")) {
    target.name = `cropped_${target.name}`;
  }
  renderFileList();
  closeCrop();
  setStatus(`Cropped photo save ho gayi: ${target.name}`, "success");
}

function closeCrop() {
  els.cropModal.hidden = true;
  state.cropTargetId = null;
  state.cropSourceImg = null;
}

/**
 * Runs OCR / File Reading and automatically syncs detected language.
 */
async function runOcrAndFileRead() {
  if (state.items.length === 0 && !els.chapterContent.value.trim()) {
    setStatus("Pehle koi photo, PDF, TXT upload karein ya text paste karein.", "error");
    return;
  }

  setStatus("OCR / File Read chal raha hai... Uploaded language detect ki ja rahi hai.", "info");
  const collectedTexts = [];

  for (let i = 0; i < state.items.length; i++) {
    const item = state.items[i];
    setStatus(`Reading (${i + 1}/${state.items.length}): ${item.name}...`, "info");

    if (item.text && item.text.trim()) {
      collectedTexts.push(item.text.trim());
      continue;
    }

    if (item.dataUrl && typeof window.Tesseract !== "undefined") {
      try {
        const activeLang = getEffectiveTargetLanguage();
        const tessLang = (LANG_META[activeLang] && LANG_META[activeLang].tesseract) || "hin+eng+ben+tam+tel+kan+mar+guj";
        const { data } = await window.Tesseract.recognize(item.dataUrl, tessLang);
        if (data && data.text && data.text.trim()) {
          item.text = data.text.trim();
          collectedTexts.push(item.text);
        }
      } catch (err) {
        console.warn("Client OCR fallback triggered for:", item.name, err);
      }
    }
  }

  const finalExtractedText = collectedTexts.join("

---

").trim();

  if (finalExtractedText) {
    els.chapterContent.value = finalExtractedText;
  }

  const sourceForLang = finalExtractedText || els.chapterContent.value;
  const detectedLang = detectLanguageFromText(sourceForLang) || detectLanguageFromFileName(state.items[0]?.name) || "en";
  syncLanguageUI(detectedLang);

  const langLabel = LANG_META[detectedLang]?.label || detectedLang;
  setStatus(
    `OCR / File Read complete! Language detected: ${langLabel}. Ab "Selected step teach karein" dabayein — result ${langLabel} mein aayega.`,
    "success"
  );
}

/**
 * Generates step-by-step teaching strictly in the detected/selected target language.
 */
async function generateTeachingInSyncedLanguage() {
  const rawContent = els.chapterContent.value.trim();
  if (!rawContent) {
    setStatus("Pehle OCR / File Read karke content laayein ya text likhein.", "error");
    return;
  }

  const targetLangCode = detectLanguageFromText(rawContent) || getEffectiveTargetLanguage();
  syncLanguageUI(targetLangCode);
  const meta = LANG_META[targetLangCode] || LANG_META.en;
  const mode = els.answerType.value;

  setStatus(`${meta.label} mein step-by-step teaching generate ho rahi hai...`, "info");

  // Optional backend integration hook:
  // Always pass `language: targetLangCode` and `languageName: meta.label` so server LLM replies in exact language.
  try {
    const response = await fetch("/api/teach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: rawContent,
        answerType: mode,
        folderName: els.folderName.value,
        language: targetLangCode,
        languageName: meta.label,
        strictLanguageMatch: true
      })
    });

    if (response.ok) {
      const data = await response.json();
      if (data && data.html) {
        renderTeachingOutput(meta, data.html);
        setStatus(`Teaching ready (${meta.label}).`, "success");
        return;
      }
    }
  } catch (_) {
    // Offline / local preview fallback in the exact same language
  }

  const excerpt = rawContent.length > 260 ? `${rawContent.slice(0, 260)}...` : rawContent;
  const generatedHtml = `
    <div class="step-box">
      <strong>${meta.step1Title}</strong>
      <p>${meta.explainPrefix}</p>
      <p><em>${meta.sourceLabel}:</em> "${escapeHtml(excerpt)}"</p>
    </div>
    <div class="step-box">
      <strong>${meta.step2Title}</strong>
      <p>${meta.rulePrefix} ${buildLocalizedRule(targetLangCode)}</p>
    </div>
    <div class="step-box">
      <strong>${meta.step3Title}</strong>
      <p>${meta.examplePrefix} ${buildLocalizedExample(targetLangCode)}</p>
    </div>
  `;

  renderTeachingOutput(meta, generatedHtml);
  setStatus(`Result ${meta.label} mein generate ho gaya hai.`, "success");
}

function buildLocalizedRule(lang) {
  const rules = {
    hi: "प्रश्न या अवधारणा के दिए गए तथ्यों को पहचानें, संबंधित नियम/सूत्र लिखें और क्रमवार हल करें।",
    bn: "প্রদত্ত তথ্য ও মূল সূত্র চিহ্নিত করে ধাপে ধাপে সমাধান বা ধারণাটি স্পষ্ট করুন।",
    mr: "दिलेले घटक आणि योग्य नियम/सूत्र ओळखून पायरीपायरीने उत्तर तयार करा।",
    gu: "આપેલા મુદ્દાઓ અને યોગ્ય નિયમ/સૂત્રને ઓળખીને તબક્કાવાર સમજૂતી આપો।",
    ta: "கொடுக்கப்பட்ட தரவுகள் மற்றும் பொருத்தமான விதி/சூத்திரத்தைக் கொண்டு படிப்படியாக விளக்குங்கள்.",
    te: "ఇచ్చిన అంశాలు మరియు సరైన నియమం/సూత్రంతో దశలవారీగా విశ్లేషించండి.",
    kn: "ನೀಡಿದ ಅಂಶಗಳು ಮತ್ತು ಸರಿಯಾದ ನಿಯಮ/ಸೂತ್ರದೊಂದಿಗೆ ಹಂತ ಹಂತವಾಗಿ ವಿವರಿಸಿ.",
    ur: "دیے گئے نکات اور درست اصول/فارمولے کی مدد سے مرحلہ وار وضاحت کریں۔",
    en: "Identify the given facts, state the applicable rule or formula, and solve step by step without skipping steps."
  };
  return rules[lang] || rules.en;
}

function buildLocalizedExample(lang) {
  const examples = {
    hi: "यदि किसी नियम को छोटे भागों में बाँटकर जाँचा जाए, तो गलती की संभावना कम हो जाती है और मुख्य अवधारणा स्पष्ट रहती है।",
    bn: "একটি বড় ধারণাকে ছোট ছোট ধাপে ভাগ করে যাচাই করলে ভুলের সম্ভাবনা কমে এবং মূল বিষয় সহজে বোঝা যায়।",
    mr: "एखादा मोठा विषय लहान टप्प्यांत विभागून तपासल्यास चुका कमी होतात आणि संकल्पना स्पष्ट होते।",
    gu: "કોઈપણ મુદ્દાને નાના તબક્કાઓમાં વહેંચીને સમજવાથી ભૂલ થવાની શક્યતા ઓછી થાય છે.",
    ta: "ஒரு கருத்தைச் சிறிய படிகளாகப் பிரித்துப் பார்க்கும்போது பிழைகள் குறைந்து தெளிவு கிடைக்கும்.",
    te: "ఒక అంశాన్ని చిన్న దశలుగా విభజించి పరిశీలిస్తే తప్పులు తగ్గి స్పష్టత వస్తుంది.",
    kn: "ಒಂದು ವಿಷಯವನ್ನು ಸಣ್ಣ ಹಂತಗಳಾಗಿ ವಿಂಗಡಿಸಿ ವಿಶ್ಲೇಷಿಸಿದರೆ ತಪ್ಪುಗಳು ಕಡಿಮೆಯಾಗಿ ಸ್ಪಷ್ಟತೆ ಮೂಡುತ್ತದೆ.",
    ur: "جب کسی موضوع کو چھوٹے حصوں میں بانٹ کر سمجھا جاتا ہے تو غلطی کا امکان کم اور سمجھ واضح ہوتی ہے۔",
    en: "Breaking a problem into smaller checkpoints reduces mistakes and makes the underlying logic clear."
  };
  return examples[lang] || examples.en;
}

function renderTeachingOutput(meta, html) {
  els.outputLangBadge.textContent = `Language: ${meta.label}`;
  els.outputTitle.textContent = meta.heading;
  els.teachingResultBody.innerHTML = html;
  els.teachingOutputSection.hidden = false;
  els.teachingOutputSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function escapeHtml(str) {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Event Listeners
els.fileInput.addEventListener("change", (e) => handleFilesSelected(e.target.files));
els.addCropBtn.addEventListener("click", () => {
  const firstImg = state.items.find((x) => x.dataUrl);
  if (firstImg) {
    openCropModal(firstImg.id);
  } else {
    els.fileInput.click();
  }
});

els.cropZoom.addEventListener("input", drawCropPreview);
els.closeCropModal.addEventListener("click", closeCrop);
els.cancelCropBtn.addEventListener("click", closeCrop);
els.applyCropBtn.addEventListener("click", applyCrop);

els.fileReadOcrBtn.addEventListener("click", runOcrAndFileRead);
els.teachSelectedBtn.addEventListener("click", generateTeachingInSyncedLanguage);

els.manualLangOverride.addEventListener("change", () => {
  syncLanguageUI(state.lockedLanguage);
});

els.chapterContent.addEventListener("input", () => {
  if (!state.lockedLanguage && els.manualLangOverride.value === "auto") {
    const detected = detectLanguageFromText(els.chapterContent.value);
    if (detected) syncLanguageUI(detected);
  }
});

els.copyResultBtn.addEventListener("click", async () => {
  const plain = els.teachingResultBody.innerText || "";
  if (!plain) return;
  try {
    await navigator.clipboard.writeText(plain);
    setStatus("Teaching result clipboard mein copy ho gaya.", "success");
  } catch (_) {
    setStatus("Copy nahi ho saka, manually select karke copy karein.", "error");
  }
});

// Initial sync
syncLanguageUI(null);
