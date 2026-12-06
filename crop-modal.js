export class ImageCropController {
  constructor(options = {}) {
    this.minSize = options.minSize || 36;
    this.onConfirm = options.onConfirm || (() => {});
    this.onCancel = options.onCancel || (() => {});

    this.backdrop = null;
    this.stage = null;
    this.imgEl = null;
    this.boxEl = null;
    this.titleEl = null;

    this.fileName = "image.jpg";
    this.naturalWidth = 0;
    this.naturalHeight = 0;
    this.stageWidth = 0;
    this.stageHeight = 0;

    // Crop box state relative to rendered stage (in CSS px)
    this.rect = { x: 0, y: 0, w: 0, h: 0 };

    // Active pointer gesture state
    this.gesture = null;

    this._handlePointerDown = this._handlePointerDown.bind(this);
    this._handlePointerMove = this._handlePointerMove.bind(this);
    this._handlePointerUp = this._handlePointerUp.bind(this);
    this._handleResize = this._handleResize.bind(this);
  }

  mount(container = document.body) {
    if (this.backdrop) return this;

    const wrapper = document.createElement("div");
    wrapper.innerHTML = `
      <div class="crop-modal-backdrop" role="dialog" aria-modal="true" aria-label="Crop Photo">
        <div class="crop-modal-card">
          <div class="crop-modal-header">
            <div>
              <h2 class="crop-modal-title" data-crop-title>Crop Photo</h2>
              <p class="crop-modal-subtitle">Box ke andar se drag karke move karein ya handle se resize karein, phir Confirm Crop dabayein.</p>
            </div>
            <button type="button" class="crop-close-btn" data-crop-close aria-label="Close">✕</button>
          </div>

          <div class="crop-stage-wrap" data-crop-wrap>
            <div class="crop-stage" data-crop-stage>
              <img alt="Crop preview" data-crop-img />
              <div class="crop-selection-box" data-crop-box>
                <div class="crop-grid-lines"></div>
                <span class="crop-handle" data-dir="nw"></span>
                <span class="crop-handle" data-dir="n"></span>
                <span class="crop-handle" data-dir="ne"></span>
                <span class="crop-handle" data-dir="e"></span>
                <span class="crop-handle" data-dir="se"></span>
                <span class="crop-handle" data-dir="s"></span>
                <span class="crop-handle" data-dir="sw"></span>
                <span class="crop-handle" data-dir="w"></span>
              </div>
            </div>
          </div>

          <div class="crop-modal-footer">
            <button type="button" class="crop-btn crop-btn-secondary" data-crop-full>Full Image</button>
            <button type="button" class="crop-btn crop-btn-secondary" data-crop-cancel>Cancel</button>
            <button type="button" class="crop-btn crop-btn-confirm" data-crop-confirm>Confirm Crop</button>
          </div>
        </div>
      </div>
    `.trim();

    this.backdrop = wrapper.firstElementChild;
    container.appendChild(this.backdrop);

    this.titleEl = this.backdrop.querySelector("[data-crop-title]");
    this.stage = this.backdrop.querySelector("[data-crop-stage]");
    this.imgEl = this.backdrop.querySelector("[data-crop-img]");
    this.boxEl = this.backdrop.querySelector("[data-crop-box]");

    this.backdrop.querySelector("[data-crop-close]").addEventListener("click", () => this.close("close"));
    this.backdrop.querySelector("[data-crop-cancel]").addEventListener("click", () => this.close("cancel"));
    this.backdrop.querySelector("[data-crop-full]").addEventListener("click", () => this.selectFullImage());
    this.backdrop.querySelector("[data-crop-confirm]").addEventListener("click", () => this.confirmCrop());

    // Bind pointer events on stage/box/handles
    this.stage.addEventListener("pointerdown", this._handlePointerDown);
    window.addEventListener("pointermove", this._handlePointerMove, { passive: false });
    window.addEventListener("pointerup", this._handlePointerUp);
    window.addEventListener("pointercancel", this._handlePointerUp);
    window.addEventListener("resize", this._handleResize);

    return this;
  }

  open({ src, fileName = "image.jpg" }) {
    if (!this.backdrop) this.mount();
    this.fileName = fileName;
    this.titleEl.textContent = `Crop Photo — ${fileName}`;
    this.gesture = null;

    this.backdrop.classList.add("is-open");

    this.imgEl.onload = () => {
      this.naturalWidth = this.imgEl.naturalWidth || this.imgEl.width;
      this.naturalHeight = this.imgEl.naturalHeight || this.imgEl.height;
      requestAnimationFrame(() => this._syncStageAndResetBox(0.8));
    };

    this.imgEl.src = src;
  }

  close(reason = "cancel") {
    this.gesture = null;
    if (this.backdrop) {
      this.backdrop.classList.remove("is-open");
    }
    this.onCancel(reason);
  }

  selectFullImage() {
    this._syncStageAndResetBox(1.0);
  }

  _syncStageAndResetBox(ratio = 0.8) {
    const imgRect = this.imgEl.getBoundingClientRect();
    this.stageWidth = imgRect.width;
    this.stageHeight = imgRect.height;

    if (!this.stageWidth || !this.stageHeight) return;

    const clampedRatio = Math.max(0.2, Math.min(1, ratio));
    const w = Math.max(this.minSize, this.stageWidth * clampedRatio);
    const h = Math.max(this.minSize, this.stageHeight * clampedRatio);
    const x = (this.stageWidth - w) / 2;
    const y = (this.stageHeight - h) / 2;

    this.rect = { x, y, w, h };
    this._renderBox();
  }

  _handleResize() {
    if (!this.backdrop || !this.backdrop.classList.contains("is-open")) return;
    const prevW = this.stageWidth || 1;
    const prevH = this.stageHeight || 1;
    const imgRect = this.imgEl.getBoundingClientRect();
    if (!imgRect.width || !imgRect.height) return;

    const scaleX = imgRect.width / prevW;
    const scaleY = imgRect.height / prevH;

    this.stageWidth = imgRect.width;
    this.stageHeight = imgRect.height;

    this.rect = {
      x: this.rect.x * scaleX,
      y: this.rect.y * scaleY,
      w: this.rect.w * scaleX,
      h: this.rect.h * scaleY
    };
    this._clampRect();
    this._renderBox();
  }

  _handlePointerDown(e) {
    if (!this.stageWidth || !this.stageHeight) return;

    const handleEl = e.target.closest("[data-dir]");
    const boxEl = e.target.closest("[data-crop-box]");

    if (!handleEl && !boxEl) return;

    e.preventDefault();
    e.stopPropagation();

    const mode = handleEl ? "resize" : "move";
    const dir = handleEl ? handleEl.getAttribute("data-dir") : null;

    this.gesture = {
      pointerId: e.pointerId,
      mode,
      dir,
      startX: e.clientX,
      startY: e.clientY,
      startRect: { ...this.rect }
    };

    if (this.stage.setPointerCapture) {
      try {
        this.stage.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
  }

  _handlePointerMove(e) {
    if (!this.gesture || e.pointerId !== this.gesture.pointerId) return;
    e.preventDefault();

    const dx = e.clientX - this.gesture.startX;
    const dy = e.clientY - this.gesture.startY;
    const s = this.gesture.startRect;

    if (this.gesture.mode === "move") {
      this.rect.x = s.x + dx;
      this.rect.y = s.y + dy;
      this.rect.w = s.w;
      this.rect.h = s.h;
      this._clampMove();
    } else if (this.gesture.mode === "resize") {
      let { x, y, w, h } = s;
      const dir = this.gesture.dir;

      if (dir.includes("e")) {
        w = s.w + dx;
      }
      if (dir.includes("s")) {
        h = s.h + dy;
      }
      if (dir.includes("w")) {
        const nextW = s.w - dx;
        x = s.x + (s.w - nextW);
        w = nextW;
      }
      if (dir.includes("n")) {
        const nextH = s.h - dy;
        y = s.y + (s.h - nextH);
        h = nextH;
      }

      this.rect = { x, y, w, h };
      this._clampResize();
    }

    this._renderBox();
  }

  _handlePointerUp(e) {
    if (!this.gesture || e.pointerId !== this.gesture.pointerId) return;
    if (this.stage && this.stage.releasePointerCapture) {
      try {
        this.stage.releasePointerCapture(e.pointerId);
      } catch (_) {}
    }
    this.gesture = null;
  }

  _clampMove() {
    const maxX = Math.max(0, this.stageWidth - this.rect.w);
    const maxY = Math.max(0, this.stageHeight - this.rect.h);
    this.rect.x = Math.max(0, Math.min(maxX, this.rect.x));
    this.rect.y = Math.max(0, Math.min(maxY, this.rect.y));
  }

  _clampResize() {
    const minW = Math.min(this.minSize, this.stageWidth);
    const minH = Math.min(this.minSize, this.stageHeight);

    if (this.rect.w < minW) {
      if (this.rect.x > this.gesture.startRect.x) {
        this.rect.x = this.gesture.startRect.x + this.gesture.startRect.w - minW;
      }
      this.rect.w = minW;
    }

    if (this.rect.h < minH) {
      if (this.rect.y > this.gesture.startRect.y) {
        this.rect.y = this.gesture.startRect.y + this.gesture.startRect.h - minH;
      }
      this.rect.h = minH;
    }

    if (this.rect.x < 0) {
      this.rect.w += this.rect.x;
      this.rect.x = 0;
    }
    if (this.rect.y < 0) {
      this.rect.h += this.rect.y;
      this.rect.y = 0;
    }
    if (this.rect.x + this.rect.w > this.stageWidth) {
      this.rect.w = this.stageWidth - this.rect.x;
    }
    if (this.rect.y + this.rect.h > this.stageHeight) {
      this.rect.h = this.stageHeight - this.rect.y;
    }
  }

  _clampRect() {
    this._clampResize();
    this._clampMove();
  }

  _renderBox() {
    if (!this.boxEl) return;
    this.boxEl.style.left = `${this.rect.x}px`;
    this.boxEl.style.top = `${this.rect.y}px`;
    this.boxEl.style.width = `${this.rect.w}px`;
    this.boxEl.style.height = `${this.rect.h}px`;
  }

  confirmCrop() {
    if (!this.stageWidth || !this.stageHeight || !this.naturalWidth || !this.naturalHeight) {
      return;
    }

    const scaleX = this.naturalWidth / this.stageWidth;
    const scaleY = this.naturalHeight / this.stageHeight;

    const sx = Math.max(0, Math.round(this.rect.x * scaleX));
    const sy = Math.max(0, Math.round(this.rect.y * scaleY));
    const sw = Math.max(1, Math.min(this.naturalWidth - sx, Math.round(this.rect.w * scaleX)));
    const sh = Math.max(1, Math.min(this.naturalHeight - sy, Math.round(this.rect.h * scaleY)));

    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(this.imgEl, sx, sy, sw, sh, 0, 0, sw, sh);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);

    this.gesture = null;
    if (this.backdrop) {
      this.backdrop.classList.remove("is-open");
    }

    this.onConfirm({
      dataUrl,
      fileName: this.fileName,
      cropBox: { x: sx, y: sy, width: sw, height: sh }
    });
  }

  destroy() {
    window.removeEventListener("pointermove", this._handlePointerMove);
    window.removeEventListener("pointerup", this._handlePointerUp);
    window.removeEventListener("pointercancel", this._handlePointerUp);
    window.removeEventListener("resize", this._handleResize);
    if (this.backdrop && this.backdrop.parentNode) {
      this.backdrop.parentNode.removeChild(this.backdrop);
    }
    this.backdrop = null;
  }
}
