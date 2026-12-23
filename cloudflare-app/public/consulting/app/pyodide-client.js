/**
 * Browser-side Pyodide WebAssembly Worker RPC Client.
 */

let pyWorker = null;
let pyReqSeq = 0;
const pyPending = new Map();

export function logExport(text) {
  const el = document.getElementById("exportLog");
  if (el) el.textContent = `[${new Date().toLocaleTimeString()}] ${text}`;
}

export function getPyWorker() {
  if (!pyWorker) {
    pyWorker = new Worker("/consulting/app/pyodide-worker.js?v=46d1eb2f");
    pyWorker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === "status") {
        const badge = document.getElementById("pyBadge");
        if (badge) badge.textContent = "Pyodide: Loading...";
        logExport(msg.message);
        return;
      }
      if (msg.type === "ready") {
        const badge = document.getElementById("pyBadge");
        if (badge) {
          badge.textContent = "Pyodide: Ready (WASM)";
          badge.className = "badge badge-pass";
        }
        return;
      }
      const p = pyPending.get(msg.id);
      if (p) {
        pyPending.delete(msg.id);
        if (msg.ok) p.resolve(msg.result);
        else p.reject(new Error(msg.error));
      }
    };
  }
  return pyWorker;
}

export function callPyWorker(action, payload = {}) {
  const id = ++pyReqSeq;
  return new Promise((resolve, reject) => {
    pyPending.set(id, { resolve, reject });
    getPyWorker().postMessage({ id, action, payload });
  });
}
