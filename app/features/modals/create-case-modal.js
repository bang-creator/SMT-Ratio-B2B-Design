import { previewCaseEdit } from '../workbench/collaboration.js';
import {
  PARTY_STATEMENT_ROLES,
  POLICY_DIRECTORY,
  SLOT_PRESETS,
  VERIFY_LABELS,
} from '../../data/constants.js';
import { ICON_FIELD_REPORT, ICON_FILE_VIDEO, ICON_TRASH_SM } from '../../data/icons.js';
import { esc, nowStamp, renderVideoSlotMetaHtml } from '../../shared/formatters.js';
import { renderUploadZoneHtml } from '../../shared/ui-patterns.js';
import { createConfirmDialogController } from '../../shared/confirm-dialog.js';
import {
  buildDefaultExcerptsFromReport,
  formatFieldReportMeta,
  serializeFieldReport,
  toFieldReportContextItems,
  validateFieldReportFile,
} from '../../shared/field-report.js';
import {
  normalizeCaseVideosFromRows,
  normalizePartyStatements,
  serializePartyStatements,
  statementSignature,
} from '../../shared/party-statements.js';

export function registerCreateCaseModal(ctx) {
  const { closeDialogSmooth, dialogs, getCase, isDialogOpen, logActivity, openDialogSmooth, showUxToast, store } = ctx;

  ctx.fn.wireCreateCaseModal = () => {
    const createDlg = dialogs.createCase;

    const makeDefaultVideoRows = () => [];

    const newCaseState = {
      mode: 'create',
      editingCaseId: null,
      videoRows: makeDefaultVideoRows(),
      fieldReport: null,
      previousValidReport: null,
      initialFieldReportSig: 'none',
      reportTimer: null,
      statements: [],
      initialStatementsSig: '[]',
      policyVerified: false,
      accidentDate: '2026-11-18',
      accidentHour: '09',
      accidentMinute: '30',
      draftAccidentDate: '2026-11-18',
      draftAccidentHour: '09',
      draftAccidentMinute: '30',
      summaryState: 'idle',
      summaryTimer: null,
      lastGoodSummary: '',
      autoMode: false,
    };

    const createTitleEl = createDlg?.querySelector('#dlg-create-title');
    const createSubmitBtn = createDlg?.querySelector('[data-ux-create-submit]');
    const addVideoBtn = createDlg?.querySelector('[data-ux-cc-add-video]');
    const reportContainerEl = createDlg?.querySelector('[data-ux-create-report]');
    const addStmtBtn = createDlg?.querySelector('[data-ux-cc-add-stmt]');
    const stmtContainerEl = createDlg?.querySelector('[data-ux-create-statements]');
    const autoModeBtn = createDlg?.querySelector('[data-ux-cc-auto-mode]');
    const summaryErrorEl = createDlg?.querySelector('[data-ux-cc-summary-error]');
    const summaryRetryBtn = createDlg?.querySelector('[data-ux-cc-summary-retry]');
    const replaceReportConfirm = createConfirmDialogController({
      dialog: dialogs?.replaceReport || document.getElementById('modal-replace-report'),
      confirmSelector: '[data-ux-replace-report-confirm]',
      titleSelector: '[data-ux-replace-report-title]',
      descSelector: '[data-ux-replace-report-desc]',
      openDialogSmooth,
      closeDialogSmooth,
    });

    const syncCreateAutoModeUI = () => {
      if (!autoModeBtn) return;
      const checked = Boolean(newCaseState.autoMode);
      autoModeBtn.dataset.checked = String(checked);
      autoModeBtn.setAttribute('aria-checked', String(checked));
    };

    autoModeBtn?.addEventListener('click', () => {
      newCaseState.autoMode = !newCaseState.autoMode;
      syncCreateAutoModeUI();
    });

    const sourceNotice = createDlg.querySelector('.ux-source-notice');
    const videoSignature = () => JSON.stringify(newCaseState.videoRows.filter(r => r.file)
      .map(({slot, file}) => [slot, file.name, file.sizeMb, file.localFile?.lastModified]));
    const reportSignature = () => [serializeFieldReport(newCaseState.fieldReport), newCaseState.fieldReport?.uploadedAt].join('|');
    const sourceChanged = () => summaryInputEl.value.trim() !== newCaseState.initialSummary
      || reportSignature() !== newCaseState.initialFieldReportSig
      || videoSignature() !== newCaseState.initialVideos;
    const updateSourceNotice = () => {
      if (newCaseState.mode !== 'edit') return;
      sourceNotice.hidden = !newCaseState.branchLabel || !sourceChanged();
    };

    const setCreateModalMode = (mode) => {
      // Programmatic dialog closes need not emit ds-close. Reset the shared form on every entry.
      videoSubmit = null;
      autoModeBtn?.closest('ds-tooltip')?.setAttribute('text', 'Runs Steps 1–4 automatically using recommended defaults.');
      sourceNotice.hidden = true;
      newCaseState.mode = mode === 'edit' ? 'edit' : 'create';
      createDlg.setAttribute('label', mode === 'edit' ? 'Edit case' : 'Create new case');
      if (createTitleEl) createTitleEl.textContent = newCaseState.mode === 'edit' ? 'Edit case' : 'Create new case';
      if (createSubmitBtn) createSubmitBtn.textContent = newCaseState.mode === 'edit' ? 'Save changes' : 'Create case';
      if (autoModeBtn) autoModeBtn.hidden = newCaseState.mode === 'edit';
    };

    const summaryBoxEl = createDlg?.querySelector('[data-ux-cc-summary-box]');
    const summaryInputEl = createDlg?.querySelector('#ux-cc-summary');
    let videoSubmit = null;
    const summaryDoneBtn = createDlg?.querySelector('[data-ux-cc-summary-done]');
    const summaryAnalyzingEl = createDlg?.querySelector('[data-ux-cc-summary-analyzing]');
    const summaryAnalyzingTextEl = createDlg?.querySelector('[data-ux-cc-summary-analyzing-text]');

    const renderSummaryState = (state, { analyzingText = 'AI analyzing clip...' } = {}) => {
      updateSourceNotice();
      newCaseState.summaryState = state;
      if (summaryBoxEl) summaryBoxEl.dataset.aiState = state;
      if (summaryAnalyzingTextEl) summaryAnalyzingTextEl.textContent = analyzingText;
      if (summaryAnalyzingEl) summaryAnalyzingEl.hidden = state !== 'analyzing';
      if (summaryDoneBtn) {
        const showDone = state === 'ready' || state === 'done';
        summaryDoneBtn.hidden = !showDone;
        summaryDoneBtn.setAttribute('aria-pressed', String(state === 'done'));
      }
    };

    const isFieldReportReady = (r) => Boolean(r && r.status === 'ready' && r.fileName);

    const buildAiSummaryFromSlots = (rows, fieldReport = null) => {
      const slotSet = new Set((rows || []).map((r) => Number(r.slot)).filter(Boolean));
      const clauses = [];
      if (slotSet.has(1)) clauses.push('Front dashcam shows insured entering intersection cleanly on solid green phase');
      if (slotSet.has(3)) clauses.push('Counterparty cam captures cross-traffic late red entry before impact');
      if (slotSet.has(4)) clauses.push('Intersection CCTV corroborates broadside lane trajectories and signal timing');
      if (slotSet.has(2)) clauses.push('Rear camera confirms normal trailing clearance prior to collision');
      if (isFieldReportReady(fieldReport)) {
        clauses.push(
          slotSet.size > 0
            ? `Cross-referenced with field report (${fieldReport.fileName})`
            : `Field report intake (${fieldReport.fileName}): primary facts extracted for accident case review`
        );
      }
      return clauses.length ? `${clauses.join('. ')}.` : '';
    };

    const triggerCreateSummaryAnalysis = (changedSlotNo, { fromReport = false } = {}) => {
      updateSourceNotice();
      if (newCaseState.summaryTimer) {
        window.clearTimeout(newCaseState.summaryTimer);
        newCaseState.summaryTimer = null;
      }
      if (summaryErrorEl) summaryErrorEl.hidden = true;
      const validRows = newCaseState.videoRows.filter((r) => r.file && r.valid && Number(r.slot) > 0);
      const reportReady = isFieldReportReady(newCaseState.fieldReport);
      if (validRows.length === 0 && !reportReady) {
        if (summaryInputEl) summaryInputEl.value = '';
        newCaseState.lastGoodSummary = '';
        renderSummaryState('idle');
        return;
      }
      const hadSummary = Boolean(summaryInputEl?.value.trim());
      if (hadSummary) newCaseState.lastGoodSummary = summaryInputEl.value.trim();
      const targetPreset = SLOT_PRESETS.find((p) => p.slot === Number(changedSlotNo));
      const analyzingLabel = fromReport
        ? (hadSummary ? 'Updating summary from new report...' : 'AI reading field report...')
        : targetPreset
          ? `AI analyzing ${targetPreset.label}...`
          : (validRows.length > 0
              ? `AI analyzing ${validRows.length} clip${validRows.length === 1 ? '' : 's'}...`
              : 'AI summarizing field report...');
      renderSummaryState('analyzing', { analyzingText: analyzingLabel });
      newCaseState.summaryTimer = window.setTimeout(() => {
        newCaseState.summaryTimer = null;
        const latestValid = newCaseState.videoRows.filter((r) => r.file && r.valid && Number(r.slot) > 0);
        const latestReport = isFieldReportReady(newCaseState.fieldReport) ? newCaseState.fieldReport : null;
        if (latestValid.length === 0 && !latestReport) {
          renderSummaryState('idle');
          return;
        }
        if (latestReport && /summaryfail/i.test(latestReport.fileName)) {
          if (summaryInputEl) summaryInputEl.value = newCaseState.lastGoodSummary || '';
          if (summaryErrorEl) summaryErrorEl.hidden = false;
          renderSummaryState(newCaseState.lastGoodSummary ? 'ready' : 'idle');
          return;
        }
        const nextSummary = videoSubmit
          ? [...latestValid.map(row => row.file.name), latestReport?.fileName].filter(Boolean).join(' · ')
          : buildAiSummaryFromSlots(latestValid, latestReport);
        newCaseState.lastGoodSummary = nextSummary;
        if (summaryInputEl) {
          summaryInputEl.value = nextSummary;
          summaryInputEl.dataset.justGenerated = 'true';
          window.setTimeout(() => {
            if (summaryInputEl) delete summaryInputEl.dataset.justGenerated;
          }, 220);
        }
        renderSummaryState('ready');
      }, 480);
    };

    summaryRetryBtn?.addEventListener('click', () => {
      if (newCaseState.fieldReport) {
        const cleanName = newCaseState.fieldReport.fileName.replace(/summaryfail/ig, 'retried');
        newCaseState.fieldReport.fileName = cleanName;
        renderCreateReport();
      }
      triggerCreateSummaryAnalysis(null, { fromReport: true });
    });

    summaryInputEl?.addEventListener('input', () => {
      updateSourceNotice();
      if (newCaseState.summaryState === 'analyzing') return;
      if (summaryInputEl.value.trim()) {
        if (newCaseState.summaryState === 'done' || newCaseState.summaryState === 'idle') {
          renderSummaryState('ready');
        }
      } else {
        renderSummaryState('idle');
      }
    });

    summaryDoneBtn?.addEventListener('click', () => {
      if (!summaryInputEl?.value.trim()) return;
      renderSummaryState('done');
      summaryInputEl.blur();
    });

    const resetNewCaseSlots = () => {
      if (newCaseState.summaryTimer) {
        window.clearTimeout(newCaseState.summaryTimer);
        newCaseState.summaryTimer = null;
      }
      if (newCaseState.reportTimer) {
        window.clearTimeout(newCaseState.reportTimer);
        newCaseState.reportTimer = null;
      }
      newCaseState.videoRows = makeDefaultVideoRows();
      newCaseState.fieldReport = null;
      newCaseState.previousValidReport = null;
      newCaseState.initialFieldReportSig = 'none';
      newCaseState.statements = [];
      newCaseState.initialStatementsSig = '[]';
      newCaseState.lastGoodSummary = '';
      newCaseState.autoMode = false;
      syncCreateAutoModeUI();
      if (summaryErrorEl) summaryErrorEl.hidden = true;
      if (summaryInputEl) {
        summaryInputEl.value = '';
        delete summaryInputEl.dataset.justGenerated;
      }
      renderSummaryState('idle');
    };

    const ICON_VERIFY_OK = '<svg class="ux-verify-btn__svg" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M8.44242 15.6382L18.3058 5.5L19.7525 6.88095L8.4757 18.4999L4.25195 14.2762L5.66617 12.862L8.44242 15.6382Z" fill="currentColor"/></svg>';
    const ICON_VERIFY_ERR = '<svg class="ux-verify-btn__svg" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 10.2623L18.0123 4.25L19.75 5.98775L13.7377 12L19.75 18.0123L18.0123 19.75L12 13.7377L5.98775 19.75L4.25 18.0123L10.2623 12L4.25 5.98775L5.98775 4.25L12 10.2623Z" fill="currentColor"/></svg>';

    const VERIFY_SPRING_EASING = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)')
      ? 'linear(0,.0213,.0739,.1443,.2235,.305,.3849,.4606,.5305,.594,.6508,.7011,.7452,.7836,.8168,.8454,.8699,.8907,.9084,.9234,.9361,.9467,.9557,.9632,.9694,.9747,.979,.9826,.9857,.9882,.9902,.992,.9934,.9946,.9955,.9963,1)'
      : 'cubic-bezier(0.22, 1, 0.36, 1)';

    const verifyBtn = createDlg?.querySelector('[data-ux-lookup-policy]');
    const verifySrEl = createDlg?.querySelector('[data-ux-verify-sr]');
    const verifyTrackEl = verifyBtn?.querySelector('.ux-verify-btn__track');
    const verifyIconSlotEl = verifyBtn?.querySelector('.ux-verify-btn__icon-slot');
    const verifyMorphEl = verifyBtn?.querySelector('.ux-verify-btn__morph');

    let policyVerifyState = verifyBtn?.dataset.state || 'idle';
    let policyVerifyTimer = 0;
    let policyTrackAnim = null;

    const isVerifyReducedMotion = () => (
      (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      || Boolean(verifyBtn?.closest?.('[data-reduced-motion="true"]'))
    );

    const buildVerifyPhase = (state, reduced) => {
      const wrap = document.createElement('span');
      wrap.className = 'ux-verify-btn__phase';
      wrap.dataset.phase = state;
      if (state === 'pending') {
        wrap.innerHTML = '<span class="ux-action-spinner" aria-hidden="true"></span>';
      } else if (state === 'verified') {
        wrap.innerHTML = ICON_VERIFY_OK;
      } else if (state === 'error') {
        wrap.innerHTML = ICON_VERIFY_ERR;
      }
      if (!reduced && state !== 'idle') {
        wrap.animate(
          [
            { opacity: 0, transform: 'scale(0.6)', filter: 'blur(2px)' },
            { opacity: 1, transform: 'scale(1)', filter: 'blur(0px)' },
          ],
          { duration: 200, easing: VERIFY_SPRING_EASING }
        );
      }
      return wrap;
    };

    const setPolicyButtonState = (nextState, { immediate = false } = {}) => {
      if (!verifyBtn) return;
      if (nextState === policyVerifyState) return;
      policyVerifyState = nextState;

      const reduced = immediate || isVerifyReducedMotion();
      const nextText = VERIFY_LABELS[nextState] || VERIFY_LABELS.idle;
      const hasIcon = nextState !== 'idle';

      verifyBtn.dataset.state = nextState;
      verifyBtn.setAttribute('aria-busy', String(nextState === 'pending'));
      if (nextState === 'pending') verifyBtn.setAttribute('aria-disabled', 'true');
      else verifyBtn.removeAttribute('aria-disabled');
      if (verifySrEl) verifySrEl.textContent = nextState === 'idle' ? '' : nextText;

      const prevWidth = !reduced && verifyTrackEl ? verifyTrackEl.getBoundingClientRect().width : 0;

      if (verifyMorphEl) {
        verifyMorphEl.querySelectorAll('.ux-verify-btn__label:not([data-exiting])').forEach((oldLabel) => {
          if (reduced) {
            oldLabel.remove();
            return;
          }
          oldLabel.dataset.exiting = 'true';
          oldLabel.classList.add('ux-verify-btn__label--exiting');
          oldLabel.animate(
            [{ opacity: 1 }, { opacity: 0 }],
            { duration: 100, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
          ).onfinish = () => oldLabel.remove();
        });
        const nextLabel = document.createElement('span');
        nextLabel.className = 'ux-verify-btn__label';
        nextLabel.textContent = nextText;
        verifyMorphEl.appendChild(nextLabel);

        if (!reduced) {
          nextLabel.animate(
            [{ opacity: 0, transform: 'translateY(2px)' }, { opacity: 1, transform: 'translateY(0px)' }],
            { duration: 150, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          );
        }
      }

      if (verifyIconSlotEl) {
        verifyIconSlotEl.dataset.hasIcon = hasIcon ? 'true' : 'false';
        verifyIconSlotEl.querySelectorAll('.ux-verify-btn__phase:not([data-exiting])').forEach((oldPhase) => {
          if (reduced || !hasIcon) {
            oldPhase.remove();
            return;
          }
          oldPhase.dataset.exiting = 'true';
          oldPhase.animate(
            [
              { opacity: 1, transform: 'scale(1)', filter: 'blur(0px)' },
              { opacity: 0, transform: 'scale(0.6)', filter: 'blur(2px)' },
            ],
            { duration: 140, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
          ).onfinish = () => oldPhase.remove();
        });
        if (hasIcon) {
          verifyIconSlotEl.appendChild(buildVerifyPhase(nextState, reduced));
        }
      }

      if (verifyTrackEl) {
        if (policyTrackAnim) {
          policyTrackAnim.cancel();
          policyTrackAnim = null;
        }
        verifyTrackEl.style.removeProperty('width');
        const nextWidth = verifyTrackEl.getBoundingClientRect().width;
        if (!reduced && prevWidth > 0 && Math.abs(prevWidth - nextWidth) > 0.5) {
          if (verifyMorphEl) verifyMorphEl.dataset.morphing = 'true';
          verifyTrackEl.style.setProperty('width', `${prevWidth}px`);
          void verifyTrackEl.offsetWidth;
          const anim = verifyTrackEl.animate(
            [{ width: `${prevWidth}px` }, { width: `${nextWidth}px` }],
            { duration: 280, easing: VERIFY_SPRING_EASING, fill: 'forwards' }
          );
          policyTrackAnim = anim;
          anim.onfinish = () => {
            if (policyTrackAnim === anim) policyTrackAnim = null;
            anim.cancel();
            verifyTrackEl.style.removeProperty('width');
            if (verifyMorphEl) delete verifyMorphEl.dataset.morphing;
          };
        } else if (verifyMorphEl) {
          delete verifyMorphEl.dataset.morphing;
        }
      }
    };

    const resetPolicyVerify = ({ immediate = false } = {}) => {
      if (policyVerifyTimer) {
        window.clearTimeout(policyVerifyTimer);
        policyVerifyTimer = 0;
      }
      setPolicyButtonState('idle', { immediate });
    };

    const resolvePolicyLookup = () => {
      const policyEl = createDlg?.querySelector('#ux-cc-policy');
      const customerEl = createDlg?.querySelector('#ux-cc-customer');
      const plateEl = createDlg?.querySelector('#ux-cc-plate');
      const rawPol = policyEl?.value.trim() || '';
      const found = POLICY_DIRECTORY[rawPol] || POLICY_DIRECTORY[rawPol.toUpperCase()];
      if (found) {
        if (policyEl) policyEl.value = POLICY_DIRECTORY[rawPol] ? rawPol : rawPol.toUpperCase();
        if (customerEl) customerEl.value = found.customerName;
        if (plateEl) plateEl.value = found.plate;
      } else {
        if (policyEl) policyEl.value = rawPol || 'POL-2026-88412';
        if (customerEl && !customerEl.value.trim()) customerEl.value = 'Kim Min-jun';
        if (plateEl && !plateEl.value.trim()) plateEl.value = '12가 3456';
      }
      newCaseState.policyVerified = true;
      const errBox = createDlg?.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';
      return true;
    };

    const verifyCreateCasePolicy = ({ silent = false, immediate = false } = {}) => {
      if (immediate || silent) {
        if (policyVerifyTimer) {
          window.clearTimeout(policyVerifyTimer);
          policyVerifyTimer = 0;
        }
        const ok = resolvePolicyLookup();
        if (ok) setPolicyButtonState('verified', { immediate });
        else if (!silent) setPolicyButtonState('error', { immediate });
        return ok;
      }
      if (policyVerifyState === 'pending') return false;
      if (policyVerifyTimer) {
        window.clearTimeout(policyVerifyTimer);
        policyVerifyTimer = 0;
      }
      setPolicyButtonState('pending');
      policyVerifyTimer = window.setTimeout(() => {
        policyVerifyTimer = 0;
        if (!isDialogOpen(createDlg)) return;
        const ok = resolvePolicyLookup();
        setPolicyButtonState(ok ? 'verified' : 'error');
      }, 220);
      return false;
    };

    const ccPicker = createDlg?.querySelector('#ux-cc-datetime-picker');
    const ccTimeHiddenEl = createDlg?.querySelector('#ux-cc-time');

    const syncCreateDateTimeUI = () => {
      const hasDateTime = Boolean(newCaseState.accidentDate && newCaseState.accidentHour && newCaseState.accidentMinute);
      const timeStr = hasDateTime ? `${newCaseState.accidentHour}:${newCaseState.accidentMinute}` : '';
      const val = hasDateTime ? `${newCaseState.accidentDate} ${timeStr}` : '';
      if (ccTimeHiddenEl) ccTimeHiddenEl.value = val;
      if (ccPicker) ccPicker.value = val;
    };

    const closeCcDateTimePicker = () => {
      ccPicker?.hide?.(false);
    };

    ccPicker?.addEventListener('ds-change', (e) => {
      const nextVal = String(e.detail?.value || '').trim();
      const match = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}):(\d{2})$/.exec(nextVal);
      if (match) {
        newCaseState.accidentDate = match[1];
        newCaseState.accidentHour = match[2];
        newCaseState.accidentMinute = match[3];
        newCaseState.draftAccidentDate = match[1];
        newCaseState.draftAccidentHour = match[2];
        newCaseState.draftAccidentMinute = match[3];
        if (ccTimeHiddenEl) ccTimeHiddenEl.value = nextVal;
      }
    });

    const syncAddVideoBtn = () => {
      if (!addVideoBtn) return;
      addVideoBtn.hidden = newCaseState.videoRows.length === 0;
      addVideoBtn.disabled = newCaseState.videoRows.length >= 4;
    };

    const getUsedSlotsExcluding = (rowId) => new Set(
      newCaseState.videoRows
        .filter((r) => r.rowId !== rowId && Number(r.slot) > 0)
        .map((r) => Number(r.slot))
    );

    const addFileInput = document.createElement('input');
    addFileInput.type = 'file';
    addFileInput.multiple = true;
    addFileInput.hidden = true;
    createDlg?.appendChild(addFileInput);

    const replaceFileInput = document.createElement('input');
    replaceFileInput.type = 'file';
    replaceFileInput.hidden = true;
    createDlg?.appendChild(replaceFileInput);

    let replacingRowId = null;

    const getFirstUnusedSlot = () => {
      const used = new Set(newCaseState.videoRows.map((r) => Number(r.slot)).filter(Boolean));
      for (let s = 1; s <= 4; s += 1) {
        if (!used.has(s)) return s;
      }
      return 1;
    };

    const validateFileMeta = () => ({ valid: true, error: '' });

    const appendUploadedFiles = (filesList) => {
      const incoming = Array.from(filesList || []).slice(0, Math.max(0, 4 - newCaseState.videoRows.length));
      if (!incoming.length) return;
      incoming.forEach((f) => {
        const sizeMb = Math.max(1, Math.round((Number(f.size) || 1024 * 1024 * 24) / (1024 * 1024)));
        const fileObj = {
          localFile: f,
          name: f.name || 'accident_clip.mp4',
          durationSec: 24,
          sizeMb,
        };
        const check = validateFileMeta(fileObj);
        newCaseState.videoRows.push({
          rowId: `v-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          slot: getFirstUnusedSlot(),
          isDefault: false,
          file: fileObj,
          valid: check.valid,
          error: check.error,
        });
      });
      const errBox = createDlg?.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';
      renderCreateSlots();
      triggerCreateSummaryAnalysis(null);
    };

    const renderSlotHtml = (row) => {
      const badgeTone = !row.file ? 'default' : (row.valid ? 'green' : 'red');
      const badgeText = !row.file ? 'Empty' : (row.valid ? 'Ready' : 'Invalid');
      const usedByOthers = getUsedSlotsExcluding(row.rowId);
      return `
        <div class="ux-video-slot ux-video-slot--row" data-ux-video-row="${esc(row.rowId)}" data-has-file="${Boolean(row.file)}" data-invalid="${!row.valid}">
          <div class="ux-video-slot__head">
            <ds-select class="ux-video-slot__source-select" size="sm" placeholder="Select camera source" data-ux-slot-source="${esc(row.rowId)}" value="${row.slot ? esc(String(row.slot)) : ''}" aria-label="Select camera source">
              ${SLOT_PRESETS.map((p) => `<option value="${p.slot}"${Number(row.slot) === p.slot ? ' selected' : ''}${usedByOthers.has(p.slot) ? ' disabled' : ''}>${esc(p.label)}</option>`).join('')}
            </ds-select>
            <ds-badge pill tone="${badgeTone}">${badgeText}</ds-badge>
          </div>
          <div data-ux-slot-meta>${renderVideoSlotMetaHtml({
            hasFile: Boolean(row.file),
            error: row.error,
            name: row.file?.name || '',
            durationSec: row.file?.durationSec || 0,
            sizeMb: row.file?.sizeMb || 0,
            showSize: false,
          })}</div>
          <div class="ux-video-slot__actions">
            <ds-button variant="secondary" size="sm" data-ux-row-upload="${esc(row.rowId)}">Replace</ds-button>
            <ds-button variant="danger" size="sm" data-ux-row-remove="${esc(row.rowId)}">Remove</ds-button>
          </div>
        </div>
      `;
    };

    const syncSlotRow = (rowId) => {
      const row = newCaseState.videoRows.find((x) => x.rowId === rowId);
      const slotEl = createDlg?.querySelector(`[data-ux-video-row="${CSS.escape(String(rowId))}"]`);
      if (!row || !slotEl) return;
      slotEl.dataset.hasFile = String(Boolean(row.file));
      slotEl.dataset.invalid = String(!row.valid);
      const badgeEl = slotEl.querySelector('ds-badge');
      if (badgeEl) {
        badgeEl.setAttribute('tone', !row.file ? 'default' : (row.valid ? 'green' : 'red'));
        badgeEl.textContent = !row.file ? 'Empty' : (row.valid ? 'Ready' : 'Invalid');
      }
      const metaEl = slotEl.querySelector('[data-ux-slot-meta]');
      if (metaEl) {
        metaEl.innerHTML = renderVideoSlotMetaHtml({
          hasFile: Boolean(row.file),
          error: row.error,
          name: row.file?.name || '',
          durationSec: row.file?.durationSec || 0,
          sizeMb: row.file?.sizeMb || 0,
          showSize: false,
        });
      }
      const sel = slotEl.querySelector('[data-ux-slot-source]');
      if (sel) {
        const selectedValue = row.slot ? String(row.slot) : '';
        sel.options = SLOT_PRESETS.map((p) => ({
          value: String(p.slot),
          label: p.label,
          disabled: getUsedSlotsExcluding(rowId).has(p.slot),
        }));
        sel.value = selectedValue;
      }
    };

    const bindSlotRow = (slotEl) => {
      if (!slotEl || slotEl.dataset.bound === 'true') return;
      slotEl.dataset.bound = 'true';
      const rowId = slotEl.dataset.uxVideoRow;
      const sel = slotEl.querySelector('[data-ux-slot-source]');
      sel?.addEventListener('ds-change', (e) => {
        const target = newCaseState.videoRows.find((x) => x.rowId === rowId);
        if (!target) return;
        const nextSlot = Number(e.detail?.value || sel.value || 0);
        target.slot = nextSlot > 0 ? nextSlot : '';
        const check = validateFileMeta(target.file);
        target.valid = check.valid;
        target.error = check.error;
        const errBox = createDlg?.querySelector('[data-ux-create-error]');
        if (errBox) errBox.textContent = '';
        newCaseState.videoRows.forEach((row) => syncSlotRow(row.rowId));
        if (target.file && target.valid && target.slot) triggerCreateSummaryAnalysis(target.slot);
      });
      slotEl.querySelector('[data-ux-row-upload]')?.addEventListener('click', () => {
        replacingRowId = rowId;
        replaceFileInput.value = '';
        replaceFileInput.click();
      });
      slotEl.querySelector('[data-ux-row-remove]')?.addEventListener('click', () => {
        newCaseState.videoRows = newCaseState.videoRows.filter((x) => x.rowId !== rowId);
        slotEl.remove();
        syncAddVideoBtn();
        if (newCaseState.videoRows.length === 0) renderCreateSlots();
        else newCaseState.videoRows.forEach((row) => syncSlotRow(row.rowId));
        triggerCreateSummaryAnalysis(null);
      });
      slotEl.addEventListener('dragenter', (e) => {
        e.preventDefault();
        slotEl.dataset.dragover = 'true';
      });
      slotEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        slotEl.dataset.dragover = 'true';
      });
      slotEl.addEventListener('dragleave', (e) => {
        if (!slotEl.contains(e.relatedTarget)) delete slotEl.dataset.dragover;
      });
      slotEl.addEventListener('drop', (e) => {
        e.preventDefault();
        delete slotEl.dataset.dragover;
        const dropped = e.dataTransfer?.files?.[0];
        if (dropped) applyRowFile(rowId, {
          localFile: dropped,
          name: dropped.name,
          durationSec: 24,
          sizeMb: Math.max(1, Math.round(dropped.size / (1024 * 1024))),
        });
      });
    };

    const renderCreateSlots = () => {
      const container = createDlg?.querySelector('[data-ux-create-slots]');
      if (!container) return;
      syncAddVideoBtn();
      if (newCaseState.videoRows.length === 0) {
        container.innerHTML = renderUploadZoneHtml({
          action: 'camera-clips',
          ariaLabel: 'Upload camera clips',
          icon: ICON_FILE_VIDEO,
          title: 'Upload camera clips',
          subtitle: '.mp4, .mov, .avi, .mkv · max 200MB · up to 4 sources',
        }).replace('data-ux-upload-action="camera-clips"', 'data-ux-cc-empty-upload');
        const emptyBtn = container.querySelector('[data-ux-cc-empty-upload]');
        emptyBtn?.addEventListener('click', () => {
          if (newCaseState.videoRows.length >= 4) return;
          addFileInput.value = '';
          addFileInput.click();
        });
        emptyBtn?.addEventListener('dragenter', (e) => {
          e.preventDefault();
          emptyBtn.dataset.dragover = 'true';
        });
        emptyBtn?.addEventListener('dragover', (e) => {
          e.preventDefault();
          emptyBtn.dataset.dragover = 'true';
        });
        emptyBtn?.addEventListener('dragleave', (e) => {
          if (!emptyBtn.contains(e.relatedTarget)) delete emptyBtn.dataset.dragover;
        });
        emptyBtn?.addEventListener('drop', (e) => {
          e.preventDefault();
          delete emptyBtn.dataset.dragover;
          if (e.dataTransfer?.files?.length) appendUploadedFiles(e.dataTransfer.files);
        });
        return;
      }

      const applyRowFile = (rowId, fileObj) => {
        const target = newCaseState.videoRows.find((x) => x.rowId === rowId);
        if (!target) return;
        target.file = fileObj;
        const check = validateFileMeta(fileObj);
        target.valid = check.valid;
        target.error = check.error;
        const errBox = createDlg?.querySelector('[data-ux-create-error]');
        if (errBox) errBox.textContent = '';
        syncSlotRow(rowId);
        triggerCreateSummaryAnalysis(target.slot || null);
      };

      container.querySelector('[data-ux-cc-empty-upload]')?.remove();
      const currentIds = new Set(newCaseState.videoRows.map((row) => row.rowId));
      container.querySelectorAll('[data-ux-video-row]').forEach((slotEl) => {
        if (!currentIds.has(slotEl.dataset.uxVideoRow)) slotEl.remove();
      });
      newCaseState.videoRows.forEach((row) => {
        let slotEl = container.querySelector(`[data-ux-video-row="${CSS.escape(String(row.rowId))}"]`);
        if (!slotEl) {
          container.insertAdjacentHTML('beforeend', renderSlotHtml(row));
          slotEl = container.querySelector(`[data-ux-video-row="${CSS.escape(String(row.rowId))}"]`);
          bindSlotRow(slotEl);
        }
        syncSlotRow(row.rowId);
      });
    };

    addFileInput.addEventListener('change', () => {
      if (addFileInput.files?.length) {
        appendUploadedFiles(addFileInput.files);
      }
      addFileInput.value = '';
    });

    replaceFileInput.addEventListener('change', () => {
      const picked = replaceFileInput.files?.[0];
      const rowId = replacingRowId;
      replacingRowId = null;
      if (picked && rowId) {
        const target = newCaseState.videoRows.find((x) => x.rowId === rowId);
        if (target) {
          const fileObj = {
            localFile: picked,
            name: picked.name,
            durationSec: 24,
            sizeMb: Math.max(1, Math.round(picked.size / (1024 * 1024))),
          };
          const check = validateFileMeta(fileObj);
          target.file = fileObj;
          target.valid = check.valid;
          target.error = check.error;
          const errBox = createDlg?.querySelector('[data-ux-create-error]');
          if (errBox) errBox.textContent = '';
          renderCreateSlots();
          if (target.slot && check.valid) triggerCreateSummaryAnalysis(target.slot);
        }
      }
      replaceFileInput.value = '';
    });

    const reportFileInput = document.createElement('input');
    reportFileInput.type = 'file';
    reportFileInput.hidden = true;
    createDlg?.appendChild(reportFileInput);

    let lastFailedReportFile = null;

    const processUploadedReportFile = (fileObj, { isRetry = false } = {}) => {
      if (!fileObj) return;
      if (newCaseState.reportTimer) {
        window.clearTimeout(newCaseState.reportTimer);
        newCaseState.reportTimer = null;
      }
      const errBox = createDlg?.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';

      const sizeKb = Math.max(1, Math.round((Number(fileObj.size) || 1024 * 640) / 1024));
      const check = validateFieldReportFile(fileObj);
      const prevReady = isFieldReportReady(newCaseState.fieldReport) ? newCaseState.fieldReport : newCaseState.previousValidReport;

      newCaseState.fieldReport = {
        fileName: fileObj.name || 'Field_Report.pdf',
        fileType: check.fileType || 'pdf',
        sizeKb,
        status: 'reading',
        uploadedAt: nowStamp(),
        errorMessage: '',
        excerpts: [],
      };
      renderCreateReport();

      newCaseState.reportTimer = window.setTimeout(() => {
        newCaseState.reportTimer = null;
        if (!isRetry && !check.valid) {
          lastFailedReportFile = fileObj;
          if (prevReady) {
            newCaseState.previousValidReport = prevReady;
            newCaseState.fieldReport = {
              ...prevReady,
              replaceError: check.error || 'Could not read new report.',
              failedFileName: fileObj.name || 'file',
            };
          } else {
            newCaseState.fieldReport = {
              fileName: fileObj.name || 'Field_Report.pdf',
              fileType: check.fileType || 'pdf',
              sizeKb,
              status: 'error',
              uploadedAt: nowStamp(),
              errorMessage: check.error || 'Could not read document.',
              excerpts: [],
            };
          }
          renderCreateReport();
          return;
        }
        lastFailedReportFile = null;
        newCaseState.previousValidReport = null;
        const cleanName = String(fileObj.name || 'Field_Report.pdf');
        const loc = createDlg?.querySelector('#ux-cc-location')?.value?.trim() || 'reported junction';
        const cid = createDlg?.querySelector('#ux-cc-id')?.value?.trim() || 'new case';
        newCaseState.fieldReport = {
          fileName: cleanName,
          fileType: /\.docx?$/i.test(cleanName) ? 'docx' : 'pdf',
          sizeKb,
          status: 'ready',
          uploadedAt: nowStamp(),
          errorMessage: '',
          excerpts: buildDefaultExcerptsFromReport(cleanName, { id: cid, location: loc }),
        };
        renderCreateReport();
        triggerCreateSummaryAnalysis(null, { fromReport: true });
      }, 320);
    };

    const pickFieldReportFile = () => {
      reportFileInput.value = '';
      reportFileInput.click();
    };

    const requestReplaceReport = () => {
      if (newCaseState.mode === 'edit' && isFieldReportReady(newCaseState.fieldReport)) {
        replaceReportConfirm.open({
          title: 'Replace field report?',
          description: `Replacing "${newCaseState.fieldReport.fileName}" keeps the current report active if the new file fails to read.`,
          label: 'Replace field report',
          onConfirm: () => pickFieldReportFile(),
        });
        return;
      }
      pickFieldReportFile();
    };

    const renderCreateReport = () => {
      updateSourceNotice();
      if (!reportContainerEl) return;
      const report = newCaseState.fieldReport;
      const hasValidVideo = newCaseState.videoRows.some((r) => r.file && r.valid && Number(r.slot) > 0);

      if (!report) {
        reportContainerEl.innerHTML = renderUploadZoneHtml({
          action: 'field-report',
          ariaLabel: 'Upload field report',
          icon: ICON_FIELD_REPORT,
          title: 'Upload field report',
          subtitle: '.pdf, .docx · max 25MB',
        }).replace('data-ux-upload-action="field-report"', 'data-ux-cc-report-upload');
        const dz = reportContainerEl.querySelector('[data-ux-cc-report-upload]');
        dz?.addEventListener('click', pickFieldReportFile);
        dz?.addEventListener('dragenter', (e) => { e.preventDefault(); dz.dataset.dragover = 'true'; });
        dz?.addEventListener('dragover', (e) => { e.preventDefault(); dz.dataset.dragover = 'true'; });
        dz?.addEventListener('dragleave', (e) => { if (!dz.contains(e.relatedTarget)) delete dz.dataset.dragover; });
        dz?.addEventListener('drop', (e) => {
          e.preventDefault();
          delete dz.dataset.dragover;
          const file = e.dataTransfer?.files?.[0];
          if (file) processUploadedReportFile(file);
        });
        return;
      }

      const isReading = report.status === 'reading';
      const isError = report.status === 'error';
      const badgeTone = isError ? 'red' : (isReading ? 'blue' : 'green');
      const badgeText = isError ? 'Read failed' : (isReading ? 'Reading' : 'Ready');
      const hasReplaceErr = Boolean(report.replaceError);
      const docTypeLabel = report.fileType === 'docx' ? 'Word document' : 'PDF document';

      reportContainerEl.innerHTML = `
        <div class="ux-report-card ux-report-card--slot" data-status="${esc(report.status)}">
          <div class="ux-report-card__head">
            <span class="ux-video-slot__name">${docTypeLabel}</span>
            <ds-badge pill tone="${badgeTone}">${badgeText}</ds-badge>
          </div>
          <div class="ux-video-slot__file">
            <span class="ux-video-slot__file-icon" aria-hidden="true">${ICON_FIELD_REPORT}</span>
            <span class="ux-video-slot__file-name" title="${esc(report.fileName)}">${esc(report.fileName)}</span>
            <span class="ux-video-slot__file-size">${esc(formatFieldReportMeta(report))}</span>
          </div>
          ${isError ? `<p class="ux-report-card__err">${esc(report.errorMessage || 'Could not read document.')}${hasValidVideo ? ' Valid video attached — you can continue with video.' : ''}</p>` : ''}
          ${hasReplaceErr ? `<p class="ux-report-card__err">Could not read "${esc(report.failedFileName)}": ${esc(report.replaceError)} Keeping current report.</p>` : ''}
          <div class="ux-video-slot__actions">
            ${!isReading && !isError ? `<ds-button variant="secondary" size="sm" data-ux-cc-report-open>Open file</ds-button>` : ''}
            ${isError || hasReplaceErr ? `<ds-button variant="secondary" size="sm" data-ux-cc-report-retry>Retry</ds-button>` : ''}
            <ds-button variant="secondary" size="sm" data-ux-cc-report-replace ${isReading ? 'disabled' : ''}>${isError ? 'Choose another file' : 'Replace'}</ds-button>
            <ds-button variant="danger" size="sm" data-ux-cc-report-remove ${isReading ? 'disabled' : ''}>Remove</ds-button>
          </div>
        </div>
      `;

      const cardEl = reportContainerEl.querySelector('.ux-report-card--slot');
      cardEl?.addEventListener('dragenter', (e) => { e.preventDefault(); cardEl.dataset.dragover = 'true'; });
      cardEl?.addEventListener('dragover', (e) => { e.preventDefault(); cardEl.dataset.dragover = 'true'; });
      cardEl?.addEventListener('dragleave', (e) => { if (!cardEl.contains(e.relatedTarget)) delete cardEl.dataset.dragover; });
      cardEl?.addEventListener('drop', (e) => {
        e.preventDefault();
        delete cardEl.dataset.dragover;
        const file = e.dataTransfer?.files?.[0];
        if (file) processUploadedReportFile(file);
      });

      reportContainerEl.querySelector('[data-ux-cc-report-open]')?.addEventListener('click', () => {
        ctx.fn.openFieldReportPreview?.(report);
      });
      reportContainerEl.querySelector('[data-ux-cc-report-replace]')?.addEventListener('click', requestReplaceReport);
      reportContainerEl.querySelector('[data-ux-cc-report-retry]')?.addEventListener('click', () => {
        if (lastFailedReportFile) processUploadedReportFile(lastFailedReportFile, { isRetry: true });
        else if (report) {
          newCaseState.fieldReport = {
            ...report,
            status: 'ready',
            errorMessage: '',
            replaceError: '',
            excerpts: report.excerpts?.length ? report.excerpts : buildDefaultExcerptsFromReport(report.fileName),
          };
          renderCreateReport();
          triggerCreateSummaryAnalysis(null, { fromReport: true });
        }
      });
      reportContainerEl.querySelector('[data-ux-cc-report-remove]')?.addEventListener('click', () => {
        newCaseState.fieldReport = null;
        newCaseState.previousValidReport = null;
        lastFailedReportFile = null;
        const errBox = createDlg?.querySelector('[data-ux-create-error]');
        if (errBox) errBox.textContent = '';
        renderCreateReport();
        triggerCreateSummaryAnalysis(null);
      });
    };

    reportFileInput.addEventListener('change', () => {
      const file = reportFileInput.files?.[0];
      if (file) processUploadedReportFile(file);
      reportFileInput.value = '';
    });

    addVideoBtn?.addEventListener('click', () => {
      if (newCaseState.videoRows.length >= 4) return;
      addFileInput.value = '';
      addFileInput.click();
    });

    const isStatementReady = (s) => Boolean(
      String(s?.party || '').trim()
      && String(s?.title || '').trim()
      && String(s?.statement || '').trim()
    );

    const syncStatementCardStatus = (statementId) => {
      const s = newCaseState.statements.find((item) => item.id === statementId);
      const badgeEl = stmtContainerEl?.querySelector(`[data-ux-stmt-status="${CSS.escape(String(statementId))}"]`);
      if (!s || !badgeEl) return;
      const ready = isStatementReady(s);
      badgeEl.setAttribute('tone', ready ? 'green' : 'default');
      badgeEl.textContent = ready ? 'Ready' : 'Not ready';
    };

    const renderStatementCardHtml = (s) => {
      const statementId = String(s.id);
      const ready = isStatementReady(s);
      return `
        <div class="ux-stmt-card" data-ux-stmt-id="${esc(statementId)}">
          <div class="ux-stmt-card__top">
            <div class="ux-stmt-card__party-field">
              <ds-select data-ux-stmt-party="${esc(statementId)}" value="${esc(s.party || 'insured')}" aria-label="Party"></ds-select>
            </div>
            <div class="ux-stmt-card__top-actions">
              <ds-badge pill tone="${ready ? 'green' : 'default'}" class="ux-stmt-card__status" data-ux-stmt-status="${esc(statementId)}">${ready ? 'Ready' : 'Not ready'}</ds-badge>
              <ds-button variant="ghost" icon-only class="ux-stmt-card__remove" data-ux-stmt-remove="${esc(statementId)}" aria-label="Remove statement" title="Remove">${ICON_TRASH_SM}</ds-button>
            </div>
          </div>
          <div class="ux-field">
            <label class="ux-label" for="ux-cc-stmt-title-${esc(statementId)}">Title</label>
            <ds-input id="ux-cc-stmt-title-${esc(statementId)}" type="text" data-ux-stmt-title="${esc(statementId)}" placeholder="Short summary (e.g. Signal phase at entry)" aria-label="Statement title"></ds-input>
          </div>
          <div class="ux-field">
            <label class="ux-label" for="ux-cc-stmt-body-${esc(statementId)}">Statement</label>
            <ds-textarea id="ux-cc-stmt-body-${esc(statementId)}" rows="2" autogrow data-ux-stmt-body="${esc(statementId)}" placeholder="Enter party statement details..." aria-label="Party statement details"></ds-textarea>
          </div>
        </div>
      `;
    };

    const bindStatementCard = (cardEl) => {
      if (!cardEl || cardEl.dataset.bound === 'true') return;
      cardEl.dataset.bound = 'true';
      const statementId = cardEl.dataset.uxStmtId;
      const statement = newCaseState.statements.find((item) => item.id === statementId);
      if (!statement) return;
      const partySel = cardEl.querySelector('[data-ux-stmt-party]');
      const titleEl = cardEl.querySelector('[data-ux-stmt-title]');
      const bodyEl = cardEl.querySelector('[data-ux-stmt-body]');

      partySel?.setAttribute('value', statement.party || 'insured');
      if (partySel) {
        partySel.options = PARTY_STATEMENT_ROLES.map((r) => ({ value: r.value, label: r.label }));
        partySel.value = statement.party || 'insured';
        partySel.addEventListener('ds-change', (e) => {
          statement.party = e.detail?.value || partySel.value || 'insured';
          syncStatementCardStatus(statementId);
        });
      }
      if (titleEl) {
        titleEl.value = statement.title || '';
        titleEl.addEventListener('input', () => {
          statement.title = titleEl.value;
          syncStatementCardStatus(statementId);
          const errBox = createDlg?.querySelector('[data-ux-create-error]');
          if (errBox) errBox.textContent = '';
        });
      }
      if (bodyEl) {
        bodyEl.value = statement.statement || '';
        bodyEl.addEventListener('input', () => {
          statement.statement = bodyEl.value;
          syncStatementCardStatus(statementId);
          const errBox = createDlg?.querySelector('[data-ux-create-error]');
          if (errBox) errBox.textContent = '';
        });
        bodyEl.addEventListener('blur', () => {
          const errBox = createDlg?.querySelector('[data-ux-create-error]');
          if (errBox && isStatementReady(statement)) errBox.textContent = '';
        });
      }
      cardEl.querySelector('[data-ux-stmt-remove]')?.addEventListener('click', () => {
        newCaseState.statements = newCaseState.statements.filter((item) => item.id !== statementId);
        cardEl.remove();
      });
    };

    const renderCreateStatements = ({ focusIdx = -1 } = {}) => {
      if (!stmtContainerEl) return;
      if (addStmtBtn) addStmtBtn.hidden = false;
      if (newCaseState.statements.length === 0) {
        stmtContainerEl.replaceChildren();
        return;
      }

      const currentIds = new Set(newCaseState.statements.map((statement) => statement.id));
      stmtContainerEl.querySelectorAll('[data-ux-stmt-id]').forEach((cardEl) => {
        if (!currentIds.has(cardEl.dataset.uxStmtId)) cardEl.remove();
      });
      newCaseState.statements.forEach((statement) => {
        let cardEl = stmtContainerEl.querySelector(`[data-ux-stmt-id="${CSS.escape(String(statement.id))}"]`);
        if (!cardEl) {
          stmtContainerEl.insertAdjacentHTML('beforeend', renderStatementCardHtml(statement));
          cardEl = stmtContainerEl.querySelector(`[data-ux-stmt-id="${CSS.escape(String(statement.id))}"]`);
          bindStatementCard(cardEl);
        }
        syncStatementCardStatus(statement.id);
      });

      if (focusIdx >= 0) {
        const focusId = newCaseState.statements[focusIdx]?.id;
        requestAnimationFrame(() => {
          stmtContainerEl.querySelector(`[data-ux-stmt-title="${CSS.escape(String(focusId || ''))}"]`)?.focus?.();
        });
      }
    };

    const addPartyStatement = () => {
      newCaseState.statements.push({
        id: `stmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        party: 'insured',
        title: '',
        statement: '',
        status: 'unknown',
        evidenceNote: '',
        signature: '',
      });
      renderCreateStatements({ focusIdx: newCaseState.statements.length - 1 });
    };

    addStmtBtn?.addEventListener('click', addPartyStatement);

    createDlg?.addEventListener('ux-dialog-closed', () => {
      closeCcDateTimePicker();
      resetNewCaseSlots();
      resetPolicyVerify({ immediate: true });
      newCaseState.editingCaseId = null;
      setCreateModalMode('create');
      const errBox = createDlg.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';
    });

    const loadSources = (c) => {
      const presentVids = (c.videos || []).filter((v) => v.present && v.name && v.name !== 'Empty slot');
      if (presentVids.length > 0) {
        newCaseState.videoRows = presentVids.map((v, idx) => ({
          rowId: `v-edit-${v.slot}-${idx}`,
          slot: Number(v.slot),
          isDefault: false,
          file: {
            localFile: v.localFile,
            name: v.name,
            durationSec: Number(v.durationSec) || 24,
            sizeMb: Number(v.sizeMb) || 35,
          },
          valid: true,
          error: '',
        }));
      } else {
        newCaseState.videoRows = makeDefaultVideoRows();
      }

      const clonedStmts = normalizePartyStatements(c.partyStatements).map((s) => ({ ...s }));
      newCaseState.statements = clonedStmts;
      newCaseState.initialStatementsSig = serializePartyStatements(clonedStmts);

      newCaseState.fieldReport = c.fieldReport ? JSON.parse(JSON.stringify(c.fieldReport)) : null;
    };

    const openCaseEdit = (c, submit = null) => {
      if (!createDlg) return;
      if (!c || c.accessRevoked) return;
      closeCcDateTimePicker();
      resetNewCaseSlots();
      newCaseState.editingCaseId = c.id;
      setCreateModalMode('edit');
      videoSubmit = submit;

      const idEl = createDlg.querySelector('#ux-cc-id');
      const policyEl = createDlg.querySelector('#ux-cc-policy');
      const customerEl = createDlg.querySelector('#ux-cc-customer');
      const plateEl = createDlg.querySelector('#ux-cc-plate');
      const locationEl = createDlg.querySelector('#ux-cc-location');

      if (idEl) idEl.value = c.id;
      if (policyEl) policyEl.value = c.policyNo || '';
      if (customerEl) customerEl.value = c.customerName || '';
      if (plateEl) plateEl.value = c.plate || '';
      if (locationEl) locationEl.value = c.location || '';

      newCaseState.policyVerified = Boolean(c.policyNo && c.customerName && c.plate);
      setPolicyButtonState(newCaseState.policyVerified ? 'verified' : 'idle', { immediate: true });

      const timeMatch = String(c.accidentTime || '').match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}):(\d{2})/);
      newCaseState.accidentDate = timeMatch?.[1] || '2026-11-18';
      newCaseState.accidentHour = timeMatch?.[2] || '09';
      newCaseState.accidentMinute = timeMatch?.[3] || '30';
      newCaseState.draftAccidentDate = newCaseState.accidentDate;
      newCaseState.draftAccidentHour = newCaseState.accidentHour;
      newCaseState.draftAccidentMinute = newCaseState.accidentMinute;
      syncCreateDateTimeUI();

      loadSources(c);
      newCaseState.initialFieldReportSig = reportSignature();
      newCaseState.initialVideos = videoSignature();
      newCaseState.initialSummary = (c.summary || '').trim();
      newCaseState.branchLabel = submit ? '' : ctx.fn.sourceBranchLabel(c);
      sourceNotice.textContent = `Saving will start Step 1 in a new draft. ${newCaseState.branchLabel} will keep its original inputs and results.`;

      if (summaryInputEl) {
        summaryInputEl.value = c.summary || '';
        delete summaryInputEl.dataset.justGenerated;
      }
      newCaseState.lastGoodSummary = c.summary || '';
      renderSummaryState(c.summary ? 'done' : 'idle');

      const errBox = createDlg.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';
      renderCreateSlots();
      renderCreateReport();
      renderCreateStatements();
      if (submit) {
        createDlg.querySelector('[data-edit-message]').hidden = true;
        createSubmitBtn.textContent = 'Re-analyse';
      } else previewCaseEdit(createDlg, c, ctx);
      openDialogSmooth(createDlg);
    };

    ctx.state.openCaseEditModal = caseId => openCaseEdit(getCase(caseId));

    const openNewCase = (submit = null) => {
      if (!createDlg) return;
      closeCcDateTimePicker();
      resetNewCaseSlots();
      newCaseState.editingCaseId = null;
      setCreateModalMode('create');
      const idEl = createDlg.querySelector('#ux-cc-id');
      const policyEl = createDlg.querySelector('#ux-cc-policy');
      const customerEl = createDlg.querySelector('#ux-cc-customer');
      const plateEl = createDlg.querySelector('#ux-cc-plate');
      const locationEl = createDlg.querySelector('#ux-cc-location');
      if (idEl) idEl.value = '';
      if (policyEl) policyEl.value = '';
      if (customerEl) customerEl.value = '';
      if (plateEl) plateEl.value = '';
      if (locationEl) locationEl.value = '';
      newCaseState.policyVerified = false;
      resetPolicyVerify({ immediate: true });
      newCaseState.accidentDate = '';
      newCaseState.accidentHour = '';
      newCaseState.accidentMinute = '';
      newCaseState.draftAccidentDate = '';
      newCaseState.draftAccidentHour = '';
      newCaseState.draftAccidentMinute = '';
      syncCreateDateTimeUI();
      videoSubmit = submit;
      if (submit) {
        createDlg.querySelector('[data-edit-message]').hidden = true;
        autoModeBtn?.closest('ds-tooltip')?.setAttribute('text', 'Opens Negotiation after analysis when no input is needed.');
      }
      const errBox = createDlg.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';
      renderCreateSlots();
      renderCreateReport();
      renderCreateStatements();
      openDialogSmooth(createDlg);
    };

    ctx.fn.openVideoUnderstandingCreateModal = (source, submit) => source ? openCaseEdit(source, submit) : openNewCase(submit);
    document.querySelector('[data-action="create-case"]')?.addEventListener('click', () => openNewCase());

    createDlg?.querySelector('#ux-cc-policy')?.addEventListener('input', () => {
      newCaseState.policyVerified = false;
      resetPolicyVerify({ immediate: false });
    });

    createDlg?.querySelector('#ux-cc-policy')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        verifyCreateCasePolicy();
      }
    });

    createDlg?.querySelector('[data-ux-lookup-policy]')?.addEventListener('click', () => {
      verifyCreateCasePolicy();
    });

    createDlg?.querySelector('[data-ux-create-form]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (e.currentTarget.inert) return;
      const errBox = createDlg.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';

      newCaseState.videoRows.forEach((r) => {
        if (r.file && !Number(r.slot)) {
          r.slot = getFirstUnusedSlot();
        }
        r.valid = true;
        r.error = '';
      });
      const validFiles = newCaseState.videoRows.filter((r) => r.file);

      if (newCaseState.fieldReport?.status === 'reading') {
        if (newCaseState.reportTimer) {
          window.clearTimeout(newCaseState.reportTimer);
          newCaseState.reportTimer = null;
        }
        const cleanName = String(newCaseState.fieldReport.fileName || 'Field_Report.pdf');
        const locFallback = createDlg?.querySelector('#ux-cc-location')?.value?.trim() || 'reported junction';
        const cidFallback = createDlg?.querySelector('#ux-cc-id')?.value?.trim() || 'new case';
        newCaseState.fieldReport = {
          ...newCaseState.fieldReport,
          status: 'ready',
          errorMessage: '',
          excerpts: newCaseState.fieldReport.excerpts?.length
            ? newCaseState.fieldReport.excerpts
            : buildDefaultExcerptsFromReport(cleanName, { id: cidFallback, location: locFallback }),
        };
      }

      if (videoSubmit) {
        const submit = videoSubmit;
        const sources = {
          autoMode: newCaseState.autoMode,
          policyNo: createDlg.querySelector('#ux-cc-policy').value.trim(),
          customerName: createDlg.querySelector('#ux-cc-customer').value.trim(),
          plate: createDlg.querySelector('#ux-cc-plate').value.trim(),
          location: createDlg.querySelector('#ux-cc-location').value.trim(),
          accidentTime: ccTimeHiddenEl?.value || '',
          videos: normalizeCaseVideosFromRows(validFiles),
          fieldReport: newCaseState.fieldReport,
          partyStatements: normalizePartyStatements(newCaseState.statements.filter(s => s.statement?.trim())),
          summary: summaryInputEl.value.trim(),
        };
        closeDialogSmooth(createDlg);
        submit(sources);
        return;
      }

      const nextNum = 149 + store.cases.length - 8;
      const id = createDlg.querySelector('#ux-cc-id').value.trim() || `CASE-2026-0${nextNum}`;
      const rawPolicy = createDlg.querySelector('#ux-cc-policy').value.trim();
      const policyMatch = POLICY_DIRECTORY[rawPolicy] || POLICY_DIRECTORY[rawPolicy.toUpperCase()];
      const policyNo = policyMatch
        ? (POLICY_DIRECTORY[rawPolicy] ? rawPolicy : rawPolicy.toUpperCase())
        : (rawPolicy || 'POL-2026-88412');
      const customerName = createDlg.querySelector('#ux-cc-customer').value.trim()
        || policyMatch?.customerName
        || 'Kim Min-jun';
      const plate = createDlg.querySelector('#ux-cc-plate').value.trim()
        || policyMatch?.plate
        || '12가 3456';
      const accidentTime = createDlg.querySelector('#ux-cc-time').value.trim() || `${newCaseState.accidentDate} ${newCaseState.accidentHour}:${newCaseState.accidentMinute}`;
      const location = createDlg.querySelector('#ux-cc-location').value.trim() || 'Seoul Arterial Junction';

      const prevById = new Map(
        (newCaseState.editingCaseId ? (getCase(newCaseState.editingCaseId)?.partyStatements || []) : [])
          .map((item) => [item.id, item])
      );
      const nonEmptyStatements = newCaseState.statements
        .filter((s) => String(s?.title || '').trim() || String(s?.statement || '').trim())
        .map((s) => {
          const title = String(s?.title || '').trim() || 'Party statement';
          const statement = String(s?.statement || '').trim() || title;
          return { ...s, title, statement };
        });
      const nextStatements = normalizePartyStatements(nonEmptyStatements).map((s) => {
        const sig = statementSignature(s);
        const prev = prevById.get(s.id);
        if (prev && (prev.signature || statementSignature(prev)) === sig) {
          return { ...s, status: prev.status || 'unknown', evidenceNote: prev.evidenceNote || '', signature: sig };
        }
        return {
          ...s,
          status: 'unknown',
          evidenceNote: newCaseState.mode === 'edit'
            ? 'Updated by adjuster — re-analyze from Step 1 to cross-check against video evidence.'
            : 'Submitted as analysis input — status will be verified after Step 1.',
          signature: sig,
        };
      });

      const nextReport = newCaseState.fieldReport
        ? {
            fileName: newCaseState.fieldReport.fileName,
            fileType: newCaseState.fieldReport.fileType,
            sizeKb: newCaseState.fieldReport.sizeKb,
            status: newCaseState.fieldReport.status,
            uploadedAt: newCaseState.fieldReport.uploadedAt,
            errorMessage: newCaseState.fieldReport.errorMessage || '',
            excerpts: Array.isArray(newCaseState.fieldReport.excerpts) ? JSON.parse(JSON.stringify(newCaseState.fieldReport.excerpts)) : [],
          }
        : null;

      const rawSummary = createDlg.querySelector('#ux-cc-summary').value.trim();
      const summary = rawSummary || buildAiSummaryFromSlots(validFiles, nextReport) || 'Intersection T-bone';

      if (newCaseState.mode === 'edit' && newCaseState.editingCaseId) {
        const targetCase = getCase(newCaseState.editingCaseId);
        const statementsChanged = serializePartyStatements(nextStatements) !== newCaseState.initialStatementsSig;
        const reportChanged = reportSignature() !== newCaseState.initialFieldReportSig;
        const needsBranch = targetCase && newCaseState.branchLabel && sourceChanged();
        const branch = needsBranch ? ctx.fn.branchForSourceEdit(targetCase) : null;
        if (needsBranch && !branch) return;
        const prevHasVideo = Boolean(targetCase?.videos?.some((v) => v.present));
        const nextVideos = normalizeCaseVideosFromRows(validFiles, targetCase?.videos);
        const nextHasVideo = nextVideos.some((v) => v.present);
        if (targetCase) {
          targetCase.policyNo = policyNo;
          targetCase.customerName = customerName;
          targetCase.plate = plate;
          targetCase.accidentTime = accidentTime;
          targetCase.location = location;
          targetCase.summary = rawSummary === newCaseState.initialSummary ? rawSummary : summary;
          targetCase.videos = nextVideos;
          targetCase.fieldReport = nextReport;
          targetCase.partyStatements = nextStatements;
          if (reportChanged || prevHasVideo !== nextHasVideo) {
            targetCase.factResolutionMap = {};
            targetCase.selectedFactMap = {};
            targetCase.step3AnalysedKey = null;
          }
          if (nextReport?.status === 'ready') {
            targetCase.autoHaltReason = null;
          }
          if (Array.isArray(targetCase.pdfSections) && targetCase.pdfSections[0]) {
            targetCase.pdfSections[0].body = `${targetCase.id} | Plate ${plate} | ${location}`;
          }
          const preservedContexts = (Array.isArray(targetCase.step1Contexts) ? targetCase.step1Contexts : [])
            .filter((item) => item.kind !== 'statement' && item.kind !== 'report');
          const sumCtx = preservedContexts.find((ctxItem) => ctxItem.id === 'case-summary');
          if (sumCtx) sumCtx.text = targetCase.summary;
          else if (targetCase.summary) preservedContexts.unshift({ id: 'case-summary', kind: 'text', label: 'Case summary', text: targetCase.summary });
          targetCase.step1Contexts = [...preservedContexts, ...toFieldReportContextItems(nextReport)];
          if (statementsChanged && (store.activeStep === 4 || targetCase.exportState?.reportStatus === 'draft')) {
            targetCase.step4StatementsUpdated = true;
          }
          const logMsg = reportChanged
            ? `Updated field report (${nextReport?.fileName || 'removed'})`
            : (statementsChanged ? 'Updated party statements (reference)' : 'Updated case details');
          logActivity(targetCase.id, 'OTHER', logMsg, 'Adjuster');
        }
        closeCcDateTimePicker();
        resetNewCaseSlots();
        newCaseState.editingCaseId = null;
        setCreateModalMode('create');
        closeDialogSmooth(createDlg);
        ctx.fn.renderCaseQueueRows();
        if (branch) {
          ctx.fn.startSourceAnalysis(targetCase, branch);
          return;
        }
        if (targetCase && store.activeNav === 'case-detail' && store.activeCaseId === targetCase.id) {
          ctx.fn.renderBanners(targetCase);
          ctx.fn.renderVideoTimeline(targetCase);
          ctx.fn.selectStep(store.activeStep || 1);
        }
        if (targetCase) {
          if (reportChanged && targetCase.analysisDone && ctx.fn.openStatementChangedModal) {
            ctx.fn.openStatementChangedModal(targetCase);
          } else if (statementsChanged && !reportChanged) {
            showUxToast('Party statements saved for reference · Used on next Step 1 analysis.', 3600, 'info');
          } else {
            showUxToast(`Updated ${esc(targetCase.id)}`);
          }
        }
        return;
      }

      const initialContexts = summary ? [{ id: 'case-summary', kind: 'text', label: 'Case summary', text: summary }] : [];
      initialContexts.push(...toFieldReportContextItems(nextReport));

      store.cases.unshift({
        id,
        plate,
        policyNo,
        customerName,
        accidentTime,
        location,
        summary,
        scenario: 'Intersection T-bone',
        baseRatio: '20 : 80',
        baseInsuredPct: 20,
        baseOpponentPct: 80,
        stage: 'analyzing',
        analysisDone: false,
        isClosed: false,
        archived: false,
        selectedChart: 'KNIA-205',
        interpretation: '',
        rerunGuidance: summary ? { 1: summary } : {},
        step1Contexts: initialContexts,
        fieldReport: nextReport,
        partyStatements: nextStatements,
        versions: [],
        factors: [
          { id: `f-${Date.now()}`, side: 'counterparty', group: 'Scenario', title: 'Insured entered under green phase', rationale: 'Initial AI flag.', delta: 10, status: 'negotiating', note: '' },
        ],
        videos: normalizeCaseVideosFromRows(validFiles),
        events: [
          { id: 'ev1', shortTag: 'Entry', kind: 'entry', hud: 'Approach · 42 km/h', name: 'Corridor entry', time: '00:09.8', conf: 95, source: 'CV Track', frame: 'Frame 588', cam: 1 },
          { id: 'ev2', shortTag: 'Signal', kind: 'signal', hud: 'Green · Verified', name: 'Signal check', time: '00:11.6', conf: 92, source: 'Telemetry', frame: 'Frame 696', cam: 4 },
          { id: 'ev3', shortTag: 'Impact', kind: 'impact', hud: 'Impact · 2.8G peak', name: 'Primary impact', time: '00:12.4', conf: 97, source: 'IMU + CV', frame: 'Frame 744', cam: 1 },
          { id: 'ev4', shortTag: 'Stop', kind: 'rest', hud: 'Rest · 0 km/h', name: 'Final resting stop', time: '00:14.8', conf: 94, source: 'IMU', frame: 'Frame 888', cam: 2 },
        ],
        pdfSections: [
          { id: 'sec1', title: '1. Case & policy metadata', enabled: true, body: `${id} | Policy ${policyNo} | Plate ${plate}` },
          { id: 'sec2', title: '2. Primary evidence', enabled: true, body: validFiles.length ? `Synced ${validFiles.length} clip(s)${nextReport ? ` + ${nextReport.fileName}` : ''}.` : `Field report: ${nextReport?.fileName || 'attached'}.` },
          { id: 'sec3', title: '3. Accident case rationale', enabled: true, body: 'Accident case 205 pending confirmation.' },
        ],
        noticeChannel: 'kakao',
        noticeMessage: validFiles.length
          ? `Hello ${customerName},\nVideo clips for ${id} (${plate}) were received for accident case review.`
          : `Hello ${customerName},\nField report for ${id} (${plate}) was received for accident case review.`,
        publicNoticeLink: '',
        noticePrecedentState: {},
        selectedEvidenceMap: {},
        selectedStatementMap: {},
        selectedFactMap: {},
        factResolutionMap: {},
        evidenceAnalysedChart: null,
        step3AnalysedKey: null,
      });
      logActivity(id, 'OTHER', `Created new case (${validFiles.length} clips attached${nextStatements.length ? `, ${nextStatements.length} statement(s)` : ''})`, 'Adjuster');
      const shouldAutoRun = Boolean(newCaseState.autoMode);
      closeCcDateTimePicker();
      resetNewCaseSlots();
      closeDialogSmooth(createDlg);
      ctx.fn.renderCaseQueueRows();
      ctx.fn.openCaseWorkbench(id, false);
      if (shouldAutoRun) {
        ctx.fn.startAutoRun?.(getCase(id));
      }
    });
  };
}
