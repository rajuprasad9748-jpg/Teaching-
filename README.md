# EduNexus — GitHub Complete Pack

## Included Files
- `index.html` — Layout with `+ Add` menu, attachment list, crop modal, and OCR output box.
- `styles.css` — Responsive dark theme styles for mobile and desktop viewports.
- `store.js` — State management keeping selected attachments in `Ready` state without auto-OCR.
- `chapter.js` — Manual OCR extraction logic triggered only when `Read OCR` is clicked.
- `app.js` — UI event handlers for `+ Add` (`Photos`, `Camera`, `Files`), `✂` crop modal (`Apply Crop`), and `Read OCR`.
- `server.js` — Lightweight Node.js static and `/api/ocr` server.
- `package.json` — Node package configuration (`npm start`).
- `README.md` — Project overview and setup notes.

## Key Features
1. **+ Add Upload Menu**: Opens options for **Photos**, **Camera**, and **Files**.
2. **No Auto-OCR**: Selected items appear in the attachment list with `Ready` status until `Read OCR` is pressed.
3. **Image Crop (`✂`)**: Opens a modal where you can drag/resize the crop region and click **Apply Crop**.
4. **Read OCR Button**: Runs OCR on demand and writes extracted text into the output box.
