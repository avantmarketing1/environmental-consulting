/**
 * AI Pre-Draft Peer Review & Interactive Follow-Up Questions Modal
 * Runs a fast Senior Council Officer RAG compliance check before committing to final report prose.
 * Auto-proceeds when ready; pauses with quick-answer chips + custom reply boxes when gaps or non-compliances are detected.
 */

function escR(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function ensureAiClarificationsState(assessment) {
  if (!assessment) return {};
  if (!assessment.ai_clarifications || typeof assessment.ai_clarifications !== "object") {
    assessment.ai_clarifications = {};
  }
  return assessment.ai_clarifications;
}

export function getSavedFollowupAnswers(assessment, reportKind) {
  const list = assessment?.ai_clarifications?.[reportKind];
  return Array.isArray(list) ? list : [];
}

export function updateAllClarificationBadges(assessment) {
  const pairs = [
    ["see", "aiQaBadgeSee"],
    ["ossm", "aiQaBadgeOssm"],
    ["secp", "aiQaBadgeSecp"],
    ["vmp", "aiQaBadgeVmp"],
    ["kpom", "aiQaBadgeKpom"],
  ];
  for (const [k, id] of pairs) {
    const el = document.getElementById(id);
    if (!el) continue;
    const n = getSavedFollowupAnswers(assessment, k).length;
    el.textContent = String(n);
    el.className = n > 0 ? "badge badge-pass" : "badge badge-info";
  }
}

export function closeSavedClarificationsModal() {
  document.getElementById("savedQaModal")?.classList.remove("open");
}

export function openSavedClarificationsModal(reportKind, assessment, onPersist) {
  const modal = document.getElementById("savedQaModal");
  const titleEl = document.getElementById("savedQaTitle");
  const bodyEl = document.getElementById("savedQaBody");
  if (!modal || !bodyEl || !assessment) return;

  const store = ensureAiClarificationsState(assessment);
  store[reportKind] = Array.isArray(store[reportKind]) ? store[reportKind] : [];
  const labelMap = { see: "SEE", ossm: "OSSM", secp: "SECP", vmp: "VMP", kpom: "KPoM" };
  titleEl.textContent = `💬 Saved AI Follow-Up Clarifications — ${labelMap[reportKind] || reportKind.toUpperCase()}`;

  function renderList() {
    const items = store[reportKind];
    if (!items.length) {
      bodyEl.innerHTML = `<div style="padding:14px; border-radius:8px; background:var(--surface-alt); border:1px solid var(--border); font-size:0.83rem; color:var(--muted);">No saved AI follow-up answers yet for ${labelMap[reportKind] || reportKind.toUpperCase()}. When Gemini asks clarifying questions before drafting, your answers appear here so you can edit or delete them anytime.</div>`;
      return;
    }
    bodyEl.innerHTML = `<div style="display:flex; flex-direction:column; gap:10px;">
      ${items
        .map(
          (item, idx) => `
          <div data-sqa-idx="${idx}" style="padding:10px 12px; border-radius:9px; background:var(--surface-alt); border:1px solid var(--border);">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:5px;">
              <div>
                <strong style="font-size:0.84rem; color:var(--heading);">${idx + 1}. ${escR(item.question || "Clarification")}</strong>
                ${item.clause ? ` <span class="badge badge-info" style="font-size:0.68rem;">${escR(item.clause)}</span>` : ""}
              </div>
              <button type="button" class="btn btn-danger-outline btn-sm" data-sqa-del="${idx}" style="padding:2px 7px; font-size:0.72rem;">Delete</button>
            </div>
            ${Array.isArray(item.selected_options) && item.selected_options.length ? `
              <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:6px;">
                ${item.selected_options
                  .map(
                    (opt, oIdx) => `<span class="vault-file-chip" style="font-size:0.72rem;">✓ ${escR(opt)} <button type="button" data-sqa-rm-opt="${idx}:${oIdx}" style="border:none;background:none;color:var(--fail-fg);cursor:pointer;font-weight:800;padding:0 2px;">✕</button></span>`,
                  )
                  .join("")}
              </div>
            ` : ""}
            <label style="display:block; font-size:0.71rem; font-weight:700; color:var(--muted); margin-bottom:3px;">Your Clarification / Measurements (passed directly to Gemini):</label>
            <textarea data-sqa-text="${idx}" rows="2" style="width:100%; padding:6px 8px; font-size:0.8rem; border-radius:6px; border:1px solid var(--border); background:var(--surface-input); color:var(--ink);">${escR(item.answer_text || "")}</textarea>
          </div>
        `,
        )
        .join("")}
    </div>`;

    bodyEl.querySelectorAll("[data-sqa-text]").forEach((ta) => {
      ta.addEventListener("input", () => {
        const i = Number(ta.dataset.sqaText);
        if (store[reportKind][i]) {
          store[reportKind][i].answer_text = ta.value;
          onPersist?.();
        }
      });
    });
    bodyEl.querySelectorAll("[data-sqa-rm-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [iStr, oStr] = btn.dataset.sqaRmOpt.split(":");
        const entry = store[reportKind][Number(iStr)];
        if (entry?.selected_options) {
          entry.selected_options.splice(Number(oStr), 1);
          onPersist?.();
          renderList();
        }
      });
    });
    bodyEl.querySelectorAll("[data-sqa-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        store[reportKind].splice(Number(btn.dataset.sqaDel), 1);
        updateAllClarificationBadges(assessment);
        onPersist?.();
        renderList();
      });
    });
  }

  renderList();
  modal.classList.add("open");
}

