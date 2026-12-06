// UI controller: + Upload Menu, Ready Attachment List, Crop Modal (✂), and Read OCR trigger
(() => {
  const plusBtn = document.getElementById('plus-upload-btn');
  const uploadMenu = document.getElementById('upload-menu');
  const inputPhotos = document.getElementById('input-photos');
  const inputCamera = document.getElementById('input-camera');
  const inputFiles = document.getElementById('input-files');

  const attachmentsList = document.getElementById('attachments-list');
  const readOcrBtn = document.getElementById('read-ocr-btn');
  const clearAllBtn = document.getElementById('clear-all-btn');
  const copyOcrBtn = document.getElementById('copy-ocr-btn');
  const ocrOutput = document.getElementById('ocr-output');
  const statusPill = document.getElementById('status-pill');

  // Crop modal elements
  const cropModal = document.getElementById('crop-modal');
  const cropBackdrop = document.getElementById('crop-backdrop');
  const closeCropBtn = document.getElementById('close-crop-btn');
  const cancelCropBtn = document.getElementById('cancel-crop-btn');
  const applyCropBtn = document.getElementById('apply-crop-btn');
  const cropStage = document.getElementById('crop-stage');
  const cropImg = document.getElementById('crop-source-img');
  const cropBox = document.getElementById('crop-box');

  let cropRect = { x: 20, y: 20, w: 160, h: 120 };
  let dragState = null;

  function toggleMenu(forceOpen) {
    const isHidden = uploadMenu.classList.contains('hidden');
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : isHidden;
    uploadMenu.classList.toggle('hidden', !shouldOpen);
    plusBtn.setAttribute('aria-expanded', String(shouldOpen));
  }

  plusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMenu();
  });

  document.addEventListener('click', (e) => {
    if (!uploadMenu.contains(e.target) && e.target !== plusBtn) {
      toggleMenu(false);
    }
  });

  uploadMenu.addEventListener('click', (e) => {
    const btn = e.target.closest('.menu-item');
    if (!btn) return;
    const source = btn.dataset.source;
    toggleMenu(false);

    if (source === 'photos') inputPhotos.click();
    else if (source === 'camera') inputCamera.click();
    else if (source === 'files') inputFiles.click();
  });

  function readFilesAsDataUrls(fileList, source) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    Promise.all(
      files.map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
              resolve({
                name: file.name,
                type: file.type,
                source,
                dataUrl: reader.result,
                isImage,
              });
            };
            reader.readAsDataURL(file);
          })
      )
    ).then((items) => {
      // Adds items in 'Ready' state; does NOT call OCR automatically
      Store.addAttachments(items);
    });
  }

  inputPhotos.addEventListener('change', (e) => {
    readFilesAsDataUrls(e.target.files, 'photos');
    e.target.value = '';
  });

  inputCamera.addEventListener('change', (e) => {
    readFilesAsDataUrls(e.target.files, 'camera');
    e.target.value = '';
  });

  inputFiles.addEventListener('change', (e) => {
    readFilesAsDataUrls(e.target.files, 'files');
    e.target.value = '';
  });

  function renderCropBox() {
    cropBox.style.left = `${cropRect.x}px`;
    cropBox.style.top = `${cropRect.y}px`;
    cropBox.style.width = `${cropRect.w}px`;
    cropBox.style.height = `${cropRect.h}px`;
  }

  function initCropBox() {
    const imgRect = cropImg.getBoundingClientRect();
    const stageRect = cropStage.getBoundingClientRect();
    const offsetX = imgRect.left - stageRect.left;
    const offsetY = imgRect.top - stageRect.top;

    const w = Math.max(60, Math.round(imgRect.width * 0.7));
    const h = Math.max(60, Math.round(imgRect.height * 0.7));
    const x = Math.round(offsetX + (imgRect.width - w) / 2);
    const y = Math.round(offsetY + (imgRect.height - h) / 2);

    cropRect = { x, y, w, h };
    renderCropBox();
  }

  function openCropModal(attachment) {
    if (!attachment || !attachment.isImage) return;
    Store.setActiveCropId(attachment.id);
    cropModal.classList.remove('hidden');
    cropImg.onload = () => initCropBox();
    cropImg.src = attachment.dataUrl;
    if (cropImg.complete) {
      initCropBox();
    }
  }

  function closeCropModal() {
    cropModal.classList.add('hidden');
    Store.setActiveCropId(null);
    dragState = null;
  }

  cropStage.addEventListener('pointerdown', (e) => {
    const handle = e.target.dataset.handle;
    const isBox = e.target === cropBox;
    if (!handle && !isBox) return;

    e.preventDefault();
    cropStage.setPointerCapture(e.pointerId);
    dragState = {
      mode: handle ? `resize-${handle}` : 'move',
      startX: e.clientX,
      startY: e.clientY,
      startRect: { ...cropRect },
    };
  });

  cropStage.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    const sr = dragState.startRect;
    const minSize = 40;

    let next = { ...sr };
    if (dragState.mode === 'move') {
      next.x = sr.x + dx;
      next.y = sr.y + dy;
    } else if (dragState.mode === 'resize-se') {
      next.w = Math.max(minSize, sr.w + dx);
      next.h = Math.max(minSize, sr.h + dy);
    } else if (dragState.mode === 'resize-sw') {
      const newW = Math.max(minSize, sr.w - dx);
      next.x = sr.x + (sr.w - newW);
      next.w = newW;
      next.h = Math.max(minSize, sr.h + dy);
    } else if (dragState.mode === 'resize-ne') {
      next.w = Math.max(minSize, sr.w + dx);
      const newH = Math.max(minSize, sr.h - dy);
      next.y = sr.y + (sr.h - newH);
      next.h = newH;
    } else if (dragState.mode === 'resize-nw') {
      const newW = Math.max(minSize, sr.w - dx);
      const newH = Math.max(minSize, sr.h - dy);
      next.x = sr.x + (sr.w - newW);
      next.y = sr.y + (sr.h - newH);
      next.w = newW;
      next.h = newH;
    }

    cropRect = next;
    renderCropBox();
  });

  cropStage.addEventListener('pointerup', () => {
    dragState = null;
  });

  applyCropBtn.addEventListener('click', () => {
    const state = Store.getState();
    const target = state.attachments.find((a) => a.id === state.activeCropId);
    if (!target) return;

    const imgRect = cropImg.getBoundingClientRect();
    const stageRect = cropStage.getBoundingClientRect();
    const imgLeft = imgRect.left - stageRect.left;
    const imgTop = imgRect.top - stageRect.top;

    const clampedLeft = Math.max(imgLeft, Math.min(cropRect.x, imgLeft + imgRect.width - 10));
    const clampedTop = Math.max(imgTop, Math.min(cropRect.y, imgTop + imgRect.height - 10));
    const clampedRight = Math.max(clampedLeft + 10, Math.min(cropRect.x + cropRect.w, imgLeft + imgRect.width));
    const clampedBottom = Math.max(clampedTop + 10, Math.min(cropRect.y + cropRect.h, imgTop + imgRect.height));

    const scaleX = cropImg.naturalWidth / (imgRect.width || 1);
    const scaleY = cropImg.naturalHeight / (imgRect.height || 1);

    const sx = Math.round((clampedLeft - imgLeft) * scaleX);
    const sy = Math.round((clampedTop - imgTop) * scaleY);
    const sw = Math.max(1, Math.round((clampedRight - clampedLeft) * scaleX));
    const sh = Math.max(1, Math.round((clampedBottom - clampedTop) * scaleY));

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(cropImg, sx, sy, sw, sh, 0, 0, sw, sh);

    const croppedDataUrl = canvas.toDataURL('image/png');
    Store.updateAttachmentImage(target.id, croppedDataUrl);
    closeCropModal();
  });

  closeCropBtn.addEventListener('click', closeCropModal);
  cancelCropBtn.addEventListener('click', closeCropModal);
  cropBackdrop.addEventListener('click', closeCropModal);

  readOcrBtn.addEventListener('click', async () => {
    const state = Store.getState();
    if (!state.attachments.length) return;

    readOcrBtn.disabled = true;
    Store.setStatus('Running OCR...');
    try {
      const extracted = await ChapterEngine.extractTextFromAttachments(state.attachments);
      Store.setOcrText(extracted);
      Store.markAllProcessed();
      Store.setStatus('OCR Complete');
    } finally {
      readOcrBtn.disabled = false;
    }
  });

  clearAllBtn.addEventListener('click', () => {
    Store.clearAll();
  });

  copyOcrBtn.addEventListener('click', async () => {
    if (!ocrOutput.value) return;
    try {
      await navigator.clipboard.writeText(ocrOutput.value);
      Store.setStatus('Copied OCR text');
    } catch (_) {
      ocrOutput.select();
      document.execCommand('copy');
      Store.setStatus('Selected OCR text');
    }
  });

  function render(state) {
    statusPill.textContent = state.statusMessage;
    readOcrBtn.disabled = state.attachments.length === 0;
    if (document.activeElement !== ocrOutput) {
      ocrOutput.value = state.ocrText;
    }

    if (!state.attachments.length) {
      attachmentsList.innerHTML =
        '<div class="empty-state">No attachments yet. Click <strong>+ Add</strong> to choose Photos, Camera, or Files.</div>';
      return;
    }

    attachmentsList.innerHTML = '';
    state.attachments.forEach((att) => {
      const row = document.createElement('div');
      row.className = 'attachment-item';

      const left = document.createElement('div');
      left.className = 'attachment-left';

      if (att.isImage && att.dataUrl) {
        const img = document.createElement('img');
        img.className = 'thumb';
        img.src = att.dataUrl;
        img.alt = att.name;
        left.appendChild(img);
      } else {
        const placeholder = document.createElement('div');
        placeholder.className = 'thumb';
        placeholder.style.display = 'grid';
        placeholder.style.placeItems = 'center';
        placeholder.textContent = '📄';
        left.appendChild(placeholder);
      }

      const meta = document.createElement('div');
      meta.className = 'attachment-meta';

      const nameEl = document.createElement('div');
      nameEl.className = 'attachment-name';
      nameEl.textContent = att.name;

      const badge = document.createElement('span');
      badge.className = att.status === 'OCR Done' ? 'badge-done' : 'badge-ready';
      badge.textContent = att.cropped ? `${att.status} • Cropped` : att.status;

      meta.appendChild(nameEl);
      meta.appendChild(badge);
      left.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'attachment-actions';

      if (att.isImage) {
        const cropBtn = document.createElement('button');
        cropBtn.type = 'button';
        cropBtn.className = 'icon-btn';
        cropBtn.title = 'Crop Image';
        cropBtn.setAttribute('aria-label', `Crop ${att.name}`);
        cropBtn.textContent = '✂';
        cropBtn.addEventListener('click', () => openCropModal(att));
        actions.appendChild(cropBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn';
      delBtn.title = 'Remove';
      delBtn.setAttribute('aria-label', `Remove ${att.name}`);
      delBtn.textContent = '🗑️';
      delBtn.addEventListener('click', () => Store.removeAttachment(att.id));
      actions.appendChild(delBtn);

      row.appendChild(left);
      row.appendChild(actions);
      attachmentsList.appendChild(row);
    });
  }

  Store.subscribe(render);
  render(Store.getState());
})();
