import { POLICY_DIRECTORY, VERIFY_LABELS } from '../../data/constants.js';
import { esc, renderVideoSlotMetaHtml } from '../../shared/formatters.js';

export function registerCreateCaseModal(ctx) {
  const { closeDialogSmooth, dialogs, getCase, isDialogOpen, logActivity, openDialogSmooth, showUxToast, store } = ctx;

  ctx.fn.wireCreateCaseModal = () => {
    const createDlg = dialogs.createCase;

    const newCaseState = {
      mode: 'create',
      editingCaseId: null,
      slots: [
        { slot: 1, label: 'Front dashcam', file: null, valid: true, error: '' },
        { slot: 2, label: 'Rear camera', file: null, valid: true, error: '' },
        { slot: 3, label: 'Counterparty cam', file: null, valid: true, error: '' },
        { slot: 4, label: 'Intersection CCTV', file: null, valid: true, error: '' },
      ],
      policyVerified: false,
      accidentDate: '2026-11-18',
      accidentHour: '09',
      accidentMinute: '30',
      draftAccidentDate: '2026-11-18',
      draftAccidentHour: '09',
      draftAccidentMinute: '30',
      summaryState: 'idle',
      summaryTimer: null,
    };

    const createTitleEl = createDlg?.querySelector('#dlg-create-title');

    const createSubmitBtn = createDlg?.querySelector('[data-ux-create-submit]');

    const setCreateModalMode = (mode) => {
      newCaseState.mode = mode === 'edit' ? 'edit' : 'create';
      if (createTitleEl) createTitleEl.textContent = newCaseState.mode === 'edit' ? 'Edit case' : 'Create new case';
      if (createSubmitBtn) createSubmitBtn.textContent = newCaseState.mode === 'edit' ? 'Update' : 'Create case';
    };

    const summaryBoxEl = createDlg?.querySelector('[data-ux-cc-summary-box]');

    const summaryInputEl = createDlg?.querySelector('#ux-cc-summary');

    const summaryDoneBtn = createDlg?.querySelector('[data-ux-cc-summary-done]');

    const summaryAnalyzingEl = createDlg?.querySelector('[data-ux-cc-summary-analyzing]');

    const summaryAnalyzingTextEl = createDlg?.querySelector('[data-ux-cc-summary-analyzing-text]');

    const autoSizeSummaryTextarea = () => {};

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

    const buildAiSummaryFromSlots = (slots) => {
      const hasFront = slots.some((s) => s.slot === 1);
      const hasRear = slots.some((s) => s.slot === 2);
      const hasCounter = slots.some((s) => s.slot === 3);
      const hasCctv = slots.some((s) => s.slot === 4);
      const clauses = [];
      if (hasFront) clauses.push('Front dashcam shows insured entering intersection cleanly on solid green phase');
      if (hasCounter) clauses.push('Counterparty cam captures cross-traffic late red entry before impact');
      if (hasCctv) clauses.push('Intersection CCTV corroborates broadside lane trajectories and signal timing');
      if (hasRear) clauses.push('Rear camera confirms normal trailing clearance prior to collision');
      return clauses.length ? `${clauses.join('. ')}.` : '';
    };

    const triggerCreateSummaryAnalysis = (changedSlotNo) => {
      if (newCaseState.summaryTimer) {
        window.clearTimeout(newCaseState.summaryTimer);
        newCaseState.summaryTimer = null;
      }
      const validSlots = newCaseState.slots.filter((s) => s.file && s.valid);
      if (validSlots.length === 0) {
        if (summaryInputEl) summaryInputEl.value = '';
        autoSizeSummaryTextarea();
        renderSummaryState('idle');
        return;
      }
      const targetSlot = newCaseState.slots.find((s) => s.slot === changedSlotNo);
      const analyzingLabel = targetSlot?.file
        ? `AI analyzing ${targetSlot.label}...`
        : `AI analyzing ${validSlots.length} clip${validSlots.length === 1 ? '' : 's'}...`;
      renderSummaryState('analyzing', { analyzingText: analyzingLabel });
      newCaseState.summaryTimer = window.setTimeout(() => {
        newCaseState.summaryTimer = null;
        const latestValid = newCaseState.slots.filter((s) => s.file && s.valid);
        if (latestValid.length === 0) {
          renderSummaryState('idle');
          return;
        }
        if (summaryInputEl) {
          summaryInputEl.value = buildAiSummaryFromSlots(latestValid);
          autoSizeSummaryTextarea();
          summaryInputEl.dataset.justGenerated = 'true';
          window.setTimeout(() => {
            if (summaryInputEl) delete summaryInputEl.dataset.justGenerated;
          }, 220);
        }
        renderSummaryState('ready');
      }, 750);
    };

    summaryInputEl?.addEventListener('input', () => {
      autoSizeSummaryTextarea();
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
      newCaseState.slots.forEach((s) => {
        s.file = null;
        s.valid = true;
        s.error = '';
      });
      if (summaryInputEl) {
        summaryInputEl.value = '';
        delete summaryInputEl.dataset.justGenerated;
        autoSizeSummaryTextarea();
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

    const renderCreateSlots = () => {
      const container = createDlg?.querySelector('[data-ux-create-slots]');
      if (!container) return;
      container.innerHTML = newCaseState.slots.map((s) => {
        const badgeTone = !s.file ? 'default' : (s.valid ? 'green' : 'red');
        const badgeText = !s.file ? 'Empty' : (s.valid ? 'Ready' : 'Invalid');
        return `
          <div class="ux-video-slot" data-ux-slot="${s.slot}" data-has-file="${Boolean(s.file)}" data-invalid="${!s.valid}">
            <div class="ux-video-slot__head">
              <span class="ux-label ux-video-slot__title">${esc(s.label)}</span>
              <ds-badge pill tone="${badgeTone}">${badgeText}</ds-badge>
            </div>
            ${renderVideoSlotMetaHtml({
              hasFile: Boolean(s.file),
              error: s.error,
              name: s.file?.name || '',
              durationSec: s.file?.durationSec || 0,
              sizeMb: s.file?.sizeMb || 0,
            })}
            <div class="ux-video-slot__actions">
              <ds-button variant="secondary" size="sm" data-ux-slot-valid="${s.slot}">${s.file ? 'Replace' : 'Upload'}</ds-button>
              ${s.file ? `<ds-button variant="danger" size="sm" data-ux-slot-clear="${s.slot}">Remove</ds-button>` : ''}
            </div>
          </div>
        `;
      }).join('');

      const applySlotFile = (slotNo, fileObj) => {
        const target = newCaseState.slots.find((x) => x.slot === slotNo);
        if (!target) return;
        target.file = fileObj;
        if (!fileObj) { target.valid = true; target.error = ''; }
        else {
          const extOk = /\.(mp4|mov|avi|mkv)$/i.test(fileObj.name);
          if (!extOk) { target.valid = false; target.error = 'Unsupported format (.mp4/.mov/.avi/.mkv).'; }
          else if (fileObj.durationSec > 180) { target.valid = false; target.error = `Duration ${fileObj.durationSec}s exceeds 180s limit.`; }
          else if (fileObj.sizeMb > 200) { target.valid = false; target.error = `Size ${fileObj.sizeMb}MB exceeds 200MB limit.`; }
          else { target.valid = true; target.error = ''; }
        }
        const errBox = createDlg?.querySelector('[data-ux-create-error]');
        if (errBox) errBox.textContent = '';
        renderCreateSlots();
        triggerCreateSummaryAnalysis(slotNo);
      };

      const attachDemoSlotFile = (slotNo) =>
        applySlotFile(slotNo, { name: `cam0${slotNo}_accident.mp4`, durationSec: 24, sizeMb: 38 });

      container.querySelectorAll('[data-ux-slot-valid]').forEach((b) => b.addEventListener('click', () =>
        attachDemoSlotFile(Number(b.dataset.uxSlotValid))));
      container.querySelectorAll('.ux-video-slot[data-ux-slot]').forEach((slotEl) => {
        const slotNo = Number(slotEl.dataset.uxSlot);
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
            applySlotFile(slotNo, {
              localFile: dropped,
              name: dropped.name,
              durationSec: 24,
              sizeMb: Math.max(1, Math.round(dropped.size / (1024 * 1024))),
            });
          } else {
            attachDemoSlotFile(slotNo);
          }
        });
      });
      container.querySelectorAll('[data-ux-slot-clear]').forEach((b) => b.addEventListener('click', () =>
        applySlotFile(Number(b.dataset.uxSlotClear), null)));
    };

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

      newCaseState.slots.forEach((s) => {
        const matchVid = (c.videos || []).find((v) => Number(v.slot) === s.slot);
        if (matchVid && matchVid.present && matchVid.name && matchVid.name !== 'Empty slot') {
          s.file = {
            localFile: matchVid.localFile,
            name: matchVid.name,
            durationSec: Number(matchVid.durationSec) || 24,
            sizeMb: Number(matchVid.sizeMb) || 35,
          };
        } else {
          s.file = null;
        }
        s.valid = true;
        s.error = '';
      });

      if (summaryInputEl) {
        summaryInputEl.value = c.summary || '';
        delete summaryInputEl.dataset.justGenerated;
        autoSizeSummaryTextarea();
      }
      renderSummaryState(c.summary ? 'done' : 'idle');

      const errBox = createDlg.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';
      renderCreateSlots();
      openDialogSmooth(createDlg);
    };

    document.querySelector('[data-action="create-case"]')?.addEventListener('click', () => {
      if (!createDlg) return;
      closeCcDateTimePicker();
      resetNewCaseSlots();
      newCaseState.editingCaseId = null;
      setCreateModalMode('create');
      const nextNum = 149 + store.cases.length - 8;
      const idEl = createDlg.querySelector('#ux-cc-id');
      const policyEl = createDlg.querySelector('#ux-cc-policy');
      const customerEl = createDlg.querySelector('#ux-cc-customer');
      const plateEl = createDlg.querySelector('#ux-cc-plate');
      const locationEl = createDlg.querySelector('#ux-cc-location');
      if (idEl) idEl.value = `CASE-2026-0${nextNum}`;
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
      autoSizeSummaryTextarea();
      const errBox = createDlg.querySelector('[data-ux-create-error]');
      if (errBox) errBox.textContent = '';
      renderCreateSlots();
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
      const validFiles = newCaseState.slots.filter((s) => s.file && s.valid);
      const invalidFiles = newCaseState.slots.filter((s) => s.file && !s.valid);
      if (invalidFiles.length > 0) { if (errBox) errBox.textContent = 'Fix or remove invalid clips.'; return; }
      if (validFiles.length === 0) { if (errBox) errBox.textContent = 'Attach at least 1 valid clip (.mp4/.mov/.avi/.mkv).'; return; }
      if (errBox) errBox.textContent = '';

      const id = createDlg.querySelector('#ux-cc-id').value.trim();
      const policyNo = createDlg.querySelector('#ux-cc-policy').value.trim();
      const customerName = createDlg.querySelector('#ux-cc-customer').value.trim();
      const plate = createDlg.querySelector('#ux-cc-plate').value.trim();
      const accidentTime = createDlg.querySelector('#ux-cc-time').value.trim() || `${newCaseState.accidentDate} ${newCaseState.accidentHour}:${newCaseState.accidentMinute}`;
      const location = createDlg.querySelector('#ux-cc-location').value.trim() || 'Seoul Arterial Junction';
      const rawSummary = createDlg.querySelector('#ux-cc-summary').value.trim();
      const summary = rawSummary || buildAiSummaryFromSlots(validFiles) || 'Intersection T-bone';

      if (newCaseState.mode === 'edit' && newCaseState.editingCaseId) {
        const targetCase = getCase(newCaseState.editingCaseId);
        if (targetCase) {
          targetCase.policyNo = policyNo;
          targetCase.customerName = customerName;
          targetCase.plate = plate;
          targetCase.accidentTime = accidentTime;
          targetCase.location = location;
          targetCase.summary = summary;
          const prevVideos = Array.isArray(targetCase.videos) ? targetCase.videos : [];
          targetCase.videos = newCaseState.slots.map((s) => {
            const oldVid = prevVideos.find((v) => Number(v.slot) === s.slot) || {};
            return {
              ...oldVid,
              slot: s.slot,
              label: s.label,
              localFile: s.file?.localFile,
              name: s.file?.name || 'Empty slot',
              durationSec: s.file?.durationSec || oldVid.durationSec || 24,
              sizeMb: s.file?.sizeMb || 0,
              present: Boolean(s.file),
            };
          });
          if (Array.isArray(targetCase.pdfSections) && targetCase.pdfSections[0]) {
            targetCase.pdfSections[0].body = `${targetCase.id} | Plate ${plate} | ${location}`;
          }
          if (Array.isArray(targetCase.step1Contexts)) {
            const sumCtx = targetCase.step1Contexts.find((ctx) => ctx.id === 'case-summary');
            if (sumCtx) sumCtx.text = summary;
            else if (summary) targetCase.step1Contexts.unshift({ id: 'case-summary', kind: 'text', label: 'Case summary', text: summary });
          }
          logActivity(targetCase.id, 'OTHER', 'Updated case details', 'Adjuster');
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
        if (targetCase) showUxToast(`Updated ${esc(targetCase.id)}`);
        return;
      }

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
        step1Contexts: summary ? [{ id: 'case-summary', kind: 'text', label: 'Case summary', text: summary }] : [],
        versions: [],
        factors: [
          { id: `f-${Date.now()}`, side: 'counterparty', group: 'Scenario', title: 'Insured entered under green phase', rationale: 'Initial AI flag.', delta: 10, status: 'negotiating', note: '' },
        ],
        videos: newCaseState.slots.map((s) => ({
          localFile: s.file?.localFile,
          slot: s.slot, label: s.label, name: s.file?.name || 'Empty slot', durationSec: s.file?.durationSec || 24, sizeMb: s.file?.sizeMb || 0, present: Boolean(s.file),
        })),
        events: [
          { id: 'ev1', shortTag: 'Entry', kind: 'entry', hud: 'Approach · 42 km/h', name: 'Corridor entry', time: '00:09.8', conf: 95, source: 'CV Track', frame: 'Frame 588', cam: 1 },
          { id: 'ev2', shortTag: 'Signal', kind: 'signal', hud: 'Green · Verified', name: 'Signal check', time: '00:11.6', conf: 92, source: 'Telemetry', frame: 'Frame 696', cam: 4 },
          { id: 'ev3', shortTag: 'Impact', kind: 'impact', hud: 'Impact · 2.8G peak', name: 'Primary impact', time: '00:12.4', conf: 97, source: 'IMU + CV', frame: 'Frame 744', cam: 1 },
          { id: 'ev4', shortTag: 'Stop', kind: 'rest', hud: 'Rest · 0 km/h', name: 'Final resting stop', time: '00:14.8', conf: 94, source: 'IMU', frame: 'Frame 888', cam: 2 },
        ],
        pdfSections: [
          { id: 'sec1', title: '1. Case & policy metadata', enabled: true, body: `${id} | Policy ${policyNo} | Plate ${plate}` },
          { id: 'sec2', title: '2. Video keyframes', enabled: true, body: `Synced ${validFiles.length} clip(s). Impact at 00:12.4.` },
          { id: 'sec3', title: '3. KNIA chart rationale', enabled: true, body: 'KNIA-205 pending confirmation.' },
        ],
        noticeChannel: 'kakao',
        noticeMessage: `Hello ${customerName},\nVideo clips for ${id} (${plate}) were received for KNIA analysis.`,
        publicNoticeLink: '',
        noticePrecedentState: {},
        selectedEvidenceMap: {},
        evidenceAnalysedChart: null,
        step3AnalysedKey: null,
      });
      logActivity(id, 'OTHER', `Created new case (${validFiles.length} clips attached)`, 'Adjuster');
      closeCcDateTimePicker();
      resetNewCaseSlots();
      closeDialogSmooth(createDlg);
      ctx.fn.renderCaseQueueRows();
      ctx.fn.openCaseWorkbench(id, false);
    });
  };
}
