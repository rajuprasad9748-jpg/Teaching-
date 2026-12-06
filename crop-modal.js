export class ImageCropController {
  constructor(options = {}) {
    this.minSize = options.minSize || 32;
    this.onConfirm = options.onConfirm || (() => {});
    this.onCancel = options.onCancel || (() => {});

    this.backdrop = null;
    this.stage = null;
    this.imgEl = null;
    this.boxEl = null;
    this.titleEl = null;
    this.debugEl = null;

    this.fileName = "image.jpg";
    this.naturalWidth = 0;
    this.naturalHeight = 0;
    this.stageWidth = 0;
    this.stageHeight = 0;

    this.rect = { x: 0, y: 0, w: 0, h: 0 };
    this.gesture = null;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onTouchMove = this._onTouchMove.bind(this);
    this._onResize = this._onResize.bind(this);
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

          <div class="crop-debug-bar" data-crop-debug>Status: Ready</div>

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
    this.debugEl = this.backdrop.querySelector("[data-crop-debug]");

    this.backdrop.querySelector("[data-crop-close]").addEventListener("click", () => this.close("close"));
    this.backdrop.querySelector("[data-crop-cancel]").addEventListener("click", () => this.close("cancel"));
    this.backdrop.querySelector("[data-crop-full]").addEventListener("click", () => this.selectFullImage());
    this.backdrop.querySelector("[data-crop-confirm]").addEventListener("click", () => this.confirmCrop());

    // Capture phase ensures parent modal/scroll/click handlers do not swallow touch/pointer
    this.backdrop.addEventListener("pointerdown", this._onPointerDown, true);
    window.addEventListener("pointermove", this._onPointerMove, { passive: false, capture: true });
    window.addEventListener("pointerup", this._onPointerUp, { capture: true });
    window.addEventListener("pointercancel", this._onPointerUp, { capture: true });
    window.addEventListener("touchmove", this._onTouchMove, { passive: false, capture: true });
    window.addEventListener("resize", this._onResize);

    return this;
  }

  _setDebug(msg) {
    if (this.debugEl) {
      this.debugEl.textContent = msg;
    }
  }

  open({ src, fileName = "image.jpg" }) {
    if (!this.backdrop) this.mount();
    this.fileName = fileName;
    this.titleEl.textContent = `Crop Photo — ${fileName}`;
    this.gesture = null;
    this.backdrop.classList.add("is-open");
    this._setDebug("Loading image...");

    const onLoaded = () => {
      this.naturalWidth = this.imgEl.naturalWidth || this.imgEl.clientWidth || 300;
      this.naturalHeight = this.imgEl.naturalHeight || this.imgEl.clientHeight || 400;
      // Wait two frames so mobile modal layout & dvh sizes settle
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          this._syncStageAndResetBox(0.76);
        });
      });
    };

    this.imgEl.onload = onLoaded;
    this.imgEl.src = src;

    if (this.imgEl.complete && this.imgEl.naturalWidth > 0) {
      onLoaded();
    }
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

  _syncStageAndResetBox(ratio = 0.76) {
    const imgRect = this.imgEl.getBoundingClientRect();
    this.stageWidth = Math.round(imgRect.width);
    this.stageHeight = Math.round(imgRect.height);

    if (!this.stageWidth || !this.stageHeight) {
      this._setDebug("Waiting for image layout...");
      return;
    }

    const r = Math.max(0.2, Math.min(1, ratio));
    const w = Math.max(this.minSize, Math.round(this.stageWidth * r));
    const h = Math.max(this.minSize, Math.round(this.stageHeight * r));
    const x = Math.round((this.stageWidth - w) / 2);
    const y = Math.round((this.stageHeight - h) / 2);

    this.rect = { x, y, w, h };
    this._renderBox();
    this._setDebug(`Ready | Box: ${w}x${h} at (${x},${y}) | Stage: ${this.stageWidth}x${this.stageHeight}`);
  }

  _onResize() {
    if (!this.backdrop || !this.backdrop.classList.contains("is-open")) return;
    const prevW = this.stageWidth || 1;
    const prevH = this.stageHeight || 1;
    const imgRect = this.imgEl.getBoundingClientRect();
    if (!imgRect.width || !imgRect.height) return;

    const scaleX = imgRect.width / prevW;
    const scaleY = imgRect.height / prevH;

    this.stageWidth = Math.round(imgRect.width);
    this.stageHeight = Math.round(imgRect.height);

    this.rect = {
      x: this.rect.x * scaleX,
      y: this.rect.y * scaleY,
      w: this.rect.w * scaleX,
      h: this.rect.h * scaleY
    };
    this._clampRect();
    this._renderBox();
  }

  _onTouchMove(e) {
    if (this.gesture && this.backdrop && this.backdrop.classList.contains("is-open")) {
      e.preventDefault();
    }
  }

  _onPointerDown(e) {
    if (!this.backdrop || !this.backdrop.classList.contains("is-open")) return;

    // Fallback sync if stageWidth was somehow 0
    if (!this.stageWidth || !this.stageHeight) {
      this._syncStageAndResetBox(0.76);
    }
    if (!this.stageWidth || !this.stageHeight) return;

    const target = e.target;
    if (!(target instanceof Element)) return;

    const handleEl = target.closest("[data-dir]");
    const boxEl = target.closest("[data-crop-box]");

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

    if (this.stage && this.stage.setPointerCapture) {
      try {
        this.stage.setPointerCapture(e.pointerId);
      } catch (_) {}
    }

    this._setDebug(mode === "resize" ? `Resizing (${dir})...` : "Moving box...");
  }

  _onPointerMove(e) {
    if (!this.gesture) return;
    if (typeof e.pointerId === "number" && typeof this.gesture.pointerId === "number" && e.pointerId !== this.gesture.pointerId) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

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
      const dir = this.gesture.dir || "";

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
    this._setDebug(
      `${this.gesture.mode.toUpperCase()} | x:${Math.round(this.rect.x)} y:${Math.round(this.rect.y)} w:${Math.round(this.rect.w)} h:${Math.round(this.rect.h)}`
    );
  }

  _onPointerUp(e) {
    if (!this.gesture) return;
    if (typeof e.pointerId === "number" && typeof this.gesture.pointerId === "number" && e.pointerId !== this.gesture.pointerId) {
      return;
    }

    if (this.stage && this.stage.releasePointerCapture) {
      try {
        this.stage.releasePointerCapture(e.pointerId);
      } catch (_) {}
    }

    this.gesture = null;
    this._setDebug(
      `Done | x:${Math.round(this.rect.x)} y:${Math.round(this.rect.y)} w:${Math.round(this.rect.w)} h:${Math.round(this.rect.h)}`
    );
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
    this.boxEl.style.setProperty("left", `${this.rect.x}px`, "important");
    this.boxEl.style.setProperty("top", `${this.rect.y}px`, "important");
    this.boxEl.style.setProperty("width", `${this.rect.w}px`, "important");
    this.boxEl.style.setProperty("height", `${this.rect.h}px`, "important");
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
    this.backdrop?.removeEventListener("pointerdown", this._onPointerDown, true);
    window.removeEventListener("pointermove", this._onPointerMove, { capture: true });
    window.removeEventListener("pointerup", this._onPointerUp, { capture: true });
    window.removeEventListener("pointercancel", this._onPointerUp, { capture: true });
    window.removeEventListener("touchmove", this._onTouchMove, { capture: true });
    window.removeEventListener("resize", this._onResize);
    if (this.backdrop && this.backdrop.parentNode) {
      this.backdrop.parentNode.removeChild(this.backdrop);
    }
    this.backdrop = null;
  }
}
