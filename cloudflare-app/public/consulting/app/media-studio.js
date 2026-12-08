/**
 * Per-Report Scoped Media Studio Controller (Voice Dictation, WebM Audio Memos,
 * Offline IndexedDB Site Photos & Cloudflare R2 Photo Sync).
 */

import { escHtml, showToast } from "./dom-utils.js?v=601dcd16";
import {
  deleteOfflinePhoto,
  getDraftKey,
  listOfflinePhotos,
  markOfflinePhotoSynced,
  saveOfflinePhoto,
} from "./offline-store.js?v=601dcd16";

const PHOTO_REPORT_SCOPES = ["see", "ossm", "secp", "vmp", "kpom"];

export function createMediaStudioController(hooks) {
  let recognition = null;
  let mediaRec = null;
  let audioChunks = [];

  function getPhotoScopes(ph) {
    const assessment = hooks.getAssessment();
    const mapVal = assessment?.photo_scopes_map?.[ph.id];
    if (Array.isArray(mapVal) && mapVal.length) return mapVal;
    if (Array.isArray(ph.report_scopes) && ph.report_scopes.length) return ph.report_scopes;
    return ["all"];
  }

  function photoMatchesReport(ph, reportKind) {
    const scopes = getPhotoScopes(ph);
    return scopes.includes("all") || scopes.includes(reportKind);
  }

  function setPhotoScopes(ph, nextScopes) {
    const assessment = hooks.getAssessment();
    const activeMediaScope = hooks.getActiveMediaScope();
    const cleaned = Array.from(new Set(nextScopes.filter(Boolean)));
    ph.report_scopes = cleaned.length ? cleaned : [activeMediaScope];
    if (assessment) {
      assessment.photo_scopes_map = assessment.photo_scopes_map || {};
      assessment.photo_scopes_map[ph.id] = [...ph.report_scopes];
    }
  }

  function getPhotosForReport(reportKind) {
    return hooks
      .getLocalPhotos()
      .filter((p) => photoMatchesReport(p, reportKind))
      .map((p) => ({
        caption: p.caption,
        ext: p.ext,
        bytes: p.bytes.slice(0),
      }));
  }

  function renderLocalPhotos() {
    const box = document.getElementById("localPhotosBox");
    const otherWrap = document.getElementById("otherProjectPhotosWrap");
    const otherBox = document.getElementById("otherProjectPhotosBox");
    if (!box) return;
    const scope = hooks.getActiveMediaScope() || "see";
    const localPhotos = hooks.getLocalPhotos();
    const inThisReport = localPhotos.filter((ph) => photoMatchesReport(ph, scope));
    const inOtherReports = localPhotos.filter((ph) => !photoMatchesReport(ph, scope));

    if (!inThisReport.length) {
      box.innerHTML = `<div style="font-size:0.79rem; color:var(--muted);">No photos attached to ${escHtml(scope.toUpperCase())} yet. Capture or choose a photo above.</div>`;
    } else {
      box.innerHTML = inThisReport
        .map((ph) => {
          const scopes = getPhotoScopes(ph);
          const pills = PHOTO_REPORT_SCOPES.map((k) => {
            const on = scopes.includes("all") || scopes.includes(k);
            return `<button type="button" class="photo-scope-pill${on ? " on" : ""}" data-ph-scope-id="${escHtml(ph.id)}" data-ph-scope-k="${k}" title="Toggle ${k.toUpperCase()} inclusion">${k.toUpperCase()}</button>`;
          }).join("");
          return `
            <div style="border:1px solid var(--border); border-radius:8px; padding:6px; width:152px; background:var(--surface-alt); font-size:0.74rem;">
              <img src="${ph.previewUrl}" alt="${escHtml(ph.caption)}" style="width:100%; height:84px; object-fit:cover; border-radius:5px;" />
              <div style="margin-top:4px; font-weight:600; color:var(--heading); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escHtml(ph.caption)}">${escHtml(ph.caption)}</div>
              <div class="photo-scope-pills">${pills}</div>
              <button type="button" data-rm-photo="${escHtml(ph.id)}" style="margin-top:5px; font-size:0.7rem; color:var(--fail-fg); background:none; border:none; cursor:pointer; padding:0;">Delete photo</button>
            </div>`;
        })
        .join("");
    }

    if (otherWrap && otherBox) {
      if (!inOtherReports.length) {
        otherWrap.style.display = "none";
        otherBox.innerHTML = "";
      } else {
        otherWrap.style.display = "block";
        otherBox.innerHTML = inOtherReports
          .map(
            (ph) => `
            <div style="border:1px dashed var(--border); border-radius:8px; padding:5px; width:132px; background:var(--surface); font-size:0.72rem; opacity:0.86;">
              <img src="${ph.previewUrl}" alt="${escHtml(ph.caption)}" style="width:100%; height:64px; object-fit:cover; border-radius:4px;" />
              <div style="margin-top:3px; font-weight:600; color:var(--heading); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escHtml(ph.caption)}">${escHtml(ph.caption)}</div>
              <button type="button" class="btn btn-outline btn-sm" data-inc-photo="${escHtml(ph.id)}" style="margin-top:4px; width:100%; padding:2px 4px; font-size:0.68rem;">+ Include in ${escHtml(scope.toUpperCase())}</button>
            </div>`,
          )
          .join("");
      }
    }

    box.querySelectorAll("[data-ph-scope-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ph = hooks.getLocalPhotos().find((p) => p.id === btn.dataset.phScopeId);
        if (!ph) return;
        const k = btn.dataset.phScopeK;
        let cur = getPhotoScopes(ph);
        if (cur.includes("all")) cur = [...PHOTO_REPORT_SCOPES];
        if (cur.includes(k)) cur = cur.filter((x) => x !== k);
        else cur.push(k);
        setPhotoScopes(ph, cur);
        renderLocalPhotos();
        hooks.syncStateFromForm();
      });
    });

    otherBox?.querySelectorAll("[data-inc-photo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ph = hooks.getLocalPhotos().find((p) => p.id === btn.dataset.incPhoto);
        if (!ph) return;
        const cur = getPhotoScopes(ph);
        setPhotoScopes(ph, [...cur, scope]);
        renderLocalPhotos();
        hooks.syncStateFromForm();
        showToast(`Included "${ph.caption}" in ${scope.toUpperCase()} report.`, "pass", 2000);
      });
    });

    box.querySelectorAll("[data-rm-photo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rmId = btn.dataset.rmPhoto;
        hooks.setLocalPhotos(hooks.getLocalPhotos().filter((p) => p.id !== rmId));
        const assessment = hooks.getAssessment();
        if (assessment?.photo_scopes_map) delete assessment.photo_scopes_map[rmId];
        deleteOfflinePhoto(rmId).catch(() => {});
        renderLocalPhotos();
        hooks.updateSidebarProgress();
        hooks.updateNetBadge();
      });
    });
  }

  async function restoreLocalPhotosFromIdb(draftKey) {
    hooks.getLocalPhotos().forEach((p) => {
      if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
    });
    const next = [];
    const savedPhotos = await listOfflinePhotos(draftKey).catch(() => []);
    for (const ph of savedPhotos) {
      if (!ph.bytes) continue;
      const blob = new Blob([ph.bytes], { type: ph.mimeType || "image/jpeg" });
      next.push({
        id: ph.id,
        caption: ph.caption,
        ext: ph.ext || "jpg",
        mimeType: ph.mimeType || "image/jpeg",
        bytes: ph.bytes,
        synced: Boolean(ph.synced),
        report_scopes: Array.isArray(ph.report_scopes) && ph.report_scopes.length ? ph.report_scopes : ["all"],
        previewUrl: URL.createObjectURL(blob),
      });
    }
    hooks.setLocalPhotos(next);
    renderLocalPhotos();
    hooks.updateSidebarProgress();
  }

  async function loadJobFiles(jobId) {
    if (!jobId) return;
    const r = await fetch(`/consulting/api/jobs/${jobId}`);
    if (!r.ok) return;
    const data = await r.json();
    const files = data.files || [];
    hooks.setR2JobFiles(files);
    const r2Box = document.getElementById("r2FilesList");
    if (r2Box) {
      r2Box.innerHTML = files.length
        ? `<strong>Stored in Cloudflare R2 (${files.length}):</strong> ` +
          files
            .map(
              (f) =>
                `<a href="/consulting/api/files/${encodeURI(String(f.r2_key || ""))}" target="_blank" class="badge badge-info" style="margin:2px;">${escHtml(f.kind)}: ${escHtml(f.filename)}</a>`,
            )
            .join("")
        : "No files uploaded to R2 for this job yet.";
    }
  }

  // Wire voice dictation
  document.getElementById("btnDictate")?.addEventListener("click", () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const st = document.getElementById("voiceStatus");
    if (!SpeechRec) {
      if (st) st.textContent = "Speech recognition requires Chrome/Edge; use Audio Memo recorder instead.";
      return;
    }
    if (recognition) {
      recognition.stop();
      recognition = null;
      document.getElementById("btnDictate").textContent = "Start Voice Dictation";
      if (st) st.textContent = "Dictation stopped.";
      return;
    }
    recognition = new SpeechRec();
    recognition.lang = "en-AU";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (ev) => {
      let txt = "";
      for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript + " ";
      document.getElementById("fVoiceTranscript").value = txt.trim();
      hooks.saveActiveReportFieldNotes();
      hooks.syncStateFromForm();
    };
    recognition.start();
    document.getElementById("btnDictate").textContent = "Stop Dictation";
    if (st) st.textContent = "Listening (en-AU)...";
  });

  // Wire WebM audio memo recorder
  document.getElementById("btnRecordAudio")?.addEventListener("click", async () => {
    const st = document.getElementById("voiceStatus");
    if (mediaRec && mediaRec.state === "recording") {
      mediaRec.stop();
      document.getElementById("btnRecordAudio").textContent = "Record Audio Memo";
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks = [];
      mediaRec = new MediaRecorder(stream);
      mediaRec.ondataavailable = (e) => audioChunks.push(e.data);
      mediaRec.onstop = async () => {
        const blob = new Blob(audioChunks, { type: "audio/webm" });
        const activeJobId = hooks.getActiveJobId();
        if (activeJobId && navigator.onLine) {
          const fd = new FormData();
          fd.append("file", blob, `voice_memo_${Date.now()}.webm`);
          fd.append("kind", "audio");
          fd.append("caption", "Field voice memo");
          await fetch(`/consulting/api/jobs/${activeJobId}/files`, { method: "POST", body: fd });
          if (st) st.textContent = "Audio memo saved to Cloudflare R2 ✓";
          loadJobFiles(activeJobId);
        } else if (st) {
          st.textContent = `Audio recorded (${Math.round(blob.size / 1024)} KB) — Save Job to D1 to upload to R2.`;
        }
      };
      mediaRec.start();
      document.getElementById("btnRecordAudio").textContent = "Stop Recording";
      if (st) st.textContent = "Recording field voice memo...";
    } catch (err) {
      if (st) st.textContent = `Microphone error: ${err.message}`;
    }
  });

  // Wire site photo upload + offline IndexedDB + R2 sync
  document.getElementById("btnUploadPhoto")?.addEventListener("click", async () => {
    const fileEl = document.getElementById("photoFileInput");
    if (!fileEl?.files.length) return showToast("Choose or capture a site photo first.", "warn");
    const file = fileEl.files[0];
    const caption = document.getElementById("photoCaptionInput").value.trim() || file.name.replace(/\.[^.]+$/, "");
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const mimeType = file.type || "image/jpeg";
    const bytes = await file.arrayBuffer();
    const previewUrl = URL.createObjectURL(file);
    const photoId = `ph_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const draftKey = getDraftKey(hooks.getActiveJobId(), hooks.getAssessment());
    const targetScopes = [hooks.getActiveMediaScope() || "see"];

    const photoObj = {
      id: photoId,
      caption,
      ext,
      mimeType,
      bytes,
      synced: false,
      report_scopes: targetScopes,
      previewUrl,
    };
    hooks.getLocalPhotos().push(photoObj);
    setPhotoScopes(photoObj, targetScopes);
    await saveOfflinePhoto({
      id: photoId,
      draftKey,
      caption,
      ext,
      mimeType,
      bytes,
      synced: false,
      report_scopes: targetScopes,
    }).catch(() => {});
    renderLocalPhotos();
    hooks.updateSidebarProgress();
    document.getElementById("photoCaptionInput").value = "";
    fileEl.value = "";

    if (navigator.onLine) {
      try {
        if (!hooks.getActiveJobId()) await hooks.saveActiveJobToD1();
        const activeJobId = hooks.getActiveJobId();
        if (activeJobId) {
          const fd = new FormData();
          fd.append("file", file);
          fd.append("kind", "photo");
          fd.append("caption", caption);
          const resp = await fetch(`/consulting/api/jobs/${activeJobId}/files`, { method: "POST", body: fd });
          if (resp.ok) {
            photoObj.synced = true;
            await markOfflinePhotoSynced(photoId, getDraftKey(activeJobId, hooks.getAssessment())).catch(() => {});
            loadJobFiles(activeJobId);
          }
        }
      } catch (_) {
        // Remains persisted in IndexedDB for offline .docx embedding & auto-sync
      }
    }
    hooks.updateNetBadge();
  });

  return {
    getPhotoScopes,
    photoMatchesReport,
    setPhotoScopes,
    getPhotosForReport,
    renderLocalPhotos,
    restoreLocalPhotosFromIdb,
    loadJobFiles,
  };
}
