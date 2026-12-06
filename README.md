# Crop Photo Move & Resize Fix Bundle

Is ZIP mein crop box move/resize fix ke liye yeh files hain:

1. `crop-modal.css` — Touch scroll lock (`touch-action: none`), full-screen mobile-friendly modal layout, aur handles ke liye bade touch targets (`::after` inset `-14px`).
2. `crop-modal.js` — `ImageCropController` class jo `pointerdown`, `pointermove`, `pointerup`, aur `setPointerCapture` ke saath box **move** (andar se drag) aur **resize** (8 handles) dono ko alag aur smoothly handle karti hai.
3. `index.html` — Standalone test page jisse aap directly open karke move, resize, aur `Confirm Crop` test kar sakte hain.

## Apne Project Mein Kaise Lagayein
1. `crop-modal.css` aur `crop-modal.js` ko apne frontend folder mein copy karein.
2. CSS import karein aur `ImageCropController` se `cropper.open({ src, fileName })` call karein.
