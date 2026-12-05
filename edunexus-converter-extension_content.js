(() => {
  if (window.__EDUNEXUS_MODE_EXT_LOADED__) return;
  window.__EDUNEXUS_MODE_EXT_LOADED__ = true;

  const LANGUAGES = [
    { code: 'hi', label: 'Hindi (हिन्दी)' },
    { code: 'bn', label: 'Bengali (বাংলা)' },
    { code: 'mr', label: 'Marathi (मराठी)' },
    { code: 'ta', label: 'Tamil (தமிழ்)' },
    { code: 'te', label: 'Telugu (తెలుగు)' },
    { code: 'gu', label: 'Gujarati (ગુજરાતી)' },
    { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
    { code: 'ml', label: 'Malayalam (മലയാളം)' },
    { code: 'pa', label: 'Punjabi (ਪੰਜਾਬੀ)' },
    { code: 'ur', label: 'Urdu (اردو)' },
    { code: 'en', label: 'English' },
    { code: 'es', label: 'Spanish (Español)' },
    { code: 'fr', label: 'French (Français)' },
    { code: 'de', label: 'German (Deutsch)' },
    { code: 'ar', label: 'Arabic (العربية)' },
    { code: 'ja', label: 'Japanese (日本語)' },
    { code: 'ko', label: 'Korean (한국어)' },
    { code: 'zh-CN', label: 'Chinese (简体中文)' },
    { code: 'ru', label: 'Russian (Русский)' },
    { code: 'pt', label: 'Portuguese (Português)' }
  ];

  const SCRIPT_DIGITS = {
    hi: ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'],
    mr: ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'],
    ne: ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'],
    bn: ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'],
    pa: ['੦', '੧', '੨', '੩', '੪', '੫', '੬', '੭', '੮', '੯'],
    gu: ['૦', '૧', '૨', '૩', '૪', '૫', '૬', '૭', '૮', '૯'],
    ar: ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'],
    ur: ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'],
    fa: ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'],
    en: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
  };

  const SYMBOL_ALT_MAP = {
    '=': '≈',
    '+': '⊕',
    '-': '−',
    '*': '×',
    '/': '÷',
    '^': '↑',
    '<': '≪',
    '>': '≫',
    '&': '＆',
    '%': '％',
    '#': '＃',
    '@': '＠',
    '!': '！',
    '?': '？',
    ':': '：',
    ';': '；'
  };

  let targetLang = 'hi';
  let isBusy = false;
  let statusText = '';
  const originals = new WeakMap();
  const layers = new WeakMap();

  function getTargetStepBoxes() {
    const boxes = Array.from(document.querySelectorAll('.step-box'));
    return boxes.filter(b => !b.closest('#edunexus-ext-toolbar'));
  }

  function ensureOriginal(el) {
    if (!originals.has(el)) {
      originals.set(el, el.innerHTML);
    }
    return originals.get(el);
  }

  function ensureLayer(el) {
    if (!layers.has(el)) {
      layers.set(el, { word: null, number: null, symbol: null });
    }
    return layers.get(el);
  }

  function convertNumbersOnly(text, langCode) {
    const digits = SCRIPT_DIGITS[langCode];
    return String(text || '').replace(/\d/g, d => {
      const n = Number(d);
      if (!digits) return String.fromCharCode(0xFF10 + n);
      return digits[n] || d;
    });
  }

  function convertSymbolsOnly(text, langCode) {
    return String(text || '').replace(/[^\p{L}\p{N}\s]/gu, sym => {
      if (langCode === 'ar' || langCode === 'ur') {
        if (sym === '?') return '؟';
        if (sym === ',') return '،';
        if (sym === ';') return '؛';
      }
      return SYMBOL_ALT_MAP[sym] || sym;
    });
  }

  async function translateFree(text, langCode) {
    const str = String(text || '');
    if (!str.trim() || !langCode || langCode === 'en') return str;
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(langCode)}&dt=t&q=${encodeURIComponent(str)}`;
    const res = await fetch(url);
    const json = await res.json();
    if (Array.isArray(json) && Array.isArray(json[0])) {
      return json[0].map(seg => (Array.isArray(seg) && seg[0] ? String(seg[0]) : '')).join('');
    }
    return str;
  }

  async function convertWordsInTextNode(text, langCode) {
    const str = String(text || '');
    if (!str.trim()) return str;
    const regex = /([\p{L}]+|[^\p{L}]+)/gu;
    const tokens = [];
    const wordIdx = [];
    const words = [];
    let m;
    while ((m = regex.exec(str)) !== null) {
      const seg = m[0];
      const isWord = /^[\p{L}]+$/u.test(seg);
      tokens.push({ isWord, val: seg });
      if (isWord) {
        wordIdx.push(tokens.length - 1);
        words.push(seg);
      }
    }
    if (!words.length) return str;
    const SEP = ' ||| ';
    const translated = await translateFree(words.join(SEP), langCode);
    const parts = translated.split(/\s*\|\|\|\s*/);
    if (parts.length === words.length) {
      wordIdx.forEach((idx, i) => {
        tokens[idx].val = parts[i].trim() || tokens[idx].val;
      });
      return tokens.map(t => t.val).join('');
    }
    return await translateFree(str, langCode);
  }

  function transformHtmlByMode(htmlStr, mode, langCode, wordMap) {
    const tpl = document.createElement('template');
    tpl.innerHTML = htmlStr;
    const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      textNodes.push(node);
    }

    textNodes.forEach((tn, i) => {
      const origVal = tn.nodeValue || '';
      if (!origVal.trim()) return;
      if (mode === 'number') {
        tn.nodeValue = convertNumbersOnly(origVal, langCode);
      } else if (mode === 'symbol') {
        tn.nodeValue = convertSymbolsOnly(origVal, langCode);
      } else if (mode === 'word' && wordMap && typeof wordMap[i] === 'string') {
        tn.nodeValue = wordMap[i];
      }
    });

    return tpl.innerHTML;
  }

  function composeHtmlFromLayers(origHtml, layerObj) {
    const tpl = document.createElement('template');
    tpl.innerHTML = origHtml;

    const getTextList = html => {
      const t = document.createElement('template');
      t.innerHTML = html;
      const w = document.createTreeWalker(t.content, NodeFilter.SHOW_TEXT, null);
      const arr = [];
      let n;
      while ((n = w.nextNode())) arr.push(n.nodeValue || '');
      return arr;
    };

    const wordTexts = layerObj.word ? getTextList(layerObj.word) : null;
    const numTexts = layerObj.number ? getTextList(layerObj.number) : null;
    const symTexts = layerObj.symbol ? getTextList(layerObj.symbol) : null;

    const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT, null);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);

    nodes.forEach((tn, idx) => {
      let val = wordTexts && typeof wordTexts[idx] === 'string' ? wordTexts[idx] : (tn.nodeValue || '');
      if (numTexts && typeof numTexts[idx] === 'string') {
        const nums = numTexts[idx].match(/[\p{N}]+/gu) || [];
        let k = 0;
        val = val.replace(/\d+/g, m => nums[k++] || m);
      }
      if (symTexts && typeof symTexts[idx] === 'string') {
        const syms = symTexts[idx].match(/[^\p{L}\p{N}\s]+/gu) || [];
        let k = 0;
        val = val.replace(/[^\p{L}\p{N}\s]+/gu, s => syms[k++] || s);
      }
      tn.nodeValue = val;
    });

    return tpl.innerHTML;
  }

  async function runMode(mode) {
    const boxes = getTargetStepBoxes();
    if (!boxes.length) {
      statusText = 'Generated step answer (.step-box) nahi mila.';
      updateBar();
      return;
    }

    isBusy = true;
    statusText = `${mode.toUpperCase()} mode apply ho raha hai (${targetLang})...`;
    updateBar();

    try {
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        const origHtml = ensureOriginal(box);
        const layerObj = ensureLayer(box);

        if (mode === 'number') {
          layerObj.number = transformHtmlByMode(origHtml, 'number', targetLang, null);
        } else if (mode === 'symbol') {
          layerObj.symbol = transformHtmlByMode(origHtml, 'symbol', targetLang, null);
        } else if (mode === 'word') {
          statusText = `Word mode: Step ${i + 1}/${boxes.length}...`;
          updateBar();
          const tpl = document.createElement('template');
          tpl.innerHTML = origHtml;
          const w = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT, null);
          const tNodes = [];
          let cur;
          while ((cur = w.nextNode())) tNodes.push(cur);
          const wMap = [];
          for (const tn of tNodes) {
            wMap.push(await convertWordsInTextNode(tn.nodeValue || '', targetLang));
          }
          layerObj.word = transformHtmlByMode(origHtml, 'word', targetLang, wMap);
        }

        box.innerHTML = composeHtmlFromLayers(origHtml, layerObj);
      }
      statusText = `${mode.toUpperCase()} mode updated (${targetLang}). Baaki modes unchanged.`;
    } catch (err) {
      statusText = `Error: ${err && err.message ? err.message : String(err)}`;
    } finally {
      isBusy = false;
      updateBar();
    }
  }

  function resetAll() {
    const boxes = getTargetStepBoxes();
    boxes.forEach(box => {
      if (originals.has(box)) {
        box.innerHTML = originals.get(box);
      }
      layers.delete(box);
    });
    statusText = 'Original generated answer restore ho gaya.';
    updateBar();
  }

  function ensureBar() {
    const boxes = getTargetStepBoxes();
    if (!boxes.length) return null;
    const parent = boxes[0].parentElement;
    if (!parent) return null;

    let bar = document.getElementById('edunexus-ext-toolbar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'edunexus-ext-toolbar';
      bar.style.cssText = 'margin:10px 0 12px; padding:10px; border:1px solid #cbd5e1; border-radius:10px; background:#f8fafc; display:flex; flex-wrap:wrap; gap:8px; align-items:center;';
      parent.insertBefore(bar, boxes[0]);
    }
    return bar;
  }

  function updateBar() {
    const bar = ensureBar();
    if (!bar) return;

    bar.innerHTML = `
      <select id="extLangSelect" style="padding:6px 8px; border-radius:6px; border:1px solid #94a3b8; background:#fff;">
        ${LANGUAGES.map(l => `<option value="${l.code}" ${targetLang === l.code ? 'selected' : ''}>${l.label}</option>`).join('')}
      </select>
      <button type="button" id="extBtnWord" ${isBusy ? 'disabled' : ''} style="padding:6px 10px; border-radius:6px; border:none; background:#2563eb; color:#fff; cursor:pointer;">1. Word Mode</button>
      <button type="button" id="extBtnNumber" ${isBusy ? 'disabled' : ''} style="padding:6px 10px; border-radius:6px; border:none; background:#0f766e; color:#fff; cursor:pointer;">2. Number Mode</button>
      <button type="button" id="extBtnSymbol" ${isBusy ? 'disabled' : ''} style="padding:6px 10px; border-radius:6px; border:none; background:#7c3aed; color:#fff; cursor:pointer;">3. Symbol Mode</button>
      <button type="button" id="extBtnReset" ${isBusy ? 'disabled' : ''} style="padding:6px 10px; border-radius:6px; border:1px solid #cbd5e1; background:#fff; color:#111827; cursor:pointer;">Reset</button>
      ${statusText ? `<span style="font-size:12px; color:#334155;">${statusText}</span>` : ''}
    `;

    const sel = document.getElementById('extLangSelect');
    if (sel) sel.addEventListener('change', e => { targetLang = e.target.value; });

    const bW = document.getElementById('extBtnWord');
    if (bW) bW.addEventListener('click', () => runMode('word'));

    const bN = document.getElementById('extBtnNumber');
    if (bN) bN.addEventListener('click', () => runMode('number'));

    const bS = document.getElementById('extBtnSymbol');
    if (bS) bS.addEventListener('click', () => runMode('symbol'));

    const bR = document.getElementById('extBtnReset');
    if (bR) bR.addEventListener('click', resetAll);
  }

  const observer = new MutationObserver(() => {
    ensureBar();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  setTimeout(updateBar, 300);
})();
