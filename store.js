(function () {
  const STORAGE_KEY = 'edunexus_teaching_app_v1';
  let lastSavedAt = 0;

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

  function normalizeClientState(rawObj) {
    const parsed = rawObj && typeof rawObj === 'object' && !Array.isArray(rawObj) ? rawObj : {};
    return {
      ...clone(DEFAULT_STATE),
      ...parsed,
      setupKey: DEFAULT_STATE.setupKey,
      assignments: {
        ...clone(DEFAULT_STATE.assignments),
        ...(parsed.assignments && typeof parsed.assignments === 'object' && !Array.isArray(parsed.assignments)
          ? parsed.assignments
          : {})
      },
      users: Array.isArray(parsed.users) ? parsed.users : [],
      chapters: Array.isArray(parsed.chapters) ? parsed.chapters : [],
      answerCache:
        parsed.answerCache && typeof parsed.answerCache === 'object' && !Array.isArray(parsed.answerCache)
          ? parsed.answerCache
          : {}
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = clone(DEFAULT_STATE);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
        return fresh;
      }
      return normalizeClientState(JSON.parse(raw));
    } catch (e) {
      return clone(DEFAULT_STATE);
    }
  }

  function saveState(nextState) {
    const clean = normalizeClientState(nextState);
    lastSavedAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch (e) {}

    if (window.location.protocol.startsWith('http')) {
      fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clean),
        keepalive: true
      }).catch((err) => {
        console.warn('Background state sync warning:', err && err.message ? err.message : err);
      });
    }
    return clean;
  }

  async function syncFromServerIfAvailable() {
    const localState = loadState();
    if (!window.location.protocol.startsWith('http')) return localState;

    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) return localState;
      const serverState = await res.json();
      if (!serverState || typeof serverState !== 'object') return localState;

      const normalizedServer = normalizeClientState(serverState);
      const serverHasData =
        normalizedServer.adminInitialized ||
        normalizedServer.users.length > 0 ||
        normalizedServer.chapters.length > 0;
      const localHasData =
        localState.adminInitialized ||
        localState.users.length > 0 ||
        localState.chapters.length > 0;

      if (!serverHasData && localHasData && Date.now() - lastSavedAt < 15000) {
        saveState(localState);
        return localState;
      }

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizedServer));
      } catch (e) {}
      return normalizedServer;
    } catch (e) {
      return localState;
    }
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
