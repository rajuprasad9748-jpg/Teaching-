# EduNexus OCR & Step Teaching — Language Sync Update

## Kya update kiya gaya hai:
1. **Language Detection on Upload / OCR / File Read (`detectLanguageFromText` & `runOcrAndFileRead`)**:
   - Jab aap koi image, PDF/TXT ya text upload/read karte hain, to extracted text (ya filename/text) se language automatically detect hoti hai (`hi`, `bn`, `mr`, `gu`, `ta`, `te`, `kn`, `ur`, `en`).
   - Detected language lock ho jaati hai aur UI mein **Detected / Target Language** badge mein dikhti hai (chahein to dropdown se manual override bhi kar sakte hain).
2. **Same-Language Teaching Generation (`generateTeachingInSyncedLanguage`)**:
   - **Selected step teach karein** button dabane par wahi synced/detected language (`targetLangCode` / `meta.label`) use hoti hai aur backend (`/api/teach`) ko `language` + `strictLanguageMatch: true` ke saath bheji jaati hai taaki AI result usi language mein generate kare.
