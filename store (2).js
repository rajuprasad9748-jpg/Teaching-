(function () {
  const STORAGE_KEY = 'edunexus_teaching_app_v1';

  const PERMISSION_CATALOG = [
    { key: 'view_students', label: 'View Students' },
    { key: 'edit_students', label: 'Edit Students' },
    { key: 'delete_students', label: 'Archive / Delete Students' },
    { key: 'assign_students', label: 'Assign Students to Staff' },
    { key: 'view_teachers', label: 'View Teachers' },
    { key: 'edit_teachers', label: 'Edit Teachers' },
    { key: 'delete_teachers', label: 'Archive / Delete Teachers' },
    { key: 'manage_staff', label: 'Add & Manage Staff' },
    { key: 'view_chapters', label: 'View Chapters' }
  ];

  const DEFAULT_STATE = {
    adminInitialized: false,
    setupKey: 'MASTER-SETUP-2026',
    users: [],
    assignments: {
      studentToManager: {},
      studentToStaff: {},
      teacherToManager: {},
      teacherToStaff: {}
    },
    chapters: [],
    answerCache: {}
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function migrateChapterSavedRecord(item) {
    if (!item || typeof item !== 'object') return item;
    const rawOriginal = typeof item.original_ocr_text === 'string'
      ? item.original_ocr_text
      : (typeof item.rawText === 'string' ? item.rawText : '');
    const verified = typeof item.verified_text === 'string'
      ? item.verified_text
      : rawOriginal;
    return {
      ...item,
      original_ocr_text: rawOriginal,
      verified_text: verified,
      rawText: verified,
      verificationStatus: item.verificationStatus || (item.isVerified ? 'verified' : 'unverified'),
      questionVerifications: item.questionVerifications && typeof item.questionVerifications === 'object'
        ? item.questionVerifications
        : {},
      imageSnapshots: Array.isArray(item.imageSnapshots) ? item.imageSnapshots : []
    };
  }

  function migrateChapters(chapters) {
    if (!Array.isArray(chapters)) return [];
    return chapters.map(ch => ({
      ...ch,
      savedDetails: Array.isArray(ch.savedDetails)
        ? ch.savedDetails.map(migrateChapterSavedRecord)
        : []
    }));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = clone(DEFAULT_STATE);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
        return fresh;
      }
      const parsed = JSON.parse(raw);
      return {
        ...clone(DEFAULT_STATE),
        ...parsed,
        setupKey: DEFAULT_STATE.setupKey,
        assignments: {
          ...clone(DEFAULT_STATE.assignments),
          ...(parsed.assignments || {})
        },
        users: Array.isArray(parsed.users) ? parsed.users : [],
        chapters: migrateChapters(parsed.chapters),
        answerCache: parsed.answerCache && typeof parsed.answerCache === 'object' ? parsed.answerCache : {}
      };
    } catch (e) {
      return clone(DEFAULT_STATE);
    }
  }

  function saveState(nextState) {
    const clean = {
      ...nextState,
      setupKey: DEFAULT_STATE.setupKey,
      chapters: migrateChapters(nextState.chapters),
      answerCache: nextState.answerCache && typeof nextState.answerCache === 'object' ? nextState.answerCache : {}
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch (err) {
      const lightChapters = clean.chapters.map(ch => ({
        ...ch,
        savedDetails: (ch.savedDetails || []).map(d => ({ ...d, imageSnapshots: [] }))
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...clean, chapters: lightChapters }));
    }
    if (window.location.protocol.startsWith('http')) {
      fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clean)
      }).catch(() => {});
    }
    return clean;
  }

  async function syncFromServerIfAvailable() {
    if (!window.location.protocol.startsWith('http')) return loadState();
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return loadState();
      const serverState = await res.json();
      if (serverState && typeof serverState === 'object') {
        const merged = {
          ...clone(DEFAULT_STATE),
          ...serverState,
          setupKey: DEFAULT_STATE.setupKey,
          chapters: migrateChapters(serverState.chapters),
          answerCache: serverState.answerCache && typeof serverState.answerCache === 'object' ? serverState.answerCache : {}
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        } catch (e) {}
        return merged;
      }
    } catch (e) {}
    return loadState();
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function formatDateNow() {
    return new Date().toISOString().slice(0, 10);
  }

  function hashText(str) {
    const clean = String(str || '').trim().replace(/\s+/g, ' ');
    let h = 2166136261;
    for (let i = 0; i < clean.length; i++) {
      h ^= clean.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function makeCacheKey(rawText, answerType = 'step_by_step', topic = '') {
    const normTopic = String(topic || '').trim().toLowerCase();
    const normType = String(answerType || 'step_by_step').trim().toLowerCase();
    return `${normType}__${hashText(normTopic + '|' + rawText)}`;
  }

  window.AppStore = {
    PERMISSION_CATALOG,
    DEFAULT_STATE,
    loadState,
    saveState,
    syncFromServerIfAvailable,
    uid,
    formatDateNow,
    makeCacheKey
  };
})();