let pendingResolver = null;

export function closeAiReviewModal(result = { proceed: false }) {
  const modal = document.getElementById("aiReviewModal");
  if (modal) modal.classList.remove("open");
  if (pendingResolver) {
    const r = pendingResolver;
    pendingResolver = null;
    r(result);
  }
}

function severityStyles(sev) {
  const s = String(sev || "info").toLowerCase();
  if (s === "high") return { border: "#dc2626", badge: "badge-fail", label: "HIGH RISK / NON-COMPLIANCE" };
  if (s === "medium") return { border: "#d97706", badge: "badge-warn", label: "MEDIUM / MERIT CHECK" };
  return { border: "#0284c7", badge: "badge-info", label: "ADVISORY" };
}

function showAiReviewModal(reportKind, review, assessment, onPersist) {
  const modal = document.getElementById("aiReviewModal");
  const titleEl = document.getElementById("aiRevTitle");
  const subEl = document.getElementById("aiRevSubtitle");
  const badgeEl = document.getElementById("aiRevBadge");
  const bodyEl = document.getElementById("aiRevBody");
  if (!modal || !bodyEl) {
    return Promise.resolve({ proceed: true, followupAnswers: getSavedFollowupAnswers(assessment, reportKind) });
  }

  const labelMap = {
    see: "SEE (DA Planning)",
    ossm: "OSSM (Section 68)",
    secp: "SECP / SWMP",
    vmp: "VMP (Vegetation)",
    kpom: "KPoM (Koala)",
  };
  titleEl.textContent = `🔍 AI Pre-Draft Compliance Review — ${labelMap[reportKind] || reportKind.toUpperCase()}`;
  subEl.textContent = review.overall_summary || "Review the compliance findings and answer any follow-up questions before drafting final prose.";

  const rStat = String(review.readiness_status || "clarifications_recommended");
  if (badgeEl) {
    if (rStat === "blocking_gaps") {
      badgeEl.textContent = "Compliance Gaps Detected";
      badgeEl.className = "badge badge-fail";
    } else if (rStat === "clarifications_recommended") {
      badgeEl.textContent = "Clarifications Recommended";
      badgeEl.className = "badge badge-warn";
    } else {
      badgeEl.textContent = "Ready to Draft ✓";
      badgeEl.className = "badge badge-pass";
    }
  }

  const issues = Array.isArray(review.detected_non_compliances) ? review.detected_non_compliances : [];
  const questions = Array.isArray(review.follow_up_questions) ? review.follow_up_questions : [];
  const prevAnswers = getSavedFollowupAnswers(assessment, reportKind);

  // Track user selections per question
  const answerDrafts = questions.map((q, idx) => {
    const existing = prevAnswers.find((p) => p.question === q.question);
    return {
      id: q.id || `q${idx + 1}`,
      clause: q.clause || "",
      question: q.question || "",
      selectedOptions: new Set(existing?.selected_options || []),
      text: existing?.answer_text || "",
    };
  });

  function renderBody() {
    const issuesHtml = issues.length
      ? `
        <div style="margin-bottom:14px;">
          <h4 style="margin:0 0 8px; font-size:0.88rem; color:var(--heading);">Detected Non-Compliances, Contradictions &amp; RFI Risks (${issues.length})</h4>
          <div style="display:flex; flex-direction:column; gap:7px;">
            ${issues
              .map((iss) => {
                const st = severityStyles(iss.severity);
                return `
                  <div style="padding:8px 11px; border-radius:8px; border-left:4px solid ${st.border}; background:var(--surface-alt); border-top:1px solid var(--border); border-right:1px solid var(--border); border-bottom:1px solid var(--border); font-size:0.8rem;">
                    <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap; margin-bottom:3px;">
                      <span class="badge ${st.badge}" style="font-size:0.68rem;">${st.label}</span>
                      <strong style="color:var(--heading);">${escR(iss.clause || "Statutory Control")}</strong>
                    </div>
                    <div style="color:var(--ink);">${escR(iss.issue)}</div>
                    ${iss.suggested_strategy ? `<div style="margin-top:3px; font-size:0.75rem; color:var(--forest-700);"><strong>Suggested Strategy:</strong> ${escR(iss.suggested_strategy)}</div>` : ""}
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `
      : "";

    const questionsHtml = questions.length
      ? `
        <div>
          <h4 style="margin:0 0 8px; font-size:0.88rem; color:var(--heading);">Follow-Up Questions Before Final Draft (${questions.length})</h4>
          <div style="display:flex; flex-direction:column; gap:10px;">
            ${questions
              .map((q, qIdx) => {
                const d = answerDrafts[qIdx];
                const opts = Array.isArray(q.quick_options) ? q.quick_options : [];
                return `
                  <div data-rev-q="${qIdx}" style="padding:10px 12px; border-radius:9px; border:1px solid var(--border); background:var(--surface-alt);">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:3px;">
                      <strong style="font-size:0.85rem; color:var(--heading);">${qIdx + 1}. ${escR(q.question)}</strong>
                      ${q.clause ? `<span class="badge badge-info" style="flex-shrink:0; font-size:0.68rem;">${escR(q.clause)}</span>` : ""}
                    </div>
                    ${q.why_it_matters ? `<div style="font-size:0.74rem; color:var(--muted); margin-bottom:7px;">Why Council checks this: ${escR(q.why_it_matters)}</div>` : ""}
                    ${opts.length ? `
                      <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:7px;">
                        ${opts
                          .map((opt, oIdx) => {
                            const on = d.selectedOptions.has(opt);
                            return `<button type="button" data-rev-opt="${oIdx}" style="border:1px solid ${on ? "var(--forest-700)" : "var(--border)"}; background:${on ? "var(--forest-700)" : "var(--surface)"}; color:${on ? "#fff" : "var(--ink)"}; border-radius:999px; padding:3px 10px; font-size:0.73rem; font-weight:600; cursor:pointer; text-align:left;">${on ? "✓ " : "+ "}${escR(opt)}</button>`;
                          })
                          .join("")}
                      </div>
                    ` : ""}
                    <textarea data-rev-text rows="2" placeholder="Add exact measurements, site facts, or custom clarification for Gemini..." style="width:100%; padding:6px 8px; font-size:0.79rem; border-radius:6px; border:1px solid var(--border); background:var(--surface-input); color:var(--ink);">${escR(d.text)}</textarea>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `
      : `<div style="padding:10px 12px; border-radius:8px; background:var(--surface-alt); font-size:0.82rem; color:var(--ink);">No extra clarification questions needed — review the compliance notes above and click <strong>Apply &amp; Draft Final Prose</strong>.</div>`;

    bodyEl.innerHTML = issuesHtml + questionsHtml;

    bodyEl.querySelectorAll("[data-rev-q]").forEach((card) => {
      const qIdx = Number(card.dataset.revQ);
      const qDef = questions[qIdx];
      const draft = answerDrafts[qIdx];
      card.querySelectorAll("[data-rev-opt]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const optText = qDef?.quick_options?.[Number(btn.dataset.revOpt)];
          if (!optText) return;
          if (draft.selectedOptions.has(optText)) draft.selectedOptions.delete(optText);
          else draft.selectedOptions.add(optText);
          renderBody();
        });
      });
      const ta = card.querySelector("[data-rev-text]");
      if (ta) {
        ta.addEventListener("input", () => {
          draft.text = ta.value;
        });
      }
    });
  }

  renderBody();
  modal.classList.add("open");

  return new Promise((resolve) => {
    pendingResolver = resolve;

    const btnApply = document.getElementById("btnAiRevApplyDraft");
    const btnSkip = document.getElementById("btnAiRevSkipDraft");
    const btnCancel = document.getElementById("btnAiRevCancel");
    const btnClose = document.getElementById("btnCloseAiRevModal");

    const cleanup = () => {
      btnApply?.removeEventListener("click", onApply);
      btnSkip?.removeEventListener("click", onSkip);
      btnCancel?.removeEventListener("click", onCancel);
      btnClose?.removeEventListener("click", onCancel);
      modal.removeEventListener("click", onBackdrop);
    };

    const onApply = () => {
      cleanup();
      const store = ensureAiClarificationsState(assessment);
      const merged = [...prevAnswers];
      for (const d of answerDrafts) {
        const optsArr = Array.from(d.selectedOptions);
        const txt = (d.text || "").trim();
        if (!optsArr.length && !txt) continue;
        const entry = {
          clause: d.clause,
          question: d.question,
          selected_options: optsArr,
          answer_text: txt || null,
          answered_at: new Date().toISOString().slice(0, 10),
        };
        const exIdx = merged.findIndex((m) => m.question === d.question);
        if (exIdx >= 0) merged[exIdx] = entry;
        else merged.push(entry);
      }
      store[reportKind] = merged;
      updateAllClarificationBadges(assessment);
      onPersist?.();
      closeAiReviewModal({ proceed: true, followupAnswers: merged, review });
    };

    const onSkip = () => {
      cleanup();
      closeAiReviewModal({ proceed: true, followupAnswers: prevAnswers, review });
    };

    const onCancel = () => {
      cleanup();
      closeAiReviewModal({ proceed: false, followupAnswers: prevAnswers, review });
    };

    const onBackdrop = (e) => {
      if (e.target === modal) onCancel();
    };

    btnApply?.addEventListener("click", onApply);
    btnSkip?.addEventListener("click", onSkip);
    btnCancel?.addEventListener("click", onCancel);
    btnClose?.addEventListener("click", onCancel);
    modal.addEventListener("click", onBackdrop);
  });
}

