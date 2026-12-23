import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(appRoot, "..");
const pyTarget = path.join(appRoot, "public", "consulting", "py");
const appDir = path.join(appRoot, "public", "consulting", "app");

const filesToCopy = [
  ["src/enviro_comply/__init__.py", "enviro_comply/__init__.py"],
  ["src/enviro_comply/data/alstonville_climate.json", "enviro_comply/data/alstonville_climate.json"],
  ["src/enviro_comply/data/lismore_rules.json", "enviro_comply/data/lismore_rules.json"],
  ["src/enviro_comply/schemas/__init__.py", "enviro_comply/schemas/__init__.py"],
  ["src/enviro_comply/schemas/ossm.py", "enviro_comply/schemas/ossm.py"],
  ["src/enviro_comply/schemas/see.py", "enviro_comply/schemas/see.py"],
  ["src/enviro_comply/schemas/secp.py", "enviro_comply/schemas/secp.py"],
  ["src/enviro_comply/schemas/vmp.py", "enviro_comply/schemas/vmp.py"],
  ["src/enviro_comply/schemas/kpom.py", "enviro_comply/schemas/kpom.py"],
  ["src/enviro_comply/schemas/rfi.py", "enviro_comply/schemas/rfi.py"],
  ["src/enviro_comply/engine/__init__.py", "enviro_comply/engine/__init__.py"],
  ["src/enviro_comply/engine/lismore_model.py", "enviro_comply/engine/lismore_model.py"],
  ["src/enviro_comply/engine/compliance_rules.py", "enviro_comply/engine/compliance_rules.py"],
  ["src/enviro_comply/engine/see_rules.py", "enviro_comply/engine/see_rules.py"],
  ["src/enviro_comply/engine/secp_rules.py", "enviro_comply/engine/secp_rules.py"],
  ["src/enviro_comply/engine/vmp_rules.py", "enviro_comply/engine/vmp_rules.py"],
  ["src/enviro_comply/engine/kpom_rules.py", "enviro_comply/engine/kpom_rules.py"],
  ["src/enviro_comply/cad/__init__.py", "enviro_comply/cad/__init__.py"],
  ["src/enviro_comply/cad/dxf_builder.py", "enviro_comply/cad/dxf_builder.py"],
  ["src/enviro_comply/report/__init__.py", "enviro_comply/report/__init__.py"],
  ["src/enviro_comply/report/docx_styles.py", "enviro_comply/report/docx_styles.py"],
  ["src/enviro_comply/report/docx_builder.py", "enviro_comply/report/docx_builder.py"],
  ["src/enviro_comply/report/see_docx_builder.py", "enviro_comply/report/see_docx_builder.py"],
  ["src/enviro_comply/report/secp_docx_builder.py", "enviro_comply/report/secp_docx_builder.py"],
  ["src/enviro_comply/report/vmp_docx_builder.py", "enviro_comply/report/vmp_docx_builder.py"],
  ["src/enviro_comply/report/kpom_docx_builder.py", "enviro_comply/report/kpom_docx_builder.py"],
  ["src/enviro_comply/report/rfi_docx_builder.py", "enviro_comply/report/rfi_docx_builder.py"],
];

// Clean stale/legacy files from py target if removed from filesToCopy
const legacyStalePy = path.join(pyTarget, "enviro_comply", "cad", "dxf_generator.py");
if (fs.existsSync(legacyStalePy)) {
  fs.unlinkSync(legacyStalePy);
}

