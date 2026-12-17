import {
  PARTY_STATEMENT_ROLES,
  POLICY_DIRECTORY,
  SLOT_PRESETS,
  VERIFY_LABELS,
} from '../../data/constants.js';
import { ICON_FILE_VIDEO, ICON_TRASH_SM } from '../../data/icons.js';
import { esc, renderVideoSlotMetaHtml } from '../../shared/formatters.js';
import {
  normalizeCaseVideosFromRows,
  normalizePartyStatements,
  serializePartyStatements,
  statementSignature,
  toStatementContextItems,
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
      autoMode: false,
    };

    const createTitleEl = createDlg?.querySelector('#dlg-create-title');
    const createSubmitBtn = createDlg?.querySelector('[data-ux-create-submit]');
    const addVideoBtn = createDlg?.querySelector('[data-ux-cc-add-video]');
    const addStmtBtn = createDlg?.querySelector('[data-ux-cc-add-stmt]');
    const stmtContainerEl = createDlg?.querySelector('[data-ux-create-statements]');
    const autoModeBtn = createDlg?.querySelector('[data-ux-cc-auto-mode]');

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

    const setCreateModalMode = (mode) => {
      newCaseState.mode = mode === 'edit' ? 'edit' : 'create';
      if (createTitleEl) createTitleEl.textContent = newCaseState.mode === 'edit' ? 'Edit case' : 'Create new case';
      if (createSubmitBtn) createSubmitBtn.textContent = newCaseState.mode === 'edit' ? 'Save changes' : 'Create case';
      if (autoModeBtn) autoModeBtn.hidden = newCaseState.mode === 'edit';
    };

    const summaryBoxEl = createDlg?.querySelector('[data-ux-cc-summary-box]');
    const summaryInputEl = createDlg?.querySelector('#ux-cc-summary');
    const summaryDoneBtn = createDlg?.querySelector('[data-ux-cc-summary-done]');
    const summaryAnalyzingEl = createDlg?.querySelector('[data-ux-cc-summary-analyzing]');
    const summaryAnalyzingTextEl = createDlg?.querySelector('[data-ux-cc-summary-analyzing-text]');

    const renderSummaryState = (state, { analyzingText = 'AI analyzing clip...' } = {}) => {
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

    const buildAiSummaryFromSlots = (rows, statements = []) => {
      const slotSet = new Set((rows || []).map((r) => Number(r.slot)).filter(Boolean));
      const clauses = [];
      if (slotSet.has(1)) clauses.push('Front dashcam shows insured entering intersection cleanly on solid green phase');
      if (slotSet.has(3)) clauses.push('Counterparty cam captures cross-traffic late red entry before impact');
      if (slotSet.has(4)) clauses.push('Intersection CCTV corroborates broadside lane trajectories and signal timing');
      if (slotSet.has(2)) clauses.push('Rear camera confirms normal trailing clearance prior to collision');
      const filledStmts = (statements || []).filter((s) => String(s.title || '').trim() || String(s.statement || '').trim());
      if (filledStmts.length > 0 && slotSet.size > 0) {
        clauses.push(`Incorporates ${filledStmts.length} party statement${filledStmts.length === 1 ? '' : 's'} for cross-verification`);
      } else if (filledStmts.length > 0 && slotSet.size === 0) {
        const leadTitles = filledStmts.map((s) => String(s.title || '').trim()).filter(Boolean).slice(0, 2);
        clauses.push(
          leadTitles.length
            ? `Statement-based intake (${filledStmts.length} statement${filledStmts.length === 1 ? '' : 's'}): ${leadTitles.join('; ')}`
            : `Statement-based intake incorporating ${filledStmts.length} party statement${filledStmts.length === 1 ? '' : 's'}`
        );
      }
      return clauses.length ? `${clauses.join('. ')}.` : '';
    };

    const triggerCreateSummaryAnalysis = (changedSlotNo) => {
      if (newCaseState.summaryTimer) {
        window.clearTimeout(newCaseState.summaryTimer);
        newCaseState.summaryTimer = null;
      }
      const validRows = newCaseState.videoRows.filter((r) => r.file && r.valid && Number(r.slot) > 0);
      const readyStmts = newCaseState.statements.filter(isStatementReady);
      if (validRows.length === 0 && readyStmts.length === 0) {
        if (summaryInputEl) summaryInputEl.value = '';
        renderSummaryState('idle');
        return;
      }
      const targetPreset = SLOT_PRESETS.find((p) => p.slot === Number(changedSlotNo));
      const analyzingLabel = targetPreset
        ? `AI analyzing ${targetPreset.label}...`
        : (validRows.length > 0
            ? `AI analyzing ${validRows.length} clip${validRows.length === 1 ? '' : 's'}...`
            : `AI summarizing ${readyStmts.length} statement${readyStmts.length === 1 ? '' : 's'}...`);
      renderSummaryState('analyzing', { analyzingText: analyzingLabel });
      newCaseState.summaryTimer = window.setTimeout(() => {
        newCaseState.summaryTimer = null;
        const latestValid = newCaseState.videoRows.filter((r) => r.file && r.valid && Number(r.slot) > 0);
        const latestStmts = newCaseState.statements.filter(isStatementReady);
        if (latestValid.length === 0 && latestStmts.length === 0) {
          renderSummaryState('idle');
          return;
        }
        if (summaryInputEl) {
          summaryInputEl.value = buildAiSummaryFromSlots(latestValid, latestStmts);
          summaryInputEl.dataset.justGenerated = 'true';
          window.setTimeout(() => {
            if (summaryInputEl) delete summaryInputEl.dataset.justGenerated;
          }, 220);
        }
        renderSummaryState('ready');
      }, 550);
    };

    summaryInputEl?.addEventListener('input', () => {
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
      newCaseState.videoRows = makeDefaultVideoRows();
      newCaseState.statements = [];
      newCaseState.initialStatementsSig = '[]';
      newCaseState.autoMode = false;
      syncCreateAutoModeUI();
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
        newCaseState.policyVerified = true;
        const errBox = createDlg?.querySelector('[data-ux-create-error]');
        if (errBox) errBox.textContent = '';
        return true;
      }
      if (customerEl) customerEl.value = '';
      if (plateEl) plateEl.value = '';
      newCaseState.policyVerified = false;
      return false;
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
      const timeStr = `${newCaseState.accidentHour}:${newCaseState.accidentMinute}`;
      const val = `${newCaseState.accidentDate} ${timeStr}`;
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
      addVideoBtn.disabled = newCaseState.videoRows.length >= 4;
    };

    const getUsedSlotsExcluding = (rowId) => new Set(
      newCaseState.videoRows
        .filter((r) => r.rowId !== rowId && Number(r.slot) > 0)
        .map((r) => Number(r.slot))
    );

    const addFileInput = document.createElement('input');
    addFileInput.type = 'file';
    addFileInput.accept = '.mp4,.mov,.avi,.mkv,video/*';
    addFileInput.multiple = true;
    addFileInput.hidden = true;
    createDlg?.appendChild(addFileInput);

    const replaceFileInput = document.createElement('input');
    replaceFileInput.type = 'file';
    replaceFileInput.accept = '.mp4,.mov,.avi,.mkv,video/*';
    replaceFileInput.hidden = true;
    createDlg?.appendChild(replaceFileInput);

    let replacingRowId = null;

    const validateFileMeta = (fileObj) => {
      if (!fileObj) return { valid: true, error: '' };
      const extOk = /\.(mp4|mov|avi|mkv)$/i.test(fileObj.name);
      if (!extOk) {
        return { valid: false, error: 'Unsupported format (.mp4/.mov/.avi/.mkv).' };
      }
      if (fileObj.durationSec > 180) {
        return { valid: false, error: `Duration ${fileObj.durationSec}s exceeds 180s limit.` };
      }
      if (fileObj.sizeMb > 200) {
        return { valid: false, error: `Size ${fileObj.sizeMb}MB exceeds 200MB limit.` };
      }
      return { valid: true, error: '' };
    };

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
          slot: '',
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

    const renderCreateSlots = () => {
      const container = createDlg?.querySelector('[data-ux-create-slots]');
      if (!container) return;
      syncAddVideoBtn();

      if (newCaseState.videoRows.length === 0) {
        container.innerHTML = `
          <button type="button" class="ux-video-empty" data-ux-cc-empty-upload aria-label="Add camera video clip">
            ${ICON_FILE_VIDEO}
          </button>
        `;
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

      container.innerHTML = newCaseState.videoRows.map((row) => {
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
            ${renderVideoSlotMetaHtml({
              hasFile: Boolean(row.file),
              error: row.error,
              name: row.file?.name || '',
              durationSec: row.file?.durationSec || 0,
              sizeMb: row.file?.sizeMb || 0,
              showSize: false,
            })}
            <div class="ux-video-slot__actions">
              <ds-button variant="secondary" size="sm" data-ux-row-upload="${esc(row.rowId)}">Replace</ds-button>
              <ds-button variant="danger" size="sm" data-ux-row-remove="${esc(row.rowId)}">Remove</ds-button>
            </div>
          </div>
        `;
      }).join('');

      container.querySelectorAll('[data-ux-slot-source]').forEach((sel) => {
        const rowId = sel.dataset.uxSlotSource;
        const usedByOthers = getUsedSlotsExcluding(rowId);
        sel.options = SLOT_PRESETS.map((p) => ({
          value: String(p.slot),
          label: p.label,
          disabled: usedByOthers.has(p.slot),
        }));
        const row = newCaseState.videoRows.find((x) => x.rowId === rowId);
        sel.value = row?.slot ? String(row.slot) : '';
        sel.addEventListener('ds-change', (e) => {
          const target = newCaseState.videoRows.find((x) => x.rowId === rowId);
          if (!target) return;
          const nextSlot = Number(e.detail?.value || sel.value || 0);
          target.slot = nextSlot > 0 ? nextSlot : '';
          const check = validateFileMeta(target.file);
          target.valid = check.valid;
          target.error = check.error;
          const errBox = createDlg?.querySelector('[data-ux-create-error]');
          if (errBox) errBox.textContent = '';
          renderCreateSlots();
          if (target.file && target.valid && target.slot) {
            triggerCreateSummaryAnalysis(target.slot);
          }
        });
      });

      const applyRowFile = (rowId, fileObj) => {
        const target = newCaseState.videoRows.find((x) => x.rowId === rowId);
        if (!target) return;
        target.file = fileObj;
        const check = validateFileMeta(fileObj);
        target.valid = check.valid;
        target.error = check.error;
        const errBox = createDlg?.querySelector('[data-ux-create-error]');
        if (errBox) errBox.textContent = '';
        renderCreateSlots();
        triggerCreateSummaryAnalysis(target.slot || null);
      };

      container.querySelectorAll('[data-ux-row-upload]').forEach((btn) => {
        btn.addEventListener('click', () => {
          replacingRowId = btn.dataset.uxRowUpload || null;
          replaceFileInput.value = '';
          replaceFileInput.click();
        });
      });

      container.querySelectorAll('[data-ux-row-remove]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const rowId = btn.dataset.uxRowRemove;
          newCaseState.videoRows = newCaseState.videoRows.filter((x) => x.rowId !== rowId);
          renderCreateSlots();
          triggerCreateSummaryAnalysis(null);
        });
      });

      container.querySelectorAll('.ux-video-slot[data-ux-video-row]').forEach((slotEl) => {
        const rowId = slotEl.dataset.uxVideoRow;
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
          if (dropped) {
            applyRowFile(rowId, {
              localFile: dropped,
              name: dropped.name,
              durationSec: 24,
              sizeMb: Math.max(1, Math.round(dropped.size / (1024 * 1024))),
            });
          }
        });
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

    const syncStatementCardStatus = (idx) => {
      const s = newCaseState.statements[idx];
      const badgeEl = stmtContainerEl?.querySelector(`[data-ux-stmt-status="${idx}"]`);
      if (!s || !badgeEl) return;
      const ready = isStatementReady(s);
      badgeEl.setAttribute('tone', ready ? 'green' : 'red');
      badgeEl.textContent = ready ? 'Ready' : 'Incomplete';
    };

    const renderCreateStatements = ({ focusIdx = -1 } = {}) => {
      if (!stmtContainerEl) return;
      if (newCaseState.statements.length === 0) {
        stmtContainerEl.innerHTML = `
          <div class="ux-stmt-empty ux-stmt-empty--icon" role="status" aria-label="No party statements added yet">
            <svg class="ux-stmt-empty__icon" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 6.5C4 5.11929 5.11929 4 6.5 4H17.5C18.8807 4 20 5.11929 20 6.5V14.5C20 15.8807 18.8807 17 17.5 17H9.5L5.5 20V17H6.5C5.11929 17 4 15.8807 4 14.5V6.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
              <path d="M8.5 9.25H15.5M8.5 12.25H12.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
            </svg>
          </div>
        `;
        return;
      }

      stmtContainerEl.innerHTML = newCaseState.statements.map((s, idx) => {
        const ready = isStatementReady(s);
        return `
        <div class="ux-stmt-card" data-ux-stmt-idx="${idx}">
          <div class="ux-stmt-card__top">
            <div class="ux-stmt-card__party-field">
              <ds-select data-ux-stmt-party="${idx}" value="${esc(s.party || 'insured')}" aria-label="Party"></ds-select>
            </div>
            <div class="ux-stmt-card__top-actions">
              <ds-badge pill tone="${ready ? 'green' : 'red'}" class="ux-stmt-card__status" data-ux-stmt-status="${idx}">${ready ? 'Ready' : 'Incomplete'}</ds-badge>
              <ds-button variant="ghost" icon-only class="ux-stmt-card__remove" data-ux-stmt-remove="${idx}" aria-label="Remove statement" title="Remove">${ICON_TRASH_SM}</ds-button>
            </div>
          </div>
          <div class="ux-field">
            <label class="ux-label" for="ux-cc-stmt-title-${idx}">Title</label>
            <ds-input id="ux-cc-stmt-title-${idx}" type="text" data-ux-stmt-title="${idx}" placeholder="Short summary (e.g. Signal phase at entry)" aria-label="Statement title"></ds-input>
          </div>
          <div class="ux-field">
            <label class="ux-label" for="ux-cc-stmt-body-${idx}">Statement</label>
            <ds-textarea id="ux-cc-stmt-body-${idx}" rows="2" autogrow data-ux-stmt-body="${idx}" placeholder="Enter party statement details..." aria-label="Party statement details"></ds-textarea>
          </div>
        </div>
      `;
      }).join('');

      newCaseState.statements.forEach((s, idx) => {
        const partySel = stmtContainerEl.querySelector(`[data-ux-stmt-party="${idx}"]`);
        const titleEl = stmtContainerEl.querySelector(`[data-ux-stmt-title="${idx}"]`);
        const bodyEl = stmtContainerEl.querySelector(`[data-ux-stmt-body="${idx}"]`);

        if (partySel) {
          partySel.options = PARTY_STATEMENT_ROLES.map((r) => ({ value: r.value, label: r.label }));
          partySel.value = s.party || 'insured';
          partySel.addEventListener('ds-change', (e) => {
            s.party = e.detail?.value || partySel.value || 'insured';
            syncStatementCardStatus(idx);
          });
        }
        if (titleEl) {
          titleEl.value = s.title || '';
          titleEl.addEventListener('input', () => {
            s.title = titleEl.value;
            syncStatementCardStatus(idx);
            const errBox = createDlg?.querySelector('[data-ux-create-error]');
            if (errBox) errBox.textContent = '';
          });
        }
        if (bodyEl) {
          bodyEl.value = s.statement || '';
          bodyEl.addEventListener('input', () => {
            s.statement = bodyEl.value;
            syncStatementCardStatus(idx);
            const errBox = createDlg?.querySelector('[data-ux-create-error]');
            if (errBox) errBox.textContent = '';
          });
          bodyEl.addEventListener('blur', () => {
            const hasNoClips = !newCaseState.videoRows.some((r) => r.file && r.valid && Number(r.slot) > 0);
            if (hasNoClips && isStatementReady(s) && (!summaryInputEl?.value.trim() || newCaseState.summaryState === 'idle')) {
              triggerCreateSummaryAnalysis(null);
            }
          });
        }
      });

      stmtContainerEl.querySelectorAll('[data-ux-stmt-remove]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.uxStmtRemove);
          if (!Number.isFinite(idx)) return;
          newCaseState.statements.splice(idx, 1);
          renderCreateStatements();
          if (!newCaseState.videoRows.some((r) => r.file && r.valid && Number(r.slot) > 0) && newCaseState.summaryState !== 'done') {
            triggerCreateSummaryAnalysis(null);
          }
        });
      });

      if (focusIdx >= 0) {
        requestAnimationFrame(() => {
          stmtContainerEl.querySelector(`[data-ux-stmt-title="${focusIdx}"]`)?.focus?.();
        });
      }
    };

    addStmtBtn?.addEventListener('click', () => {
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
    });

    createDlg?.addEventListener('ux-dialog-closed', () => {
      closeCcDateTimePicker();
      resetNewCaseSlots();
      resetPolicyVerify({ immediate: true });
      newCaseState.editingCaseId = null;
      setCreateModalMode('create');
      const errBox = createDlg.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';
    });

    ctx.state.openCaseEditModal = (caseId) => {
      if (!createDlg) return;
      const c = getCase(caseId);
      if (!c) return;
      closeCcDateTimePicker();
      resetNewCaseSlots();
      newCaseState.editingCaseId = c.id;
      setCreateModalMode('edit');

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

      if (summaryInputEl) {
        summaryInputEl.value = c.summary || '';
        delete summaryInputEl.dataset.justGenerated;
      }
      renderSummaryState(c.summary ? 'done' : 'idle');

      const errBox = createDlg.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';
      renderCreateSlots();
      renderCreateStatements();
      openDialogSmooth(createDlg);
    };

    document.querySelector('[data-action="create-case"]')?.addEventListener('click', () => {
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
      if (locationEl) locationEl.value = 'Gangnam-daero 310 Junction, Seoul';
      newCaseState.policyVerified = false;
      resetPolicyVerify({ immediate: true });
      newCaseState.accidentDate = '2026-11-18';
      newCaseState.accidentHour = '09';
      newCaseState.accidentMinute = '30';
      newCaseState.draftAccidentDate = '2026-11-18';
      newCaseState.draftAccidentHour = '09';
      newCaseState.draftAccidentMinute = '30';
      syncCreateDateTimeUI();
      const errBox = createDlg.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';
      renderCreateSlots();
      renderCreateStatements();
      openDialogSmooth(createDlg);
    });

    createDlg?.querySelector('#ux-cc-policy')?.addEventListener('input', () => {
      newCaseState.policyVerified = false;
      resetPolicyVerify({ immediate: false });
      const customerEl = createDlg.querySelector('#ux-cc-customer');
      const plateEl = createDlg.querySelector('#ux-cc-plate');
      if (customerEl) customerEl.value = '';
      if (plateEl) plateEl.value = '';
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
      const errBox = createDlg.querySelector('[data-ux-create-error]');
      if (!newCaseState.policyVerified && !verifyCreateCasePolicy({ silent: true, immediate: true })) {
        setPolicyButtonState('error');
        if (errBox) errBox.textContent = 'Verify a valid policy number.';
        createDlg.querySelector('#ux-cc-policy')?.focus();
        return;
      }
      const unselectedAddedRows = newCaseState.videoRows.filter((r) => !r.isDefault && !r.slot);
      if (unselectedAddedRows.length > 0) {
        if (errBox) errBox.textContent = 'Select a camera source or remove unfinished video cards.';
        return;
      }
      const validFiles = newCaseState.videoRows.filter((r) => r.file && r.valid && Number(r.slot) > 0);
      const invalidFiles = newCaseState.videoRows.filter((r) => r.file && !r.valid);
      if (invalidFiles.length > 0) {
        if (errBox) errBox.textContent = 'Fix or remove invalid clips.';
        return;
      }

      const incompleteStmt = newCaseState.statements.find((s) => !isStatementReady(s));
      if (incompleteStmt) {
        if (errBox) errBox.textContent = 'Complete all fields in each party statement card, or remove incomplete cards.';
        return;
      }
      const readyStatements = newCaseState.statements.filter(isStatementReady);
      if (validFiles.length === 0 && readyStatements.length === 0) {
        if (errBox) errBox.textContent = 'Attach at least 1 valid clip or add at least 1 ready party statement.';
        return;
      }

      if (errBox) errBox.textContent = '';

      const nextNum = 149 + store.cases.length - 8;
      const id = createDlg.querySelector('#ux-cc-id').value.trim() || `CASE-2026-0${nextNum}`;
      const policyNo = createDlg.querySelector('#ux-cc-policy').value.trim();
      const customerName = createDlg.querySelector('#ux-cc-customer').value.trim();
      const plate = createDlg.querySelector('#ux-cc-plate').value.trim();
      const accidentTime = createDlg.querySelector('#ux-cc-time').value.trim() || `${newCaseState.accidentDate} ${newCaseState.accidentHour}:${newCaseState.accidentMinute}`;
      const location = createDlg.querySelector('#ux-cc-location').value.trim() || 'Seoul Arterial Junction';

      const prevById = new Map(
        (newCaseState.editingCaseId ? (getCase(newCaseState.editingCaseId)?.partyStatements || []) : [])
          .map((item) => [item.id, item])
      );
      const nextStatements = normalizePartyStatements(newCaseState.statements).map((s) => {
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

      const rawSummary = createDlg.querySelector('#ux-cc-summary').value.trim();
      const summary = rawSummary || buildAiSummaryFromSlots(validFiles, nextStatements) || 'Intersection T-bone';

      if (newCaseState.mode === 'edit' && newCaseState.editingCaseId) {
        const targetCase = getCase(newCaseState.editingCaseId);
        const statementsChanged = serializePartyStatements(nextStatements) !== newCaseState.initialStatementsSig;
        const prevHasVideo = Boolean(targetCase?.videos?.some((v) => v.present));
        const nextVideos = normalizeCaseVideosFromRows(validFiles, targetCase?.videos);
        const nextHasVideo = nextVideos.some((v) => v.present);
        if (targetCase) {
          targetCase.policyNo = policyNo;
          targetCase.customerName = customerName;
          targetCase.plate = plate;
          targetCase.accidentTime = accidentTime;
          targetCase.location = location;
          targetCase.summary = summary;
          targetCase.videos = nextVideos;
          targetCase.partyStatements = nextStatements;
          if (prevHasVideo !== nextHasVideo || statementsChanged) {
            targetCase.factResolutionMap = {};
            targetCase.selectedFactMap = {};
            targetCase.step3AnalysedKey = null;
          }
          if (Array.isArray(targetCase.pdfSections) && targetCase.pdfSections[0]) {
            targetCase.pdfSections[0].body = `${targetCase.id} | Plate ${plate} | ${location}`;
          }
          const preservedContexts = (Array.isArray(targetCase.step1Contexts) ? targetCase.step1Contexts : [])
            .filter((item) => item.kind !== 'statement');
          const sumCtx = preservedContexts.find((ctxItem) => ctxItem.id === 'case-summary');
          if (sumCtx) sumCtx.text = summary;
          else if (summary) preservedContexts.unshift({ id: 'case-summary', kind: 'text', label: 'Case summary', text: summary });
          targetCase.step1Contexts = [...preservedContexts, ...toStatementContextItems(nextStatements)];
          logActivity(targetCase.id, 'OTHER', statementsChanged ? 'Updated case details & party statements' : 'Updated case details', 'Adjuster');
        }
        closeCcDateTimePicker();
        resetNewCaseSlots();
        newCaseState.editingCaseId = null;
        setCreateModalMode('create');
        closeDialogSmooth(createDlg);
        ctx.fn.renderCaseQueueRows();
        if (targetCase && store.activeNav === 'case-detail' && store.activeCaseId === targetCase.id) {
          ctx.fn.renderBanners(targetCase);
          ctx.fn.renderVideoTimeline(targetCase);
          ctx.fn.selectStep(store.activeStep || 1);
        }
        if (targetCase) {
          showUxToast(`Updated ${esc(targetCase.id)}`);
          if (statementsChanged && targetCase.analysisDone && ctx.fn.openStatementChangedModal) {
            ctx.fn.openStatementChangedModal(targetCase);
          }
        }
        return;
      }

      const initialContexts = summary ? [{ id: 'case-summary', kind: 'text', label: 'Case summary', text: summary }] : [];
      initialContexts.push(...toStatementContextItems(nextStatements));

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
          { id: 'sec2', title: '2. Video keyframes', enabled: true, body: validFiles.length ? `Synced ${validFiles.length} clip(s). Impact at 00:12.4.` : `Statement-led dossier (${nextStatements.length} party statement${nextStatements.length === 1 ? '' : 's'}).` },
          { id: 'sec3', title: '3. KNIA chart rationale', enabled: true, body: 'KNIA-205 pending confirmation.' },
        ],
        noticeChannel: 'kakao',
        noticeMessage: validFiles.length
          ? `Hello ${customerName},\nVideo clips for ${id} (${plate}) were received for KNIA analysis.`
          : `Hello ${customerName},\nParty statements for ${id} (${plate}) were received for KNIA analysis.`,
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
