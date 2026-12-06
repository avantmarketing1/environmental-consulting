/**
 * Syncs statutory reference PDFs from ../reference/ into a persistent Google Gemini
 * File Search Store (managed RAG with models/gemini-embedding-2).
 *
 * Usage:
 *   npm run sync-rag                  # incremental sync (skips unchanged PDFs by SHA-256)
 *   npm run sync-rag -- --force       # re-upload all PDFs (deletes & re-indexes)
 *   npm run sync-rag -- --list        # list documents currently in the store
 *
 * Auth resolution order (never prints secrets):
 *   1. GEMINI_API_KEY env var
 *   2. cloudflare-app/.dev.vars (GEMINI_API_KEY=...)
 *   3. GCP Secret Manager via `gcloud secrets versions access latest --secret=GEMINI_API_KEY`
 */

import { execFileSync, execSync } from "node:child_process";
import os from "node:os";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(APP_DIR, "..");
const REFERENCE_DIR = path.join(REPO_ROOT, "reference");
const MANIFEST_PATH = path.join(APP_DIR, "rag-manifest.json");

const STORE_DISPLAY_NAME = "fieldtoforest-lismore-legislation";
const EMBEDDING_MODEL = "models/gemini-embedding-2";

const KNOWN_DOCS = {
  "lismore-lep-2012-latest-6-11-2026.pdf": {
    title: "Lismore LEP 2012 (Current 6 Nov 2026)",
    code: "LISMORE-LEP-2012",
    category: "LEP",
    reports: "SEE,OSSM,SECP,VMP,KPOM,RFI",
  },
  "Lismore DCP 2007 - for Land where Lismore LEP 2012 applies - as amended 4 Aug 2016.pdf": {
    title: "Lismore Development Control Plan (DCP Consolidated)",
    code: "LISMORE-DCP",
    category: "DCP",
    reports: "SEE,SECP,VMP,KPOM,RFI",
  },
  "Environmental-Planning-Assessment-Act-1979-Part-4-latest-3-12-2026.pdf": {
    title: "EP&A Act 1979 (NSW) Part 4 (Current 3 Dec 2026)",
    code: "EPA-ACT-1979",
    category: "ACT",
    reports: "SEE,RFI",
  },
  "Environmental-Planning-and-Assessment-Regulation-2021-latest-20-11-2026.pdf": {
    title: "EP&A Regulation 2021 (NSW) (Current 20 Nov 2026)",
    code: "EPA-REG-2021",
    category: "REG",
    reports: "SEE,RFI",
  },
  "Biodiversity-Conservation-Regulation-2017-Clearing-Thresholds-part-7.2-latest-9-5-2025.pdf": {
    title: "Biodiversity Conservation Regulation 2017 Part 7.2 (BOS Thresholds)",
    code: "BC-REG-2017",
    category: "REG",
    reports: "SEE,VMP,KPOM,RFI",
  },
  "SEPP-biodiversity-conservation-2021-epi-2021-0722-latest-6-12-2026.pdf": {
    title: "SEPP (Biodiversity and Conservation) 2021 (Current 6 Dec 2026)",
    code: "SEPP-BC-2021",
    category: "SEPP",
    reports: "KPOM,VMP,SEE,RFI",
  },
  "SEPP-exempt-and-complying-development-epi-2008-0572-latest-27-11-2026.pdf": {
    title: "SEPP (Exempt and Complying Development Codes) 2008 (Nov 2026)",
    code: "SEPP-CODES-2008",
    category: "SEPP",
    reports: "SEE,RFI",
  },
  "SEPP-housing-2021-epi-2021-0714-latest-23-10-2026.pdf": {
    title: "SEPP (Housing) 2021 (Current 23 Oct 2026)",
    code: "SEPP-HOUSING-2021",
    category: "SEPP",
    reports: "SEE,RFI",
  },
  "SEPP-primary-production-2021-epi-2021-0729-latest-1-7-2026.pdf": {
    title: "SEPP (Primary Production) 2021 (Current Jul 2026)",
    code: "SEPP-PP-2021",
    category: "SEPP",
    reports: "SEE,RFI",
  },
  "SEPP-resilience-and-hazards-2021epi-2021-0730-latest-4-8-2026.pdf": {
    title: "SEPP (Resilience and Hazards) 2021 (Current Aug 2026)",
    code: "SEPP-RH-2021",
    category: "SEPP",
    reports: "SEE,RFI",
  },
  "SEPP-sustainable-buildings-2022-epi-2022-0521-latest-31-10-2025.pdf": {
    title: "SEPP (Sustainable Buildings) 2022 (BASIX)",
    code: "SEPP-SB-2022",
    category: "SEPP",
    reports: "SEE,RFI",
  },
  "Planning-for-Bush-Fire-Protection-2019.pdf": {
    title: "Planning for Bush Fire Protection 2019 (NSW RFS)",
    code: "PBP-2019",
    category: "GUIDELINE",
    reports: "SEE,VMP,RFI",
  },
  "lismore-city-council-ckpom-report-2024-25.pdf": {
    title: "Lismore City Council CKPoM Report (2024-25)",
    code: "LISMORE-CKPOM",
    category: "GUIDELINE",
    reports: "KPOM,SEE,VMP,RFI",
  },
  "managing-urban-stormwater-soils-construction-volume-1-fourth-edition.pdf": {
    title: "NSW Blue Book Vol. 1 (4th Ed, Managing Urban Stormwater)",
    code: "BLUE-BOOK-V1",
    category: "GUIDELINE",
    reports: "SECP,SEE,RFI",
  },
  "northern-rivers-erosion_control_and_stormwater_management.pdf": {
    title: "Northern Rivers Erosion Control & Stormwater Guidelines",
    code: "NR-EROSION",
    category: "GUIDELINE",
    reports: "SECP,SEE,RFI",
  },
  "on-site_sewage_and_wastewater_management_strategy.pdf": {
    title: "Lismore City Council OSSM Strategy (2013)",
    code: "LISMORE-OSSM-2013",
    category: "OSSM",
    reports: "OSSM,SEE,RFI",
  },
  "NSW-Silver-Book-Environment-and-Health-Protection-Guidelines-1998-Onsite-Sewage-Management-for-Single-Households.pdf": {
    title: "NSW Silver Book (OSSM Guidelines 1998)",
    code: "NSW-SILVER-BOOK",
    category: "OSSM",
    reports: "OSSM,RFI",
  },
  "Rous-Water-On-site-Wastewater-Management-Guidelines-2008.pdf": {
    title: "Rous Water On-site Wastewater Management Guidelines (2008)",
    code: "ROUS-WATER-2008",
    category: "OSSM",
    reports: "OSSM,SEE,RFI",
  },
  "use_of_reed_beds_for_the_treatment_opf_sewage_and_wastewater_from_domestic_households.pdf": {
    title: "NSW Health Domestic Reed Beds Guidelines",
    code: "NSW-REED-BEDS",
    category: "OSSM",
    reports: "OSSM,RFI",
  },
  "applicant-how-to-submitan-application-for-approval-under-s68-of-the-lg-act-v2.0.pdf": {
    title: "NSW Planning Portal Section 68 Application Guide v2.0",
    code: "NSW-S68-GUIDE",
    category: "OSSM",
    reports: "OSSM",
  },
};