const pyHash = crypto.createHash("sha256");
let copied = 0;
for (const [srcRel, dstRel] of filesToCopy) {
  const src = path.join(repoRoot, srcRel);
  const dst = path.join(pyTarget, dstRel);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing source file: ${src}`);
  }
  const text = fs.readFileSync(src, "utf-8").replace(/\r\n/g, "\n");
  pyHash.update(dstRel).update("\0").update(text);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, text, "utf-8");
  copied++;
}

// Write single-source-of-truth Pyodide manifest consumed by pyodide-worker.js & sw.js
const pyVersion = pyHash.digest("hex").slice(0, 10);
const pyManifest = {
  version: pyVersion,
  files: filesToCopy.map(([, dstRel]) => dstRel),
};
fs.writeFileSync(path.join(pyTarget, "manifest.json"), JSON.stringify(pyManifest, null, 2) + "\n");

// Expose rules & climate directly under /consulting/data/ for instant zero-Pyodide JS calculations
const dataTarget = path.join(appRoot, "public", "consulting", "data");
fs.mkdirSync(dataTarget, { recursive: true });
fs.copyFileSync(
  path.join(repoRoot, "src/enviro_comply/data/lismore_rules.json"),
  path.join(dataTarget, "lismore_rules.json"),
);
fs.copyFileSync(
  path.join(repoRoot, "src/enviro_comply/data/alstonville_climate.json"),
  path.join(dataTarget, "alstonville_climate.json"),
);

// Compute content-based asset version hash (ignoring existing ?v=... query strings so hashing is idempotent!)
const appJsNames = fs
  .readdirSync(appDir)
  .filter((f) => f.endsWith(".js"))
  .sort();
const appJsFiles = appJsNames.map((f) => `/consulting/app/${f}`);

const assetHash = crypto.createHash("sha256");
assetHash.update(pyVersion);
for (const relUrl of ["/consulting/styles/ftf.css", ...appJsFiles]) {
  const fullPath = path.join(appRoot, "public", relUrl.replace(/^\//, ""));
  if (fs.existsSync(fullPath)) {
    const normalized = fs.readFileSync(fullPath, "utf-8").replace(/\r\n/g, "\n").replace(/\?v=[a-zA-Z0-9_-]+/g, "");
    assetHash.update(relUrl).update(normalized);
  }
}
const assetVer = assetHash.digest("hex").slice(0, 8);

// Stamp one unified ?v=<assetVer> across HTML, auth.ts, and all local JS module imports/workers
function stampFile(filePath, replacers) {
  if (!fs.existsSync(filePath)) return false;
  const before = fs.readFileSync(filePath, "utf-8");
  let after = before;
  for (const [re, rep] of replacers) {
    after = after.replace(re, rep);
  }
  if (after !== before) {
    fs.writeFileSync(filePath, after, "utf-8");
    return true;
  }
  return false;
}

let stampedCount = 0;
if (
  stampFile(path.join(appDir, "index.html"), [
    [/(\/consulting\/styles\/ftf\.css)(?:\?v=[a-zA-Z0-9_-]+)?/g, `$1?v=${assetVer}`],
    [/(\/consulting\/app\/app\.js)(?:\?v=[a-zA-Z0-9_-]+)?/g, `$1?v=${assetVer}`],
  ])
) stampedCount++;

if (
  stampFile(path.join(appRoot, "public", "consulting", "index.html"), [
    [/(\/consulting\/styles\/ftf\.css)(?:\?v=[a-zA-Z0-9_-]+)?/g, `$1?v=${assetVer}`],
  ])
) stampedCount++;

if (
  stampFile(path.join(appRoot, "src", "auth.ts"), [
    [/(\/consulting\/styles\/ftf\.css)(?:\?v=[a-zA-Z0-9_-]+)?/g, `$1?v=${assetVer}`],
  ])
) stampedCount++;

for (const jsName of appJsNames) {
  const changed = stampFile(path.join(appDir, jsName), [
    [/(from\s+["']\.\/[a-zA-Z0-9_-]+\.js)(?:\?v=[a-zA-Z0-9_-]+)?(["'])/g, `$1?v=${assetVer}$2`],
    [/(\/consulting\/app\/pyodide-worker\.js)(?:\?v=[a-zA-Z0-9_-]+)?/g, `$1?v=${assetVer}`],
  ]);
  if (changed) stampedCount++;
}

// Auto-generate sw-manifest.js so Service Worker always caches EVERY frontend JS module & Python engine file
const swManifestContent = `// AUTO-GENERATED by scripts/sync-python-engine.mjs — DO NOT EDIT MANUALLY
self.__FTF_SW_MANIFEST = ${JSON.stringify(
  {
    cacheName: `ftf-consulting-${assetVer}`,
    pyVersion,
    assetVersion: assetVer,
    precacheUrls: [
      "/consulting/",
      "/consulting/app/",
      "/consulting/styles/ftf.css",
      ...appJsFiles,
      "/consulting/data/lismore_rules.json",
      "/consulting/data/alstonville_climate.json",
      "/consulting/py/manifest.json",
    ],
    pyEngineUrls: pyManifest.files.map((rel) => `/consulting/py/${rel}`),
  },
  null,
  2,
)};
`;
fs.writeFileSync(path.join(appRoot, "public", "consulting", "sw-manifest.js"), swManifestContent);

console.log(
  `[sync-py] Synced ${copied} Python files (py:${pyVersion}), stamped ${stampedCount} files to v:${assetVer}, and updated sw-manifest.js (${appJsFiles.length} JS modules).`,
);
