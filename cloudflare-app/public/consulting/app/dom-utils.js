/**
 * Shared DOM, XSS-safe HTML escaping, Toast, Confirm Dialog, SVG Lightbox & Rasterization utilities
 * for Field To Forest Environmental Consulting Studio.
 */

export function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function showToast(message, variant = "info", durationMs = 3600) {
  const stack = document.getElementById("toastStack");
  if (!stack) return;
  const item = document.createElement("div");
  item.className = `toast-item ${variant}`;
  item.textContent = message;
  stack.appendChild(item);
  setTimeout(() => {
    item.style.opacity = "0";
    item.style.transition = "opacity 0.2s ease";
    setTimeout(() => item.remove(), 220);
  }, durationMs);
}

export function showConfirmDialog(title, body, okLabel = "Confirm") {
  return new Promise((resolve) => {
    const modal = document.getElementById("confirmModal");
    if (!modal) return resolve(window.confirm(`${title}\n\n${body}`));
    document.getElementById("confirmModalTitle").textContent = title;
    document.getElementById("confirmModalBody").textContent = body;
    const okBtn = document.getElementById("btnConfirmOk");
    const cancelBtn = document.getElementById("btnConfirmCancel");
    okBtn.textContent = okLabel;
    modal.classList.add("open");

    const cleanup = (result) => {
      modal.classList.remove("open");
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      modal.removeEventListener("click", onBackdrop);
      resolve(result);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onBackdrop = (e) => {
      if (e.target === modal) cleanup(false);
    };
    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
    modal.addEventListener("click", onBackdrop);
  });
}

export function openDrawingLightbox(frameEl) {
  const svg = frameEl?.querySelector("svg");
  const modal = document.getElementById("drawingLightbox");
  const canvas = document.getElementById("lightboxCanvas");
  const titleEl = document.getElementById("lightboxTitle");
  if (!svg || !modal || !canvas) return;
  titleEl.textContent = frameEl.dataset.zoomTitle || "Engineering Drawing Preview";
  canvas.innerHTML = svg.outerHTML;
  modal.classList.add("open");
}

export function openSvgLightbox(title, svgMarkup) {
  const modal = document.getElementById("drawingLightbox");
  const canvas = document.getElementById("lightboxCanvas");
  const titleEl = document.getElementById("lightboxTitle");
  if (!svgMarkup || !modal || !canvas) return;
  titleEl.textContent = title || "Engineering Drawing Preview";
  canvas.innerHTML = svgMarkup;
  modal.classList.add("open");
}

export function closeDrawingLightbox() {
  document.getElementById("drawingLightbox")?.classList.remove("open");
}

export function initLightboxListeners() {
  document.getElementById("btnCloseLightbox")?.addEventListener("click", closeDrawingLightbox);
  document.getElementById("drawingLightbox")?.addEventListener("click", (e) => {
    if (e.target.id === "drawingLightbox") closeDrawingLightbox();
  });
  document.addEventListener("click", (e) => {
    const frame = e.target.closest(".drawing-frame");
    if (frame && frame.querySelector("svg")) {
      openDrawingLightbox(frame);
    }
  });
}

export async function rasterizeSvgToPngArrayBuffer(svgString, label = "SVG") {
  return new Promise((resolve) => {
    const vb = svgString.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
    const vw = vb ? Math.round(Number(vb[1])) : 740;
    const vh = vb ? Math.round(Number(vb[2])) : 560;
    const normalizedSvg = svgString.replace(/<svg\b([^>]*)>/, (m, attrs) => {
      const cleaned = attrs
        .replace(/\swidth="[^"]*"/g, "")
        .replace(/\sheight="[^"]*"/g, "");
      return `<svg${cleaned} width="${vw}" height="${vh}">`;
    });

    const img = new Image();
    const blob = new Blob([normalizedSvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = vw * 2;
      canvas.height = vh * 2;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(async (pngBlob) => {
        resolve(pngBlob ? await pngBlob.arrayBuffer() : null);
      }, "image/png");
    };
    img.onerror = (e) => {
      console.error(`[rasterizeSvgToPngArrayBuffer] Failed to rasterize ${label}:`, e);
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export function downloadBlob(blob, filename) {
  const u = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = u;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}
