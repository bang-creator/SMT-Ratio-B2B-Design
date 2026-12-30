import { createInitialStore } from './data/seed-store.js';
import { nowStamp } from './shared/formatters.js';

export function createWorkflowContext(bridge) {
  const ctx = { bridge, fn: {}, state: {} };

  const store = createInitialStore();

  ctx.state.openCaseEditModal = null;

  ctx.state.closeAgentHistoryMenu = () => {};

  ctx.state.syncAgentContextForView = () => {};

  window.SMT_STORE = store;

  const logActivity = (caseId, type, action, actor = 'Adjuster') => {
    store.activityLog.unshift({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      caseId,
      type,
      actor,
      action,
      time: nowStamp(),
    });
  };

  let activeUxToastTimer = null;

  ctx.state.lastScenarioToastKey = '';

  const hideUxToast = () => {
    if (activeUxToastTimer) {
      clearTimeout(activeUxToastTimer);
      activeUxToastTimer = null;
    }
    const wcToast = document.getElementById('smt-toast-region');
    if (typeof wcToast?.clear === 'function') {
      wcToast.clear();
    }
  };

  const showUxToast = (htmlContent, durationMs = 4200, tone = 'info') => {
    hideUxToast();
    const wcToast = document.getElementById('smt-toast-region');
    if (typeof wcToast?.show === 'function') {
      wcToast.show({ html: htmlContent, tone, duration: durationMs });
    }
  };

  const getCaseSet = (map, caseId, initValue = null) => {
    if (!caseId) return new Set();
    let set = map[caseId];
    if (!(set instanceof Set)) {
      set = new Set();
      if (initValue) set.add(initValue);
      map[caseId] = set;
    }
    return set;
  };

  const relatedCasePreviews = new Map();

  const getRelatedCasePreview = (caseId, selectedChart) => {
    if (!caseId) return null;
    const liveCase = store.cases.find((c) => c.id === caseId);
    if (liveCase) return liveCase;
    const cached = relatedCasePreviews.get(caseId);
    if (cached && (!selectedChart || cached.selectedChart === selectedChart)) return cached;
    const source = store.cases.find((c) => c.selectedChart === selectedChart) || store.cases[0];
    if (!source) return null;
    const preview = structuredClone(source);
    preview.id = caseId;
    preview.selectedChart = selectedChart || source.selectedChart;
    relatedCasePreviews.set(caseId, preview);
    return preview;
  };

  const getCase = (caseId = store.activeCaseId) =>
    store.cases.find((c) => c.id === caseId) || relatedCasePreviews.get(caseId) || store.cases[0];

  const dialogs = {
    createCase: document.getElementById('modal-create-case'),
    closedEntry: document.getElementById('modal-closed-entry'),
    manageVideos: document.getElementById('modal-manage-videos'),
    frameLightbox: document.getElementById('modal-frame-lightbox'),
    scenarioRef: document.getElementById('modal-scenario-reference'),
    kniaLibrary: document.getElementById('modal-knia-library'),
    addModifier: document.getElementById('modal-add-modifier'),
    adjustmentChoice: document.getElementById('modal-adjustment-choice'),
    versionWarning: document.getElementById('modal-version-warning'),
    rerunConfirm: document.getElementById('modal-rerun-confirm'),
    deleteVersion: document.getElementById('modal-delete-version'),
    replaceReport: document.getElementById('modal-replace-report'),
    statementChanged: document.getElementById('modal-statement-changed'),
    closeCase: document.getElementById('modal-close-case'),
    caseHistory: document.getElementById('modal-case-history'),
    pdfPreview: document.getElementById('modal-pdf-preview'),
    exportEdit: document.getElementById('modal-export-edit'),
    exportConfirm: document.getElementById('modal-export-confirm'),
    ruleToggle: document.getElementById('modal-rule-toggle'),
    appliedRules: document.getElementById('modal-applied-rules'),
    qualityReviewReason: document.getElementById('modal-quality-review-reason'),
  };

  const isDialogOpen = (dlg) => Boolean(dlg && dlg.open);

  const openDialogSmooth = (dlg) => {
    if (!dlg) return;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.open = true;
  };

  const closeDialogSmooth = (dlg) => {
    if (!dlg) return;
    if (typeof dlg.close === 'function') dlg.close();
    else dlg.open = false;
    if (dlg === dialogs.frameLightbox) ctx.state.activeLightboxState = null;
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const openDatePicker = document.querySelector('#ux-cc-datetime-picker[open]');
      if (openDatePicker) {
        openDatePicker.hide?.(true);
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    }
  }, true);

  // ds-dialog emits ds-close on native dismissals only. These content-heavy
  // dialogs also need cleanup after Cancel, Continue and backdrop clicks.
  const transientDialogs = [dialogs.createCase, dialogs.kniaLibrary, dialogs.pdfPreview, dialogs.exportConfirm];
  const onDismiss = (dlg) => {
    if (dlg === dialogs.frameLightbox) ctx.state.activeLightboxState = null;
    dlg.dispatchEvent(new CustomEvent('ux-dialog-closed'));
  };
  const dialogState = new MutationObserver(changes => {
    for (const { target } of changes) if (!target.open) onDismiss(target);
  });
  Object.values(dialogs).forEach((dlg) => {
    if (!dlg) return;
    if (transientDialogs.includes(dlg)) {
      dialogState.observe(dlg, { attributes: true, attributeFilter: ['open'] });
    } else {
      dlg.addEventListener('ds-close', e => { if (e.target === dlg) onDismiss(dlg); });
    }
    dlg.querySelectorAll('[data-ux-dialog-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeDialogSmooth(dlg));
    });
  });

  Object.assign(ctx, {
    store,
    dialogs,
    logActivity,
    getCase,
    getRelatedCasePreview,
    getCaseSet,
    showUxToast,
    hideUxToast,
    isDialogOpen,
    openDialogSmooth,
    closeDialogSmooth,
  });


  return ctx;
}
