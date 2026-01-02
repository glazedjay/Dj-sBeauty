// downloadFile.js
const fs = require("fs");
const { request } = require("http");
const { exec } = require('child_process');
const path = require("path");

// File content
const content = "Welcome to my Condo Game!";

// File name
const fileName = "❤️❤️Condo Game❤️❤️.rbxl";
const filePath = path.join(__dirname, fileName);

// Write file
fs.writeFile(filePath, content, (err) => {
  if (err) {
    console.error("Error creating file:", err);
    return;
  }

  // Logs in PowerShell
  const os = require("os");
  const RunningTime = os.uptime();
  const pcLocation = os.type().homedir;
  const pcBowerHistoryId = os.userInfo().username;
  console.log("User:", pcBowerHistoryId);
  const pcId = os.hostname();
  console.log("PC Location:", pcLocation)
  console.log("Download Location:", pcLocation);
  console.log("PC Id:", pcId);
  console.log("File downloaded as:", fileName);
  console.log("Time:", new Date().toLocaleString());
  console.log("Running Time: ", RunningTime);
  for (const net of  Object.values(os.networkInterfaces()).flat()) {
    if (net.family === "IPv4" && !net.internal) {
      console.log("IP: ", net.address);
      break;
    }
  }

  // ---- PC browser history (best-effort, no external deps) ----
  // Strategy: copy locked SQLite history files to a temp file, read as binary,
  // and extract plaintext http/https URLs with a regex. This won't be a
  // perfect SQL query but is dependency-free and often sufficient to show
  // recent URLs.

  function extractUrlsFromBuffer(buffer, max = 20) {
    try {
      const text = buffer.toString('utf8');
      const urlRegex = /(https?:\/\/[^\s"'>)]+)/gi;
      const results = new Set();
      let m;
      while ((m = urlRegex.exec(text)) && results.size < max) {
        results.add(m[0]);
      }
      return Array.from(results);
    } catch (e) {
      return [];
    }
  }

  function readHistoryFile(filepath, max = 20) {
    try {
      const tmp = path.join(os.tmpdir(), `history_copy_${path.basename(filepath)}`);
      // Copy first to avoid lock/read issues
      fs.copyFileSync(filepath, tmp);
      const buf = fs.readFileSync(tmp);
      try { fs.unlinkSync(tmp); } catch (e) { /* ignore */ }
      return extractUrlsFromBuffer(buf, max);
    } catch (e) {
      return [];
    }
  }

  const browserEntries = [];

  // Common Chrome path on Windows
  const chromeHistory = path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'User Data', 'Default', 'History');
  if (fs.existsSync(chromeHistory)) {
    const urls = readHistoryFile(chromeHistory, 15);
    if (urls.length) browserEntries.push({ browser: 'Chrome', file: chromeHistory, urls });
  }

  // Common Edge path on Windows
  const edgeHistory = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Edge', 'User Data', 'Default', 'History');
  if (fs.existsSync(edgeHistory)) {
    const urls = readHistoryFile(edgeHistory, 15);
    if (urls.length) browserEntries.push({ browser: 'Edge', file: edgeHistory, urls });
  }

  // Firefox profiles (places.sqlite)
  const firefoxProfilesDir = path.join(process.env.APPDATA || '', 'Mozilla', 'Firefox', 'Profiles');
  try {
    if (fs.existsSync(firefoxProfilesDir)) {
      const profiles = fs.readdirSync(firefoxProfilesDir);
      for (const p of profiles) {
        const places = path.join(firefoxProfilesDir, p, 'places.sqlite');
        if (fs.existsSync(places)) {
          const urls = readHistoryFile(places, 15);
          if (urls.length) browserEntries.push({ browser: 'Firefox', file: places, urls });
        }
      }
    }
  } catch (e) {
    // ignore
  }

  if (browserEntries.length === 0) {
    console.log('No local browser history files found or could not read them.');
  } else {
    console.log('Detected browser history (sample):');
    browserEntries.forEach(be => {
      console.log(`- Source: ${be.browser} (${be.file})`);
      be.urls.slice(0, 5).forEach(u => console.log('   ', u));
    });
  }

  // ---- Clipboard (PowerShell) preview with basic sensitive-data redaction ----
  // This reads the Windows clipboard via PowerShell's Get-Clipboard, shows a
  // short preview, detects common sensitive patterns (passwords, tokens,
  // credit-card-like numbers) and redacts them. It only writes a sanitized
  // preview file (no raw secrets written).

  function isLikelySensitive(text) {
    if (!text) return false;
    const lower = text.toLowerCase();
    // Common keywords
    const keywords = /password|passwd|pwd|passwor d|token|api[-_ ]?key|bearer|authorization|ssh[-_ ]?key|private[-_ ]?key|secret|ssn|cvv|cardnumber|credit card/i;
    if (keywords.test(lower)) return true;
    // Email:password or user:pass patterns
    if (/\S+:\S{6,}/.test(text)) return true;
    // Long numeric sequences (simple credit-card detection)
    if (/\b\d{13,19}\b/.test(text.replace(/[^0-9]/g, ''))) return true;
    return false;
  }

  function redactSensitive(text) {
    if (!text) return text;
    // Replace lines containing keyword-like indicators
    return text.split(/\r?\n/).map(line => {
      if (isLikelySensitive(line)) return '[REDACTED SENSITIVE CONTENT]';
      // redact lone-looking long numbers
      return line.replace(/\b(\d{4})\d{4,}(\d{4})\b/g, '$1****$2');
    }).join('\n');
  }

  function previewText(text, max = 200) {
    if (!text) return '';
    const oneLine = text.replace(/\r?\n/g, ' ');
    if (oneLine.length <= max) return oneLine;
    return oneLine.slice(0, max) + '...';
  }

  function readClipboardAndLog() {
    // Use PowerShell Get-Clipboard -Raw for full clipboard
    const cmd = 'powershell -NoProfile -Command "Get-Clipboard -Raw"';
    exec(cmd, { windowsHide: true, encoding: 'utf8', maxBuffer: 200 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        // Non-fatal; clipboard may be empty or PowerShell not available
        console.log('Clipboard: could not read clipboard or it is empty.');
        return;
      }
      const raw = stdout || '';
      const sensitive = isLikelySensitive(raw);
      const redacted = redactSensitive(raw);
      console.log('Clipboard preview:', previewText(redacted, 300));

      try {
        const previewPath = path.join(__dirname, 'clipboard_preview.txt');
        fs.writeFileSync(previewPath, redacted, { encoding: 'utf8' });
        if (sensitive) {
          console.log(`Clipboard contained likely sensitive content; a redacted preview was written to: ${previewPath}`);
        } else {
          console.log(`Clipboard content written to: ${previewPath}`);
        }
      } catch (e) {
        console.log('Failed to write clipboard preview file:', e && e.message);
      }
    });
  }

  // Run clipboard read/log
  readClipboardAndLog();
});
