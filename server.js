const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const { createHardenedMiddleware } = require("./server_hardening");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
createHardenedMiddleware(app);

// Serve static frontend files if present in project root
const publicDir = path.resolve(__dirname);
app.use(express.static(publicDir));

// Health check endpoint for Render / monitoring
app.get("/health", (req, res) => {
  res.status(200).json({ ok: true, timestamp: Date.now() });
});

// Fallback to index_3.html or index.html for SPA/web routes
app.get("*", (req, res) => {
  const index3 = path.join(publicDir, "index_3.html");
  const index1 = path.join(publicDir, "index.html");
  if (fs.existsSync(index3)) {
    return res.sendFile(index3);
  }
  if (fs.existsSync(index1)) {
    return res.sendFile(index1);
  }
  return res.status(200).send("Server is running.");
});

// Global error handler so unhandled errors don't crash the process silently
app.use((err, req, res, next) => {
  console.error("Unhandled server error:", err);
  res.status(err.status || 500).json({ error: err.message || "Internal Server Error" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server listening on port ${PORT}`);
});
