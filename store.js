// Centralized state store (no automatic OCR on selection)
const Store = (() => {
  const state = {
    attachments: [], // { id, name, type, source, dataUrl, isImage, status: 'Ready' | 'OCR Done', cropped: false }
    ocrText: '',
    statusMessage: 'Idle',
    activeCropId: null,
  };

  const listeners = new Set();

  function notify() {
    listeners.forEach((fn) => fn(getState()));
  }

  function getState() {
    return {
      ...state,
      attachments: [...state.attachments],
    };
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function addAttachments(items) {
    // Explicitly marks new items as 'Ready' without triggering OCR
    const normalized = items.map((item) => ({
      id: item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: item.name,
      type: item.type || 'application/octet-stream',
      source: item.source || 'files',
      dataUrl: item.dataUrl,
      isImage: Boolean(item.isImage),
      status: 'Ready',
      cropped: false,
    }));
    state.attachments = [...state.attachments, ...normalized];
    state.statusMessage = `${normalized.length} item(s) added — Ready`;
    notify();
  }

  function updateAttachmentImage(id, newDataUrl) {
    state.attachments = state.attachments.map((att) =>
      att.id === id
        ? { ...att, dataUrl: newDataUrl, cropped: true, status: 'Ready' }
        : att
    );
    state.statusMessage = 'Crop applied — Ready for Read OCR';
    notify();
  }

  function removeAttachment(id) {
    state.attachments = state.attachments.filter((att) => att.id !== id);
    state.statusMessage = state.attachments.length ? 'Attachment removed' : 'Idle';
    notify();
  }

  function markAllProcessed() {
    state.attachments = state.attachments.map((att) => ({
      ...att,
      status: 'OCR Done',
    }));
    notify();
  }

  function setOcrText(text) {
    state.ocrText = text;
    notify();
  }

  function setStatus(msg) {
    state.statusMessage = msg;
    notify();
  }

  function setActiveCropId(id) {
    state.activeCropId = id;
    notify();
  }

  function clearAll() {
    state.attachments = [];
    state.ocrText = '';
    state.activeCropId = null;
    state.statusMessage = 'Cleared';
    notify();
  }

  return {
    getState,
    subscribe,
    addAttachments,
    updateAttachmentImage,
    removeAttachment,
    markAllProcessed,
    setOcrText,
    setStatus,
    setActiveCropId,
    clearAll,
  };
})();
