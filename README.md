# Chapter Mastery — All-in-One Bugfix & Hardening Extension

Yeh modular extension pack aapke existing project ke saare identified bugs aur issues ko ek saath fix karta hai:

1. **Cropper Event Listener Leak (`app_3_2.js`):** `registerCropperListeners` aur `cleanupCropperListeners` har render/drag par purane `mousemove`, `touchmove`, `mouseup`, `touchend` listeners ko clean karte hain.
2. **Multi-Page PDF Language Lock (`app_3_2.js`):** `resolveLockedOcrLang` pehle lock hui language ko preserve rakhta hai taaki beech ke PDF page ke OCR noise se language na badle.
3. **Custom Question Answer Type (`app_3_2.js`):** `resolveAnswerTypePayload` `custom:...` aur `custom` types ko cleanly `answerType: "custom"` aur `customQuestion` mein normalize karta hai.
4. **File Input Reset (`app_3_2.js`):** `resetFileInputValue` upload ke baad input value clear karta hai taaki wahi file dobara select karne par `change` event turant trigger ho.
5. **Mobile-Friendly Prompt Modal (`app_3_2.js`):** `mobilePromptModal` native `prompt()` ki jagah responsive in-app modal kholta hai.
6. **MathJax Startup Typeset (`app_3_2.js` / `index_3.html`):** `safeTypesetMath` `MathJax.startup.promise` ke baad formula typeset karta hai.
7. **State & Security Hardening (`store.js` & `server.js`):** Client payload se hardcoded `setupKey` remove karne, `clientRev` / `updatedAt` sync check, aur `50mb` body limit + security headers.

## How to Wire Into Your Existing Files

* `index_3.html` mein `<script src="store.js"></script>` ke baad `<script src="cm_store_hardening.js"></script>` aur `<script src="cm_app_fixes.js"></script>` add karein.
* `app_3_2.js` mein cropper bindings ke liye `registerCropperListeners` / `cleanupCropperListeners`, file inputs ke `change` handler ke end mein `resetFileInputValue(e.target)`, `prompt()` calls ki jagah `await mobilePromptModal(...)`, aur `typesetMathIfAvailable()` ki jagah `safeTypesetMath()` call karein.
* `store.js` mein `saveState()` ke andar `prepareSafeStatePayload(...)` aur `shouldAcceptRemoteState(...)` ka istemal karein.
* `server.js` mein `createHardenedMiddleware(app)` attach karein.
