// Store Hardening & Conflict-Safe Sync Helper
(function () {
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
})();