/**
 * Runs Gemini Pre-Draft Compliance Review first, opens interactive Q&A modal ONLY when
 * non-compliances or follow-up questions are detected, and returns { proceed, followupAnswers, review }.
 */
export async function runAiPreDraftReviewAndConfirm(opts) {
  const {
    reportKind,
    reportInput,
    spatial,
    modelResult = null,
    auditResult = null,
    mapContext = null,
    questionnaire = null,
    documentSummary = "",
    customInstructions = "",
    model = "gemini-4-hydrogen",
    aiHeaders = {},
    assessment,
    statusEl = null,
    onPersist = null,
    showToast = null,
  } = opts;

  const previousFollowups = getSavedFollowupAnswers(assessment, reportKind);
  if (statusEl) {
    statusEl.textContent = `🔍 Running Senior Council Officer pre-draft compliance review (${model} + 20 statutory PDFs)...`;
  }

  try {
    const resp = await fetch("/consulting/api/ai/review-before-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...aiHeaders },
      body: JSON.stringify({
        report_kind: reportKind,
        report_input: reportInput,
        spatial,
        model_result: modelResult,
        audit_result: auditResult,
        map_context: mapContext,
        questionnaire,
        previous_followups: previousFollowups.length ? previousFollowups : null,
        document_summary: documentSummary,
        custom_instructions: customInstructions,
        model,
      }),
    });
    const raw = await resp.text();
    let data = {};
    try {
      data = JSON.parse(raw);
    } catch (_) {
      throw new Error(`HTTP ${resp.status}`);
    }
    if (!resp.ok) {
      // Non-fatal: proceed straight to drafting if review check errored
      showToast?.(`Pre-draft review skipped (${data.detail || data.error || resp.status}) — proceeding to draft.`, "info", 2800);
      return { proceed: true, followupAnswers: previousFollowups, review: null };
    }

    const review = data.review || {};
    const qCount = Array.isArray(review.follow_up_questions) ? review.follow_up_questions.length : 0;
    const highCount = (Array.isArray(review.detected_non_compliances) ? review.detected_non_compliances : []).filter(
      (x) => String(x?.severity || "").toLowerCase() === "high",
    ).length;

    // Auto-proceed smoothly when dataset is clean & ready (zero extra clicks!)
    if (review.readiness_status === "ready" && qCount === 0 && highCount === 0) {
      if (statusEl) {
        statusEl.textContent = `✓ Pre-draft compliance review clear — drafting final ${reportKind.toUpperCase()} narrative...`;
      }
      return { proceed: true, followupAnswers: previousFollowups, review };
    }

    if (statusEl) {
      statusEl.textContent = `Review found ${qCount} follow-up question(s) — answer in popup to refine your final draft.`;
    }
    return await showAiReviewModal(reportKind, review, assessment, onPersist);
  } catch (err) {
    showToast?.(`Pre-draft review unavailable (${err.message}) — drafting directly.`, "info", 2600);
    return { proceed: true, followupAnswers: previousFollowups, review: null };
  }
}
