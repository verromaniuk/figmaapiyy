const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");

const distDir = path.join(__dirname, "dist");
const outFile = path.join(distDir, "code.js");
const uiPath = path.join(__dirname, "ui.html");

fs.mkdirSync(distDir, { recursive: true });

esbuild.buildSync({
  entryPoints: [path.join(__dirname, "code.ts")],
  bundle: true,
  format: "iife",          // ✅ REQUIRED
  platform: "browser",     // ✅ REQUIRED
  target: ["es2020"],
  outfile: outFile,
  logLevel: "silent"
});

// Inline UI
let code = fs.readFileSync(outFile, "utf8");
const uiHtml = fs.readFileSync(uiPath, "utf8")
  .replace(/\\/g, "\\\\")
  .replace(/`/g, "\\`")
  .replace(/\$\{/g, "\\${");

code = code.replace(
  /figma\.showUI\([^)]*\);/,
  `figma.showUI(\`${uiHtml}\`, { width: 420, height: 600 });`
);

// Detect REAL module syntax only (not strings)
if (
  /^\s*import\s/m.test(code) ||
  /^\s*export\s/m.test(code) ||
  /\brequire\s*\(/.test(code) ||
  /module\.exports/.test(code)
) {
  console.error("❌ Plugin bundle still contains real module syntax");
  process.exit(1);
}


fs.writeFileSync(outFile, code);
console.log("✓ Plugin bundled successfully (classic script)");
