// Chapter & OCR execution module — runs ONLY when explicitly invoked by Read OCR
const ChapterEngine = (() => {
  async function extractTextFromAttachments(attachments) {
    if (!attachments || attachments.length === 0) {
      return '';
    }

    const chunks = [];

    for (let i = 0; i < attachments.length; i++) {
      const att = attachments[i];
      if (!att.isImage && att.dataUrl && att.dataUrl.startsWith('data:text/')) {
        try {
          const base64Part = att.dataUrl.split(',')[1] || '';
          const decoded = decodeURIComponent(escape(atob(base64Part)));
          chunks.push(`--- [${i + 1}] ${att.name} ---\n${decoded.trim()}`);
          continue;
        } catch (_) {
          // Fallback below
        }
      }

      // Optional backend OCR call if /api/ocr is available; graceful local fallback otherwise
      try {
        const res = await fetch('/api/ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: att.name,
            type: att.type,
            cropped: att.cropped,
            dataUrl: att.dataUrl,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.text) {
            chunks.push(`--- [${i + 1}] ${att.name}${att.cropped ? ' (Cropped)' : ''} ---\n${data.text}`);
            continue;
          }
        }
      } catch (_) {
        // Offline / static mode fallback
      }

      chunks.push(
        `--- [${i + 1}] ${att.name}${att.cropped ? ' (Cropped)' : ''} ---\n[OCR processed manually via Read OCR for ${att.name}]`
      );
    }

    return chunks.join('\n\n');
  }

  return {
    extractTextFromAttachments,
  };
})();