function resolveApiKey() {
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10) {
    return { key: process.env.GEMINI_API_KEY.trim(), source: "env" };
  }

  const devVarsPath = path.join(APP_DIR, ".dev.vars");
  if (fs.existsSync(devVarsPath)) {
    const content = fs.readFileSync(devVarsPath, "utf8");
    const match = content.match(/^\s*GEMINI_API_KEY\s*=\s*["']?([^"'\r\n]+)["']?/m);
    if (match && match[1].trim().length > 10) {
      return { key: match[1].trim(), source: ".dev.vars" };
    }
  }

  try {
    const key = execSync("gcloud secrets versions access latest --secret=GEMINI_API_KEY", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    if (key.length > 10) {
      return { key, source: "gcp-secret-manager" };
    }
  } catch {
    // Fall through to error
  }

  throw new Error(
    "GEMINI_API_KEY not found. Set GEMINI_API_KEY env var, add it to cloudflare-app/.dev.vars, or authenticate gcloud.",
  );
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex").slice(0, 16);
}

function deriveDocMeta(filename) {
  if (KNOWN_DOCS[filename]) {
    return KNOWN_DOCS[filename];
  }
  const cleanTitle = filename
    .replace(/\.pdf$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const code = cleanTitle
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .slice(0, 28);
  return {
    title: cleanTitle,
    code: code || "REF-DOC",
    category: "REFERENCE",
    reports: "SEE,OSSM,SECP,VMP,KPOM,RFI",
  };
}

function getMetadataValue(doc, key) {
  const list = doc?.customMetadata || doc?.custom_metadata || [];
  if (!Array.isArray(list)) return null;
  const hit = list.find((m) => m.key === key);
  return hit ? hit.stringValue ?? hit.string_value ?? hit.numericValue ?? hit.numeric_value ?? null : null;
}

async function findOrCreateStore(ai) {
  const pager = await ai.fileSearchStores.list();
  for await (const store of pager) {
    if (store.displayName === STORE_DISPLAY_NAME) {
      console.log(`[RAG] Found existing File Search Store: ${store.name} (${store.displayName})`);
      return store;
    }
  }

  console.log(`[RAG] Creating new File Search Store "${STORE_DISPLAY_NAME}" with ${EMBEDDING_MODEL}...`);
  const created = await ai.fileSearchStores.create({
    config: {
      displayName: STORE_DISPLAY_NAME,
      embeddingModel: EMBEDDING_MODEL,
    },
  });
  console.log(`[RAG] Created File Search Store: ${created.name}`);
  return created;
}

async function listStoreDocuments(apiKey, storeName) {
  const docs = [];
  let pageToken = "";
  do {
    const url =
      `https://generativelanguage.googleapis.com/v1beta/${storeName}/documents?pageSize=20&key=${encodeURIComponent(apiKey)}` +
      (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`Failed listing store documents: HTTP ${resp.status} ${await resp.text()}`);
    }
    const data = await resp.json();
    if (Array.isArray(data.documents)) docs.push(...data.documents);
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return docs;
}

/**
 * Resumable upload to Gemini Files API using system curl (handles 20–100 MB PDFs
 * reliably on Windows without Node undici stream timeouts).
 */
function resumableUploadToFilesApi(apiKey, filePath, displayName, mimeType = "application/pdf") {
  const numBytes = fs.statSync(filePath).size;
  const headerOut = path.join(os.tmpdir(), `gemini_upload_hdr_${Date.now()}_${Math.random().toString(36).slice(2)}.txt`);
  const initBody = JSON.stringify({ file: { display_name: displayName } });

  try {
    execFileSync(
      "curl.exe",
      [
        "-sS",
        "-D",
        headerOut,
        "-o",
        process.platform === "win32" ? "NUL" : "/dev/null",
        "-X",
        "POST",
        `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey}`,
        "-H",
        "X-Goog-Upload-Protocol: resumable",
        "-H",
        "X-Goog-Upload-Command: start",
        "-H",
        `X-Goog-Upload-Header-Content-Length: ${numBytes}`,
        "-H",
        `X-Goog-Upload-Header-Content-Type: ${mimeType}`,
        "-H",
        "Content-Type: application/json",
        "-d",
        initBody,
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );

    const headersText = fs.readFileSync(headerOut, "utf8");
    const m = headersText.match(/^x-goog-upload-url:\s*(.+)$/im);
    if (!m) {
      throw new Error(`Resumable upload start did not return x-goog-upload-url. Headers:\n${headersText.slice(0, 400)}`);
    }
    const uploadUrl = m[1].trim();

    const respJson = execFileSync(
      "curl.exe",
      [
        "-sS",
        "--max-time",
        "600",
        "-X",
        "POST",
        uploadUrl,
        "-H",
        `Content-Length: ${numBytes}`,
        "-H",
        "X-Goog-Upload-Offset: 0",
        "-H",
        "X-Goog-Upload-Command: upload, finalize",
        "--data-binary",
        `@${filePath}`,
      ],
      { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
    );

    const parsed = JSON.parse(respJson);
    if (!parsed?.file?.name) {
      throw new Error(`Files API upload failed: ${respJson.slice(0, 400)}`);
    }
    return parsed.file;
  } finally {
    try {
      fs.unlinkSync(headerOut);
    } catch {
      // ignore
    }
  }
}

async function pollOperation(ai, op, label, timeoutMs = 8 * 60 * 1000) {
  const startedAt = Date.now();
  let polls = 0;
  let cur = op;
  while (!cur.done) {
    await new Promise((r) => setTimeout(r, 4000));
    polls += 1;
    try {
      cur = await ai.operations.get({ operation: cur });
    } catch (pollErr) {
      console.log(`  [POLL-WARN] ${label}: ${pollErr instanceof Error ? pollErr.message : String(pollErr)}`);
    }
    if (polls % 5 === 0 && !cur.done) {
      const sec = Math.round((Date.now() - startedAt) / 1000);
      console.log(`  [INDEXING]  ${label} (${sec}s elapsed)...`);
    }
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error(`Timed out after ${Math.round(timeoutMs / 1000)}s waiting for indexing of ${label}`);
    }
  }
  if (cur.error) {
    throw new Error(`Indexing failed for ${label}: ${JSON.stringify(cur.error)}`);
  }
  return cur;
}

function extractPdfTextWithPython(filePath, title) {
  const pyExe = path.join(REPO_ROOT, ".venv", "Scripts", "python.exe");
  const pythonBin = fs.existsSync(pyExe) ? pyExe : "python";
  const outTxt = path.join(os.tmpdir(), `rag_extract_${Date.now()}_${Math.random().toString(36).slice(2)}.txt`);
  const script = `
import sys, pathlib
src, out, title = sys.argv[1], sys.argv[2], sys.argv[3]
parts = []
total_pages = 0
try:
    import fitz
    doc = fitz.open(src)
    total_pages = len(doc)
    for i, page in enumerate(doc, 1):
        t = (page.get_text("text") or "").strip()
        if t:
            parts.append(f"=== {title} | Page {i} of {total_pages} ===\\n{t}")
    doc.close()
except ImportError:
    from pypdf import PdfReader
    r = PdfReader(src)
    total_pages = len(r.pages)
    for i, page in enumerate(r.pages, 1):
        t = (page.extract_text() or "").strip()
        if t:
            parts.append(f"=== {title} | Page {i} of {total_pages} ===\\n{t}")
pathlib.Path(out).write_text("\\n\\n".join(parts), encoding="utf-8")
print(f"extracted_pages={len(parts)} total_pages={total_pages} bytes={pathlib.Path(out).stat().st_size}")
`;
  const summary = execFileSync(pythonBin, ["-c", script, filePath, outTxt, title], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  return { outTxt, summary };
}

async function uploadSinglePdf(ai, apiKey, storeName, filePath, filename, meta, sha) {
  const sizeBytes = fs.statSync(filePath).size;
  const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);
  const customMetadata = [
    { key: "doc_code", stringValue: meta.code },
    { key: "category", stringValue: meta.category },
    { key: "reports", stringValue: meta.reports },
    { key: "filename", stringValue: filename },
    { key: "sha256", stringValue: sha },
  ];

  // Very large consolidated PDFs (> 12 MB, e.g. 555p Blue Book, 747p Lismore DCP) are extracted
  // to clean page-numbered UTF-8 text so all clauses & tables index cleanly in seconds.
  const uploadAsExtractedText = async (reason) => {
    const startedAt = Date.now();
    console.log(`  [EXTRACT-TXT]      ${meta.title} (${sizeMb} MB — ${reason})...`);
    const { outTxt, summary } = extractPdfTextWithPython(filePath, meta.title);
    try {
      console.log(`  [UPLOAD-TXT]       ${meta.title} (${summary})...`);
      const op = await ai.fileSearchStores.uploadToFileSearchStore({
        file: outTxt,
        fileSearchStoreName: storeName,
        config: {
          displayName: meta.title,
          mimeType: "text/plain",
          customMetadata,
        },
      });
      await pollOperation(ai, op, meta.title);
      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      console.log(`  [READY]            ${meta.title} (text-indexed in ${elapsedSec}s)`);
    } finally {
      try {
        fs.unlinkSync(outTxt);
      } catch {
        // ignore
      }
    }
  };

  if (sizeBytes > 12 * 1024 * 1024) {
    await uploadAsExtractedText("large consolidated PDF");
    return;
  }

  const startedAt = Date.now();
  try {
    console.log(`  [UPLOAD]           ${meta.title} (${sizeMb} MB)...`);
    const op = await ai.fileSearchStores.uploadToFileSearchStore({
      file: filePath,
      fileSearchStoreName: storeName,
      config: {
        displayName: meta.title,
        mimeType: "application/pdf",
        customMetadata,
      },
    });
    await pollOperation(ai, op, meta.title);
    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`  [READY]            ${meta.title} (indexed in ${elapsedSec}s)`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`  [FALLBACK-TXT]     ${meta.title} raw PDF failed (${msg.slice(0, 120)}) -> extracting clean page text...`);
    await uploadAsExtractedText("legacy PDF text fallback");
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const force = args.has("--force");
  const listOnly = args.has("--list");

  const { key, source } = resolveApiKey();
  console.log(`[RAG] Authenticated via ${source}.`);
  const ai = new GoogleGenAI({ apiKey: key });

  const store = await findOrCreateStore(ai);
  const existingDocs = await listStoreDocuments(key, store.name);

  if (listOnly) {
    console.log(`\nStore: ${store.name} (${existingDocs.length} documents)`);
    for (const d of existingDocs) {
      const code = getMetadataValue(d, "doc_code") || "-";
      const cat = getMetadataValue(d, "category") || "-";
      const sha = getMetadataValue(d, "sha256") || "-";
      console.log(` - [${cat}] ${d.displayName} (code=${code}, sha=${sha}, state=${d.state || "ACTIVE"})`);
    }
    return;
  }

  if (!fs.existsSync(REFERENCE_DIR)) {
    throw new Error(`Reference directory not found: ${REFERENCE_DIR}`);
  }

  const pdfFiles = fs
    .readdirSync(REFERENCE_DIR)
    .filter((f) => f.toLowerCase().endsWith(".pdf"))
    .sort();

  if (pdfFiles.length === 0) {
    throw new Error(`No PDF files found in ${REFERENCE_DIR}`);
  }

  console.log(`[RAG] Found ${pdfFiles.length} PDFs in reference/. Checking against ${existingDocs.length} remote docs...`);

  // Index existing remote docs by filename (or displayName fallback)
  const existingByFilename = new Map();
  for (const d of existingDocs) {
    const fn = getMetadataValue(d, "filename");
    if (fn) {
      if (!existingByFilename.has(fn)) existingByFilename.set(fn, []);
      existingByFilename.get(fn).push(d);
    }
  }

  const toUpload = [];
  const skipped = [];
  const localSet = new Set(pdfFiles);

  for (const filename of pdfFiles) {
    const fullPath = path.join(REFERENCE_DIR, filename);
    const meta = deriveDocMeta(filename);
    const sha = sha256File(fullPath);
    const remoteList = existingByFilename.get(filename) || [];

    const exactMatch =
      !force &&
      remoteList.length === 1 &&
      getMetadataValue(remoteList[0], "sha256") === sha &&
      remoteList[0].state !== "STATE_FAILED";

    if (exactMatch) {
      skipped.push({ filename, meta, sha });
      continue;
    }

    // Delete any stale or duplicate versions of this filename first
    for (const stale of remoteList) {
      console.log(`  [DELETE] Removing outdated remote copy of ${filename} (${stale.name})...`);
      await ai.fileSearchStores.documents.delete({
        name: stale.name,
        config: { force: true },
      });
    }

    toUpload.push({ fullPath, filename, meta, sha });
  }

  // Clean up remote documents whose source PDF was removed from reference/
  for (const [remoteFn, remoteList] of existingByFilename.entries()) {
    if (!localSet.has(remoteFn)) {
      for (const orphan of remoteList) {
        console.log(`  [PRUNE]  Removing deleted local PDF from store: ${remoteFn}`);
        await ai.fileSearchStores.documents.delete({
          name: orphan.name,
          config: { force: true },
        });
      }
    }
  }

  // Sort smallest-first so quick statutes index immediately before large consolidated PDFs
  toUpload.sort((a, b) => fs.statSync(a.fullPath).size - fs.statSync(b.fullPath).size);

  console.log(`[RAG] Unchanged: ${skipped.length} | To index: ${toUpload.length}`);

  // Upload sequentially for huge PDFs so bandwidth & indexing stay rock-solid
  const CONCURRENCY = 1;
  let nextIdx = 0;
  const failures = [];

  async function worker() {
    while (nextIdx < toUpload.length) {
      const idx = nextIdx++;
      const item = toUpload[idx];
      try {
        await uploadSinglePdf(ai, key, store.name, item.fullPath, item.filename, item.meta, item.sha);
      } catch (err) {
        console.error(`  [ERROR]  ${item.filename}: ${err instanceof Error ? err.message : String(err)}`);
        failures.push({ filename: item.filename, error: err instanceof Error ? err.message : String(err) });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, toUpload.length) }, () => worker()));

  const finalStore = await ai.fileSearchStores.get({ name: store.name });
  const finalDocs = await listStoreDocuments(key, store.name);

  const manifest = {
    store_name: store.name,
    display_name: STORE_DISPLAY_NAME,
    embedding_model: EMBEDDING_MODEL,
    synced_at: new Date().toISOString(),
    active_documents_count: Number(finalStore.activeDocumentsCount ?? finalDocs.length),
    size_bytes: Number(finalStore.sizeBytes ?? 0),
    documents: pdfFiles.map((filename) => {
      const fullPath = path.join(REFERENCE_DIR, filename);
      const meta = deriveDocMeta(filename);
      return {
        filename,
        title: meta.title,
        code: meta.code,
        category: meta.category,
        reports: meta.reports.split(","),
        size_mb: Number((fs.statSync(fullPath).size / (1024 * 1024)).toFixed(2)),
        sha256: sha256File(fullPath),
      };
    }),
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n", "utf8");

  console.log("\n=== Gemini File Search Store Sync Complete ===");
  console.log(`Store Name:       ${store.name}`);
  console.log(`Active Documents: ${manifest.active_documents_count} (remote listed: ${finalDocs.length})`);
  console.log(`Manifest Written: ${path.relative(REPO_ROOT, MANIFEST_PATH)}`);

  if (failures.length > 0) {
    console.error(`\n${failures.length} file(s) failed to upload:`);
    for (const f of failures) console.error(` - ${f.filename}: ${f.error}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[RAG SYNC FATAL]", err instanceof Error ? err.message : err);
  process.exit(1);
});
