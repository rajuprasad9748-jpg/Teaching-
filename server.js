// Server Hardening Patch for Express / Node Backend
const express = require("express");

function createHardenedMiddleware(app) {
  // 1. Increase JSON body size safely for base64 scans/OCR while keeping a sensible ceiling
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  // 2. Basic security headers
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  // 3. Revision-aware state guard helper
  app.locals.canApplyStateUpdate = function (currentState, incomingState) {
    if (!currentState || typeof currentState !== "object") return true;
    if (!incomingState || typeof incomingState !== "object") return false;
    const currRev = Number(currentState.clientRev) || 0;
    const nextRev = Number(incomingState.clientRev) || 0;
    if (nextRev > 0 && currRev > 0 && nextRev < currRev) {
      return false;
    }
    return true;
  };
}

module.exports = { createHardenedMiddleware };
