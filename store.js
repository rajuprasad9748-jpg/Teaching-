// Store Hardening, Conflict-Safe Sync & App State Store with Auth Session
(function () {
  const STORAGE_KEY = "edunexus_app_state_v1";

  const DEFAULT_STATE = {
    clientRev: 0,
    updatedAt: 0,
    isAuthenticated: false,
    authUser: null,
    selectedLanguage: "en",
    lockedOcrLang: "",
    answerType: "step_by_step",
    customQuestion: "",
    topic: "Chapter Topic",
    subject: "General",
    board: "",
    className: "",
    sourceMode: "text",
    rawText: "",
    stepIndex: 0,
    steps: []
  };

  window.prepareSafeStatePayload = function (rawState, options = {}) {
    const state = rawState && typeof rawState === "object" ? { ...rawState } : {};
    // Do not expose hardcoded master setup secret in client-side state payloads unless explicitly supplied
    if (!options.includeSetupKey) {
      delete state.setupKey;
    }
    state.updatedAt = Date.now();
    state.clientRev = (Number(state.clientRev) || 0) + 1;
    return state;
  };

  window.shouldAcceptRemoteState = function (localState, remoteState) {
    if (!remoteState || typeof remoteState !== "object") return false;
    const localRev = Number(localState && localState.clientRev) || 0;
    const remoteRev = Number(remoteState.clientRev) || 0;
    if (remoteRev > localRev) return true;
    const localTs = Number(localState && localState.updatedAt) || 0;
    const remoteTs = Number(remoteState.updatedAt) || 0;
    return remoteTs >= localTs;
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_STATE };
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_STATE,
        ...(parsed && typeof parsed === "object" ? parsed : {})
      };
    } catch (_) {
      return { ...DEFAULT_STATE };
    }
  }

  function saveState(nextPartialOrFull, options = {}) {
    const current = loadState();
    const merged = {
      ...current,
      ...(nextPartialOrFull && typeof nextPartialOrFull === "object" ? nextPartialOrFull : {})
    };
    const safePayload = window.prepareSafeStatePayload(merged, options);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(safePayload));
    } catch (_) {}
    return safePayload;
  }

  function resetState() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    return { ...DEFAULT_STATE };
  }

  window.EduStore = {
    STORAGE_KEY,
    DEFAULT_STATE,
    loadState,
    saveState,
    resetState
  };
})();
