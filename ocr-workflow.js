(() => {
  const $ = (id) => document.getElementById(id);
  let selectedFile = null, rawText = '', verified = false, documentId = null, separated = [];
  const status = (msg) => { $('status').textContent = msg; };
  $('file').addEventListener('change', () => {
    selectedFile = $('file').files[0] || null; rawText = ''; verified = false; documentId = null; separated = [];
    $('extract').disabled = !selectedFile; $('separate').disabled = true; $('save').disabled = true; $('approve').disabled = true;
    $('ocrText').value = ''; $('questions').textContent = 'No questions separated yet.'; $('saved').textContent = 'Not saved yet.';
    $('previewWrap').replaceChildren();
    if (!selectedFile) return;
    if (selectedFile.type.startsWith('image/')) { const img = document.createElement('img'); img.className = 'preview'; img.src = URL.createObjectURL(selectedFile); $('previewWrap').append(img); }
    else $('previewWrap').textContent = `Selected PDF: ${selectedFile.name} (${Math.ceil(selectedFile.size/1024)} KB)`;
    status(`Selected: ${selectedFile.name}`);
  });
  $('extract').addEventListener('click', async () => {
    if (!selectedFile) return;
    $('extract').disabled = true; status('Extracting text with language and mathematics preservation…');
    try {
      const fd = new FormData(); fd.append('file', selectedFile);
      const res = await fetch('/api/ocr/extract', { method:'POST', body:fd }); const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'OCR failed');
      rawText = data.text || ''; $('ocrText').value = rawText; $('approve').disabled = false;
      status(`OCR completed. Detected language: ${data.language || 'not specified'}. Review the text carefully before approving.`);
    } catch (e) { status(`OCR error: ${e.message}`); }
    finally { $('extract').disabled = false; }
  });
  $('ocrText').addEventListener('input', () => { verified = false; $('separate').disabled = true; $('save').disabled = true; });
  $('approve').addEventListener('click', () => {
    if (!$('ocrText').value.trim()) return status('Text is empty.');
    rawText = $('ocrText').value; verified = true; $('separate').disabled = false; $('save').disabled = false;
    status('Text approved for this session. You can now separate questions or save the verified source.');
  });
  $('separate').addEventListener('click', async () => {
    if (!verified) return status('Approve the text first.');
    $('separate').disabled = true; status('Separating question-wise content while preserving exact wording…');
    try {
      const res = await fetch('/api/ocr/segment', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text:rawText}) });
      const data = await res.json(); if (!res.ok || !data.ok) throw new Error(data.error || 'Separation failed');
      separated = Array.isArray(data.questions) ? data.questions : [];
      const root = $('questions'); root.replaceChildren();
      if (!separated.length) root.textContent = 'No clear numbered questions found. Full verified text is still preserved.';
      separated.forEach((q, i) => { const box = document.createElement('div'); box.className='question'; const h=document.createElement('strong'); h.textContent=`${i+1}. ${q.label || 'Content block'}`; const p=document.createElement('p'); p.textContent=q.text || ''; box.append(h,p); root.append(box); });
      status(`Separated ${separated.length} content block(s). Please review them before saving.`); $('save').disabled = false;
    } catch(e) { status(`Separation error: ${e.message}`); }
    finally { $('separate').disabled = false; }
  });
  $('save').addEventListener('click', async () => {
    if (!selectedFile || !verified) return status('Upload a file and approve the verified text first.');
    $('save').disabled = true; status('Saving original file, raw OCR and verified text…');
    try {
      const fd = new FormData(); fd.append('file', selectedFile); fd.append('rawText', rawText); fd.append('verifiedText', $('ocrText').value); fd.append('questions', JSON.stringify(separated));
      const res = await fetch('/api/ocr/save', {method:'POST',body:fd}); const data=await res.json(); if(!res.ok || !data.ok) throw new Error(data.error || 'Save failed');
      documentId=data.id; $('saved').textContent=`Saved successfully. Record ID: ${documentId}\nOriginal filename: ${data.originalName}\nOriginal file and both text versions are stored on the server.`;
      status('Saved. The original file, raw OCR text, verified text and separated content are preserved.');
    } catch(e) { status(`Save error: ${e.message}`); $('save').disabled=false; }
  });
  $('extract').disabled = true;
})();
