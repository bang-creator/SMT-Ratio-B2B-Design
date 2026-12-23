import { SLOT_PRESETS } from '../../data/constants.js';
import { esc, nowStamp } from '../../shared/formatters.js';
import { buildDefaultExcerptsFromReport, validateFieldReportFile } from '../../shared/field-report.js';
import {
  ICON_ARROW_RIGHT,
  ICON_CAPTURE_CHECK_SM,
  ICON_CAPTURE_TIME_SM,
  ICON_CHEVRON_DOWN_SM,
  ICON_CHEVRON_LEFT_SM,
  ICON_CLOSE_SM,
  ICON_FIELD_REPORT,
  ICON_FILE_VIDEO,
  ICON_Q_CIRCLE_SM,
  ICON_RETURN_SM,
} from '../../data/icons.js';

export function registerAgentQpop(ctx) {
  const { bridge, getCase, store } = ctx;

  let activeAgentQuestion = null;

  const dismissAgentQuestion = () => {
    const wasOpen = Boolean(activeAgentQuestion);
    activeAgentQuestion = null;
    const el = bridge.agentQuestionPopoverEl;
    if (el) {
      el.innerHTML = '';
      el.hidden = true;
      el.dataset.collapsed = 'false';
    }
    return wasOpen;
  };

  const resolveQuestionDef = (rawQ, answers = []) => {
    if (!rawQ) return { mode: 'input', text: '', options: [] };
    const merged = typeof rawQ.resolve === 'function' ? { ...rawQ, ...rawQ.resolve(answers) } : { ...rawQ };
    const hasOpts = Array.isArray(merged.options) && merged.options.length > 0;
    merged.mode = merged.mode || (hasOpts ? 'options' : 'input');
    return merged;
  };

  const normalizeReplyQuestionPrompt = (replyObj) => {
    if (!replyObj) return null;
    if (replyObj.questionPrompt?.questions?.length) return replyObj.questionPrompt;
    if (Array.isArray(replyObj.quickReplies) && replyObj.quickReplies.length && !replyObj.card) {
      return {
        questions: [{
          mode: 'options',
          text: replyObj.text || 'Choose an option:',
          options: replyObj.quickReplies.map((qr) => ({
            label: qr.label,
            value: qr.prompt || qr.label,
            action: qr.action,
            caseId: qr.caseId,
          })),
        }],
      };
    }
    return null;
  };

  const shortClipAngleLabel = (slot) => (
    Number(slot) === 4 ? 'CCTV' : Number(slot) === 3 ? 'Other' : Number(slot) === 2 ? 'Rear' : 'Front'
  );

  const reassignClipSlot = (clips, clipIdx, nextSlot) => {
    if (!Array.isArray(clips) || !clips[clipIdx]) return;
    const preset = SLOT_PRESETS.find((sp) => sp.slot === Number(nextSlot)) || SLOT_PRESETS[0];
    const target = clips[clipIdx];
    const prevSlot = target.slot;
    const conflict = clips.find((x, i) => i !== clipIdx && Number(x.slot) === preset.slot);
    target.slot = preset.slot;
    target.label = preset.label;
    if (conflict && prevSlot && Number(prevSlot) !== preset.slot) {
      const prevPreset = SLOT_PRESETS.find((sp) => sp.slot === Number(prevSlot)) || SLOT_PRESETS[0];
      conflict.slot = prevPreset.slot;
      conflict.label = prevPreset.label;
    }
  };

  const renderAgentClipItemHtml = (clip, { removeAttr = '', slotAttr = '', idx = 0 } = {}) => `
    <div class="ux-agent-clip-item" data-agent-clip-slot="${esc(clip.slot)}">
      <span class="ux-agent-clip-item__icon" aria-hidden="true">${ICON_FILE_VIDEO}</span>
      <div class="ux-agent-clip-item__info">
        <div class="ux-agent-clip-item__name">${esc(clip.name)}</div>
      </div>
      ${slotAttr ? `
        <ds-select class="ux-agent-clip-item__angle" size="sm" ${slotAttr}="${idx}" value="${esc(String(clip.slot))}" aria-label="Camera angle for ${esc(clip.name)}">
          ${SLOT_PRESETS.map((sp) => `<option value="${sp.slot}"${Number(clip.slot) === sp.slot ? ' selected' : ''}>${shortClipAngleLabel(sp.slot)}</option>`).join('')}
        </ds-select>
      ` : `<span class="ux-agent-clip-item__angle-tag">${esc(shortClipAngleLabel(clip.slot))}</span>`}
      ${removeAttr ? `<ds-button variant="ghost" size="xs" icon-only class="ux-agent-clip-item__del" ${removeAttr}="${idx}" aria-label="Remove ${esc(clip.name)}" title="Remove">${ICON_CLOSE_SM}</ds-button>` : ''}
    </div>
  `;

  const makeBlankQuestionAnswer = (q = null) => ({
    selectedIdx: null,
    selectedIndices: [],
    customText: q?.initialValue != null ? String(q.initialValue) : '',
    timeStart: '',
    timeEnd: '',
    clips: [],
    skipped: false,
    error: '',
    okHint: '',
  });

  const formatQpopPlayheadTime = () => {
    const ph = bridge.getVideoPlayheadState?.();
    const rawSec = Number.isFinite(ph?.masterSec) ? ph.masterSec : 15.0;
    const clamped = Math.max(0, Math.min(30, rawSec));
    const mins = Math.floor(clamped / 60);
    const secs = (clamped % 60).toFixed(1).padStart(4, '0');
    return `${String(mins).padStart(2, '0')}:${secs}`;
  };

  const syncQpopRangeCustomText = (ans) => {
    if (!ans) return;
    const s = String(ans.timeStart || '').trim();
    const e = String(ans.timeEnd || '').trim();
    ans.customText = s && e ? `${s}–${e}` : (s || e);
  };

  const isQuestionAnswered = (q, a) => {
    if (!a) return false;
    const opts = Array.isArray(q?.options) ? q.options : [];
    if (q?.mode === 'clips') return Array.isArray(a.clips) && a.clips.length > 0;
    if (q?.mode === 'input' || q?.mode === 'timestamp-range') return Boolean((a.customText || '').trim());
    if (q?.multi) {
      const hasMulti = Array.isArray(a.selectedIndices) && a.selectedIndices.some((i) => Boolean(opts[i]));
      return hasMulti || (q.mode === 'options-or-input' && Boolean((a.customText || '').trim()));
    }
    if (q?.mode === 'options') return typeof a.selectedIdx === 'number' && Boolean(opts[a.selectedIdx]);
    return (typeof a.selectedIdx === 'number' && Boolean(opts[a.selectedIdx]))
      || Boolean((a.customText || '').trim());
  };

  const syncExpandedFollowUps = (aq) => {
    if (!aq) return;
    const baseQ = aq.baseQuestions?.[0] || aq.prompt?.questions?.[0];
    if (!baseQ || typeof baseQ.expandFollowUps !== 'function') return;
    aq.answerCache = aq.answerCache || {};
    (aq.prompt.questions || []).slice(1).forEach((oldQ, i) => {
      if (oldQ?.answerKey && aq.answers[i + 1]) {
        aq.answerCache[oldQ.answerKey] = aq.answers[i + 1];
      }
    });
    const sel = Array.isArray(aq.answers[0]?.selectedIndices) ? aq.answers[0].selectedIndices : [];
    const followUps = baseQ.expandFollowUps(sel) || [];
    aq.prompt.questions = [baseQ, ...followUps];
    aq.answers = [
      aq.answers[0],
      ...followUps.map((fq) => aq.answerCache[fq.answerKey] || makeBlankQuestionAnswer(fq)),
    ];
    const popEl = bridge.agentQuestionPopoverEl;
    if (!popEl) return;
    const total = aq.prompt.questions.length;
    const idx = aq.currentIdx || 0;
    const isLast = idx >= total - 1;
    const pagerEl = popEl.querySelector('[data-qpop-pager]');
    const pagerTextEl = popEl.querySelector('[data-qpop-pager-text]');
    const nextBtnEl = popEl.querySelector('[data-qpop-next]');
    const submitBtnEl = popEl.querySelector('[data-qpop-submit]');
    if (pagerEl) pagerEl.hidden = total <= 1;
    if (pagerTextEl) pagerTextEl.textContent = `${idx + 1} / ${total}`;
    if (nextBtnEl) nextBtnEl.disabled = isLast;
    if (submitBtnEl) {
      submitBtnEl.innerHTML = `<span>${isLast ? 'Submit' : 'Next'}</span>${isLast ? ICON_RETURN_SM : ICON_ARROW_RIGHT}`;
    }
  };

  const runQuestionStepValidation = (aq, idx) => {
    if (!aq) return true;
    const ans = aq.answers[idx];
    if (ans) {
      ans.error = '';
      ans.okHint = '';
    }
    const popEl = bridge.agentQuestionPopoverEl;
    if (popEl && idx === aq.currentIdx) {
      const errEl = popEl.querySelector('[data-qpop-error]');
      const okEl = popEl.querySelector('[data-qpop-ok]');
      if (errEl) errEl.textContent = '';
      if (okEl) okEl.textContent = '';
    }
    return true;
  };

  const syncQuestionSubmitState = (aq) => {
    const popEl = bridge.agentQuestionPopoverEl;
    if (!popEl || !aq) return;
    const submitBtn = popEl.querySelector('[data-qpop-submit]');
    if (submitBtn) submitBtn.disabled = false;
  };

  const handleQuestionUploadFiles = (files) => {
    const aq = activeAgentQuestion;
    if (!aq || !files?.length) return;
    const ans = aq.answers[aq.currentIdx];
    if (!ans) return;
    ans.clips = Array.isArray(ans.clips) ? [...ans.clips] : [];
    let firstErr = '';
    Array.from(files).forEach((f) => {
      const check = ctx.fn.validateVideoUploadFile(f);
      if (!check.ok) {
        if (!firstErr) firstErr = check.error;
        return;
      }
      const clipObj = ctx.fn.assignClipSlotFromFile(check, ans.clips);
      const existingSlotIdx = ans.clips.findIndex((x) => x.slot === clipObj.slot);
      if (existingSlotIdx >= 0) ans.clips[existingSlotIdx] = clipObj;
      else ans.clips.push(clipObj);
    });
    ans.clips.sort((a, b) => a.slot - b.slot);
    ans.skipped = false;
    ans.error = firstErr;
    renderAgentQuestionPopover();
    if (firstErr) {
      const errEl = bridge.agentQuestionPopoverEl?.querySelector('[data-qpop-error]');
      if (errEl) errEl.textContent = firstErr;
    }
  };

  const handleQuestionReportFile = (file) => {
    const aq = activeAgentQuestion;
    if (!aq || !file) return;
    const ans = aq.answers[aq.currentIdx];
    if (!ans) return;
    const check = validateFieldReportFile(file);
    const sizeKb = Math.max(1, Math.round((Number(file.size) || 1024 * 640) / 1024));
    const fileName = file.name || 'Field_Report.pdf';
    ans.fieldReport = {
      fileName,
      fileType: check.fileType || 'pdf',
      sizeKb,
      status: check.valid ? 'ready' : 'error',
      uploadedAt: nowStamp(),
      errorMessage: check.error || '',
      excerpts: check.valid ? buildDefaultExcerptsFromReport(fileName) : [],
    };
    ans.skipped = false;
    ans.error = '';
    renderAgentQuestionPopover();
  };

  const renderAgentQuestionPopover = () => {
    const el = bridge.agentQuestionPopoverEl;
    const aq = activeAgentQuestion;
    if (!el || !aq || !aq.prompt?.questions?.length) {
      if (el) el.hidden = true;
      return;
    }
    const qs = aq.prompt.questions;
    const total = qs.length;
    const idx = Math.max(0, Math.min(total - 1, aq.currentIdx || 0));
    aq.currentIdx = idx;
    const q = resolveQuestionDef(qs[idx], aq.answers);
    const mode = q.mode;
    const ans = aq.answers[idx] || { selectedIdx: null, customText: '', clips: [], skipped: false, error: '', okHint: '' };
    const opts = Array.isArray(q.options) ? q.options : [];
    const customNum = opts.length + 1;
    const isCustomSelected = ans.selectedIdx === 'custom' && Boolean((ans.customText || '').trim());
    const hasCurrentAnswer = isQuestionAnswered(q, ans);
    const isLast = idx >= total - 1;
    const hasAnyAnswer = qs.some((rawQ, i) => isQuestionAnswered(resolveQuestionDef(rawQ, aq.answers), aq.answers[i]));
    const canProceed = true;

    el.dataset.collapsed = String(Boolean(aq.collapsed));
    el.hidden = false;
    el.innerHTML = `
      <div class="ux-agent-qpop__head">
        <span class="ux-agent-qpop__qicon" aria-hidden="true">${ICON_Q_CIRCLE_SM}</span>
        <h4 class="ux-agent-qpop__title">${esc(q.text)}</h4>
        <div class="ux-agent-qpop__head-btns">
          <ds-button variant="ghost" size="xs" icon-only class="ux-agent-qpop__hbtn" data-qpop-collapse aria-expanded="${!aq.collapsed}" aria-label="${aq.collapsed ? 'Expand question' : 'Collapse question'}" title="${aq.collapsed ? 'Expand' : 'Collapse'}">${ICON_CHEVRON_DOWN_SM}</ds-button>
          <ds-button variant="ghost" size="xs" icon-only class="ux-agent-qpop__hbtn" data-qpop-close aria-label="Dismiss question" title="Dismiss">${ICON_CLOSE_SM}</ds-button>
        </div>
      </div>
      <div class="ux-agent-qpop__body">
        ${mode === 'clips' ? `
          <div class="ux-agent-qpop__upload-zone" data-qpop-upload-zone role="button" tabindex="0" aria-label="Upload camera video files">
            <span class="ux-agent-qpop__upload-title">${ICON_FILE_VIDEO}<span>Upload camera clips</span></span>
            <span class="ux-agent-qpop__upload-sub">.mp4, .mov, .avi, .mkv · max 200MB</span>
            <input type="file" data-qpop-file-input multiple hidden />
          </div>
          ${(ans.clips || []).length ? `
            <div class="ux-agent-qpop__file-list">
              ${ans.clips.map((cl, cIdx) => renderAgentClipItemHtml(cl, { removeAttr: 'data-qpop-clip-del', slotAttr: 'data-qpop-clip-slot', idx: cIdx })).join('')}
            </div>
          ` : ''}
          <div class="ux-agent-qpop__upload-zone" data-qpop-report-zone role="button" tabindex="0" aria-label="Upload field report file">
            <span class="ux-agent-qpop__upload-title">${ICON_FIELD_REPORT}<span>${ans.fieldReport ? 'Replace field report' : 'Upload field report'}</span></span>
            <span class="ux-agent-qpop__upload-sub">.pdf, .docx · optional if video attached</span>
            <input type="file" data-qpop-report-input hidden />
          </div>
          ${ans.fieldReport ? `
            <div class="ux-agent-qpop__file-list">
              <div class="ux-agent-clip-item">
                <span class="ux-agent-clip-item__icon" aria-hidden="true">${ICON_FIELD_REPORT}</span>
                <div class="ux-agent-clip-item__info">
                  <div class="ux-agent-clip-item__name">${esc(ans.fieldReport.fileName)}</div>
                </div>
                <ds-badge pill tone="${ans.fieldReport.status === 'ready' ? 'green' : 'red'}">${ans.fieldReport.status === 'ready' ? 'Ready' : 'Read failed'}</ds-badge>
                <button type="button" class="ux-agent-clip-item__del" data-qpop-report-del aria-label="Remove ${esc(ans.fieldReport.fileName)}" title="Remove">${ICON_CLOSE_SM}</button>
              </div>
            </div>
          ` : ''}
          ${q.hint ? `<div class="ux-agent-qpop__hint">${esc(q.hint)}</div>` : ''}
        ` : ''}
        ${mode !== 'input' && mode !== 'timestamp-range' && mode !== 'clips' && opts.length ? `
          <div class="ux-agent-qpop__opts ds-scrollbar">
            ${q.multi ? opts.map((opt, oIdx) => {
              const isChecked = Array.isArray(ans.selectedIndices) && ans.selectedIndices.includes(oIdx);
              return `
                <div class="ux-agent-qpop__opt ux-agent-qpop__opt--multi" data-qpop-multi-opt="${oIdx}" data-selected="${isChecked}">
                  <ds-checkbox data-qpop-check="${oIdx}" ${isChecked ? 'checked' : ''}>
                    <span class="ux-agent-qpop__opt-label">${esc(opt.label)}</span>
                  </ds-checkbox>
                </div>
              `;
            }).join('') : opts.map((opt, oIdx) => `
              <button type="button" class="ux-agent-qpop__opt" data-qpop-opt="${oIdx}" data-selected="${ans.selectedIdx === oIdx}">
                <span class="ux-agent-qpop__num">${oIdx + 1}</span>
                <span>${esc(opt.label)}</span>
              </button>
            `).join('')}
          </div>
        ` : ''}
        ${mode === 'timestamp-range' ? `
          <div class="ux-agent-qpop__range-row">
            <div class="ux-agent-qpop__field ux-agent-qpop__field--time">
              <ds-input type="text" class="ux-agent-qpop__input ux-num" data-qpop-time-start value="${esc(ans.timeStart || '')}" placeholder="Start" aria-label="Start timestamp"></ds-input>
              <button type="button" class="ux-agent-qpop__capture-btn" data-qpop-capture-time="start" aria-label="Capture current video timestamp for start" title="Capture current video timestamp">${ICON_CAPTURE_TIME_SM}</button>
            </div>
            <span class="ux-agent-qpop__range-sep" aria-hidden="true">to</span>
            <div class="ux-agent-qpop__field ux-agent-qpop__field--time">
              <ds-input type="text" class="ux-agent-qpop__input ux-num" data-qpop-time-end value="${esc(ans.timeEnd || '')}" placeholder="End (optional)" aria-label="End timestamp (optional)"></ds-input>
              <button type="button" class="ux-agent-qpop__capture-btn" data-qpop-capture-time="end" aria-label="Capture current video timestamp for end" title="Capture current video timestamp">${ICON_CAPTURE_TIME_SM}</button>
            </div>
          </div>
          ${q.hint ? `<div class="ux-agent-qpop__hint">${esc(q.hint)}</div>` : ''}
        ` : (mode === 'input' ? `
          <div class="ux-agent-qpop__field">
            <ds-input type="text" class="ux-agent-qpop__input" data-qpop-custom value="${esc(ans.customText || '')}" placeholder="${esc(q.placeholder || 'Enter value...')}" aria-label="${esc(q.text)}"></ds-input>
          </div>
          ${q.hint ? `<div class="ux-agent-qpop__hint">${esc(q.hint)}</div>` : ''}
        ` : (mode === 'options-or-input' ? `
          <div class="ux-agent-qpop__custom" data-qpop-custom-wrap data-selected="${isCustomSelected}">
            <span class="ux-agent-qpop__num">${customNum}</span>
            <ds-input type="text" class="ux-agent-qpop__input" data-qpop-custom value="${esc(ans.customText || '')}" placeholder="${esc(q.placeholder || 'Type your own answer...')}" aria-label="${esc(q.placeholder || 'Type your own answer')}"></ds-input>
          </div>
          ${q.hint ? `<div class="ux-agent-qpop__hint">${esc(q.hint)}</div>` : ''}
        ` : (mode !== 'clips' && q.hint ? `<div class="ux-agent-qpop__hint">${esc(q.hint)}</div>` : '')))}
        <div class="ux-agent-qpop__ok" data-qpop-ok>${(!ans.error && ans.okHint) ? esc(ans.okHint) : ''}</div>
        <div class="ux-agent-qpop__error" data-qpop-error role="alert">${esc(ans.error || '')}</div>
        <div class="ux-agent-qpop__foot">
          <span class="ux-agent-qpop__pager" data-qpop-pager${total > 1 ? '' : ' hidden'}>
            <ds-button variant="ghost" size="xs" icon-only class="ux-agent-qpop__hbtn" data-qpop-prev aria-label="Previous question"${idx === 0 ? ' disabled' : ''}>${ICON_CHEVRON_LEFT_SM}</ds-button>
            <span data-qpop-pager-text>${idx + 1} / ${total}</span>
            <ds-button variant="ghost" size="xs" icon-only class="ux-agent-qpop__hbtn" data-qpop-next aria-label="Next question"${isLast ? ' disabled' : ''}>${ICON_ARROW_RIGHT}</ds-button>
          </span>
          <div class="ux-agent-qpop__foot-actions">
            ${q.optional ? '<ds-button variant="ghost" size="sm" data-qpop-skip>Skip</ds-button>' : ''}
            <ds-button variant="primary" size="sm" pill class="ux-agent-qpop__submit" data-qpop-submit${canProceed ? '' : ' disabled'}>
              <span>${isLast ? 'Submit' : 'Next'}</span>
              ${isLast ? ICON_RETURN_SM : ICON_ARROW_RIGHT}
            </ds-button>
          </div>
        </div>
      </div>
    `;
    if ((mode === 'input' || mode === 'timestamp-range') && !aq.collapsed) {
      const inp = el.querySelector(mode === 'timestamp-range' ? '[data-qpop-time-start]' : '[data-qpop-custom]');
      if (inp) {
        inp.updateComplete?.then(() => {
          const inner = inp.shadowRoot?.querySelector('input');
          (inner || inp).focus({ preventScroll: true });
          const len = String(inp.value || '').length;
          try { (inner || inp).setSelectionRange(len, len); } catch {}
        });
      }
    }
  };

  const openAgentQuestionPopover = (sess, msg, questionPrompt) => {
    if (!sess || !questionPrompt?.questions?.length || !bridge.agentQuestionPopoverEl) return;
    ctx.fn.dismissPendingCardDock?.();
    activeAgentQuestion = {
      sessId: sess.id,
      msgId: msg?.id || null,
      prompt: { ...questionPrompt, questions: [...questionPrompt.questions] },
      baseQuestions: [...questionPrompt.questions],
      answerCache: {},
      currentIdx: 0,
      collapsed: false,
      answers: questionPrompt.questions.map((q) => makeBlankQuestionAnswer(q)),
    };
    renderAgentQuestionPopover();
    ctx.fn.scrollAgentToBottom();
  };

  const submitAgentQuestionPopover = () => {
    const aq = activeAgentQuestion;
    if (!aq) return;
    const sess = (store.agentSessions || []).find((s) => s.id === aq.sessId);
    const qs = aq.prompt.questions || [];
    let uploadedClipsPayload = null;
    let uploadedReportPayload = null;
    const qaItems = qs.map((rawQ, i) => {
      const q = resolveQuestionDef(rawQ, aq.answers);
      const a = aq.answers[i] || {};
      const opts = q.options || [];
      if (q.mode === 'clips' && ((Array.isArray(a.clips) && a.clips.length) || a.fieldReport)) {
        const hasClips = Array.isArray(a.clips) && a.clips.length > 0;
        if (hasClips) uploadedClipsPayload = a.clips.map((x) => ({ ...x }));
        if (a.fieldReport) uploadedReportPayload = { ...a.fieldReport };
        const labelParts = [];
        const valParts = [];
        if (hasClips) {
          labelParts.push(`${a.clips.length} clip${a.clips.length === 1 ? '' : 's'} (${a.clips.map((x) => x.name).join(', ')})`);
          valParts.push(a.clips.map((x) => x.label).join(', '));
        }
        if (a.fieldReport) {
          labelParts.push(`Field report (${a.fieldReport.fileName})`);
          valParts.push(a.fieldReport.fileName);
        }
        return {
          text: q.text,
          shortLabel: q.shortLabel || q.text,
          answerLabel: labelParts.join(' · '),
          value: valParts.join(', '),
          omitFromPrompt: Boolean(q.omitFromPrompt),
          skipped: false,
        };
      }
      if (q.mode !== 'input' && q.mode !== 'timestamp-range' && q.mode !== 'clips' && q.multi) {
        const indices = Array.isArray(a.selectedIndices) ? a.selectedIndices : [];
        const selOpts = indices.map((idx) => opts[idx]).filter(Boolean);
        if (selOpts.length) {
          return {
            text: q.text,
            shortLabel: q.shortLabel || q.text,
            answerLabel: selOpts.map((o) => o.label).join(', '),
            value: selOpts.map((o) => o.value || o.label).join('; '),
            omitFromPrompt: Boolean(q.omitFromPrompt),
            skipped: false,
          };
        }
      }
      if (q.mode !== 'input' && q.mode !== 'timestamp-range' && q.mode !== 'clips' && typeof a.selectedIdx === 'number' && opts[a.selectedIdx]) {
        const opt = opts[a.selectedIdx];
        return {
          text: q.text,
          shortLabel: q.shortLabel || q.text,
          answerLabel: opt.label,
          value: opt.value || opt.label,
          action: opt.action,
          caseId: opt.caseId,
          omitFromPrompt: Boolean(q.omitFromPrompt),
          skipped: false,
        };
      }
      const typed = (a.customText || '').trim();
      if (typed && (q.mode === 'input' || q.mode === 'timestamp-range' || a.selectedIdx === 'custom')) {
        return {
          text: q.text,
          shortLabel: q.shortLabel || q.text,
          answerLabel: typed,
          value: `${q.valuePrefix || ''}${typed}`,
          omitFromPrompt: Boolean(q.omitFromPrompt),
          skipped: false,
        };
      }
      return { text: q.text, shortLabel: q.shortLabel || q.text, answerLabel: 'Skipped', value: '', omitFromPrompt: Boolean(q.omitFromPrompt), skipped: true };
    });

    if (aq.prompt.step1CaseId) {
      const target = getCase(aq.prompt.step1CaseId);
      const answers = Object.fromEntries(qs.slice(0, -1).map((q, i) => [q.id, qaItems[i]?.value || '']).filter(([, value]) => value));
      const confirmed = qaItems.at(-1)?.value === 'yes';
      dismissAgentQuestion();
      if (!sess) return;
      const qaMsg = { id: ctx.fn.makeAgentMsgId(), role: 'qa-summary', questions: qaItems };
      sess.messages.push(qaMsg);
      const started = confirmed && target && !target.isClosed && !ctx.fn.runningStepState?.[1]
        && ctx.fn.runStep1Clarifications?.(target, answers);
      const echoMsg = { id: ctx.fn.makeAgentMsgId(), role: 'assistant', text: '', versions: [], activeVersionIdx: 0 };
      sess.messages.push(echoMsg);
      sess.updatedAt = Date.now();
      if (bridge.agentMessages && !bridge.agentMessages.hidden) {
        bridge.agentMessages.appendChild(ctx.fn.renderQaSummaryTurnEl(qaMsg, { enter: !ctx.fn.isAgentReducedMotion() }));
      }
      ctx.fn.startAgentStreamTurn({
        sess, msg: echoMsg,
        replyObj: { text: started ? 'Re-analysis started.' : confirmed ? 'Re-analysis is unavailable.' : 'Kept without re-analysis.' },
        meta: ctx.fn.buildAgentStreamMeta('__confirm', store.activeNav || 'home', target, null, { fast: true, omitThought: true }),
        fast: true, qaSummaryMsgId: qaMsg.id,
      });
      return;
    }
    dismissAgentQuestion();
    const answered = qaItems.filter((x) => !x.skipped && (x.value || x.action));
    if (!answered.length || !sess) return;

    const qaMsg = {
      id: ctx.fn.makeAgentMsgId(),
      role: 'qa-summary',
      questions: qaItems,
    };
    sess.messages.push(qaMsg);
    sess.updatedAt = Date.now();
    if (bridge.agentMessages && !bridge.agentMessages.hidden) {
      bridge.agentMessages.appendChild(ctx.fn.renderQaSummaryTurnEl(qaMsg, { enter: !ctx.fn.isAgentReducedMotion() }));
      ctx.fn.scrollAgentToBottom();
    }

    const firstAction = answered.find((x) => x.action);
    if (firstAction?.action === 'rerun-step1') {
      const target = getCase(firstAction.caseId);
      if (target && !target.isClosed) {
        if (store.activeNav !== 'case-detail' || store.activeCaseId !== target.id) {
          ctx.fn.openCaseWorkbench(target.id, false);
        }
        ctx.fn.selectStep(1);
        ctx.fn.renderStep1(target, true);
        const echoMsg = { id: ctx.fn.makeAgentMsgId(), role: 'assistant', text: '', versions: [], activeVersionIdx: 0 };
        sess.messages.push(echoMsg);
        sess.updatedAt = Date.now();
        ctx.fn.startAgentStreamTurn({
          sess,
          msg: echoMsg,
          replyObj: { text: `Re-running analysis for ${target.id}.` },
          meta: ctx.fn.buildAgentStreamMeta('__confirm', store.activeNav || 'home', target, null, { fast: true, omitThought: true }),
          fast: true,
          qaSummaryMsgId: qaMsg.id,
        });
      }
      return;
    }
    if (firstAction?.action === 'dismiss-rerun') {
      const echoMsg = { id: ctx.fn.makeAgentMsgId(), role: 'assistant', text: '', versions: [], activeVersionIdx: 0 };
      sess.messages.push(echoMsg);
      sess.updatedAt = Date.now();
      ctx.fn.startAgentStreamTurn({
        sess,
        msg: echoMsg,
        replyObj: { text: 'Kept without re-running.' },
        meta: ctx.fn.buildAgentStreamMeta('__confirm', store.activeNav || 'home', getCase(), null, { fast: true, omitThought: true }),
        fast: true,
        qaSummaryMsgId: qaMsg.id,
      });
      return;
    }

    if (uploadedClipsPayload?.length) {
      store.agentSubmittedUploadClips = uploadedClipsPayload;
    }
    if (uploadedReportPayload) {
      store.agentSubmittedFieldReport = uploadedReportPayload;
    }
    const combinedPrompt = answered.filter((x) => !x.omitFromPrompt).map((x) => x.value).filter(Boolean).join('; ');
    if (combinedPrompt) {
      ctx.fn.appendCustomAgentMsg(combinedPrompt, getCase(), { skipUserBubble: true, qaSummaryMsgId: qaMsg.id });
    }
  };

  bridge.agentQuestionPopoverEl?.addEventListener('click', (e) => {
    const aq = activeAgentQuestion;
    if (!aq) return;
    if (e.target.closest('[data-qpop-close]')) {
      dismissAgentQuestion();
      return;
    }
    if (e.target.closest('[data-qpop-collapse]')) {
      aq.collapsed = !aq.collapsed;
      renderAgentQuestionPopover();
      return;
    }
    if (e.target.closest('[data-qpop-prev]')) {
      aq.currentIdx = Math.max(0, aq.currentIdx - 1);
      renderAgentQuestionPopover();
      return;
    }
    const clipDelBtn = e.target.closest('[data-qpop-clip-del]');
    if (clipDelBtn) {
      const cIdx = Number(clipDelBtn.dataset.qpopClipDel);
      const ans = aq.answers[aq.currentIdx];
      if (ans && Array.isArray(ans.clips)) {
        ans.clips.splice(cIdx, 1);
        ans.error = '';
      }
      renderAgentQuestionPopover();
      return;
    }
    const reportDelBtn = e.target.closest('[data-qpop-report-del]');
    if (reportDelBtn) {
      const ans = aq.answers[aq.currentIdx];
      if (ans) {
        ans.fieldReport = null;
        ans.error = '';
      }
      renderAgentQuestionPopover();
      return;
    }
    const reportZone = e.target.closest('[data-qpop-report-zone]');
    if (reportZone && !e.target.closest('[data-qpop-report-input]')) {
      reportZone.querySelector('[data-qpop-report-input]')?.click();
      return;
    }
    const uploadZone = e.target.closest('[data-qpop-upload-zone]');
    if (uploadZone && !e.target.closest('[data-qpop-file-input]')) {
      uploadZone.querySelector('[data-qpop-file-input]')?.click();
      return;
    }
    if (e.target.closest('[data-qpop-next]')) {
      if (!runQuestionStepValidation(aq, aq.currentIdx, { showError: true })) return;
      aq.currentIdx = Math.min(aq.prompt.questions.length - 1, aq.currentIdx + 1);
      renderAgentQuestionPopover();
      return;
    }
    const optBtn = e.target.closest('[data-qpop-opt]');
    if (optBtn) {
      const oIdx = Number(optBtn.dataset.qpopOpt);
      const ans = aq.answers[aq.currentIdx];
      if (ans) {
        ans.selectedIdx = oIdx;
        ans.skipped = false;
        ans.error = '';
      }
      (aq.prompt.questions || []).forEach((rq, rIdx) => {
        if (rq?.dependsOn === aq.currentIdx && aq.answers[rIdx]) {
          aq.answers[rIdx] = makeBlankQuestionAnswer();
        }
      });
      renderAgentQuestionPopover();
      return;
    }
    const captureBtn = e.target.closest('[data-qpop-capture-time]');
    if (captureBtn) {
      const which = captureBtn.dataset.qpopCaptureTime;
      const ans = aq.answers[aq.currentIdx];
      if (ans) {
        const snapped = formatQpopPlayheadTime();
        if (which === 'end') ans.timeEnd = snapped;
        else ans.timeStart = snapped;
        syncQpopRangeCustomText(ans);
        ans.skipped = false;
        const popEl = bridge.agentQuestionPopoverEl;
        const targetInp = popEl?.querySelector(which === 'end' ? '[data-qpop-time-end]' : '[data-qpop-time-start]');
        if (targetInp) {
          targetInp.value = snapped;
          targetInp.focus({ preventScroll: true });
        }
        const fieldEl = captureBtn.closest('.ux-agent-qpop__field--time');
        if (captureBtn._uxCapTimer) clearTimeout(captureBtn._uxCapTimer);
        if (fieldEl) {
          delete fieldEl.dataset.captured;
          void fieldEl.offsetWidth;
          fieldEl.dataset.captured = 'true';
        }
        delete captureBtn.dataset.captured;
        void captureBtn.offsetWidth;
        captureBtn.dataset.captured = 'true';
        captureBtn.innerHTML = ICON_CAPTURE_CHECK_SM;
        captureBtn._uxCapTimer = window.setTimeout(() => {
          captureBtn._uxCapTimer = 0;
          if (fieldEl?.isConnected) delete fieldEl.dataset.captured;
          if (captureBtn.isConnected) {
            delete captureBtn.dataset.captured;
            captureBtn.innerHTML = ICON_CAPTURE_TIME_SM;
          }
        }, 650);
        runQuestionStepValidation(aq, aq.currentIdx, { showError: false });
        syncQuestionSubmitState(aq);
      }
      return;
    }
    if (e.target.closest('[data-qpop-skip]')) {
      const ans = aq.answers[aq.currentIdx];
      if (ans) {
        ans.selectedIdx = null;
        ans.customText = '';
        ans.timeStart = '';
        ans.timeEnd = '';
        ans.clips = [];
        ans.error = '';
        ans.skipped = true;
      }
      if (aq.currentIdx < aq.prompt.questions.length - 1) {
        aq.currentIdx += 1;
        renderAgentQuestionPopover();
      } else {
        submitAgentQuestionPopover();
      }
      return;
    }
    if (e.target.closest('[data-qpop-submit]')) {
      if (!runQuestionStepValidation(aq, aq.currentIdx, { showError: true })) return;
      if (aq.currentIdx < aq.prompt.questions.length - 1) {
        aq.currentIdx += 1;
        renderAgentQuestionPopover();
      } else {
        submitAgentQuestionPopover();
      }
    }
  });

  bridge.agentQuestionPopoverEl?.addEventListener('change', (e) => {
    const chk = e.target.closest?.('[data-qpop-check]');
    if (chk && activeAgentQuestion) {
      const aq = activeAgentQuestion;
      const qs = aq.prompt?.questions || [];
      const q = resolveQuestionDef(qs[aq.currentIdx], aq.answers);
      const ans = aq.answers[aq.currentIdx];
      const oIdx = Number(chk.dataset.qpopCheck);
      if (ans && Number.isFinite(oIdx)) {
        const cur = new Set(Array.isArray(ans.selectedIndices) ? ans.selectedIndices : []);
        if (chk.checked) cur.add(oIdx);
        else cur.delete(oIdx);
        ans.selectedIndices = Array.from(cur).sort((a, b) => a - b);
        ans.skipped = false;
        ans.error = '';
        const labelEl = chk.closest('[data-qpop-multi-opt]');
        if (labelEl) labelEl.dataset.selected = String(chk.checked);
        if (typeof q.expandFollowUps === 'function') syncExpandedFollowUps(aq);
        const errEl = bridge.agentQuestionPopoverEl?.querySelector('[data-qpop-error]');
        if (errEl) errEl.textContent = '';
        syncQuestionSubmitState(aq);
      }
      return;
    }
    const slotSel = e.target.closest?.('[data-qpop-clip-slot]');
    if (slotSel && activeAgentQuestion) {
      const cIdx = Number(slotSel.dataset.qpopClipSlot);
      const ans = activeAgentQuestion.answers[activeAgentQuestion.currentIdx];
      if (ans && Array.isArray(ans.clips) && ans.clips[cIdx]) {
        reassignClipSlot(ans.clips, cIdx, Number(slotSel.value));
        ans.clips.sort((a, b) => a.slot - b.slot);
        renderAgentQuestionPopover();
      }
      return;
    }
    const reportInp = e.target.closest?.('[data-qpop-report-input]');
    if (reportInp && activeAgentQuestion) {
      handleQuestionReportFile(reportInp.files?.[0]);
      reportInp.value = '';
      return;
    }
    const fileInp = e.target.closest?.('[data-qpop-file-input]');
    if (!fileInp || !activeAgentQuestion) return;
    handleQuestionUploadFiles(fileInp.files);
  });

  bridge.agentQuestionPopoverEl?.addEventListener('dragover', (e) => {
    const zone = e.target.closest?.('[data-qpop-upload-zone]');
    if (!zone) return;
    e.preventDefault();
    zone.dataset.dragover = 'true';
  });

  bridge.agentQuestionPopoverEl?.addEventListener('dragleave', (e) => {
    const zone = e.target.closest?.('[data-qpop-upload-zone]');
    if (!zone || zone.contains(e.relatedTarget)) return;
    delete zone.dataset.dragover;
  });

  bridge.agentQuestionPopoverEl?.addEventListener('drop', (e) => {
    const zone = e.target.closest?.('[data-qpop-upload-zone]');
    if (!zone) return;
    e.preventDefault();
    delete zone.dataset.dragover;
    handleQuestionUploadFiles(e.dataTransfer?.files);
  });

  bridge.agentQuestionPopoverEl?.addEventListener('ds-input', (e) => {
    const timeStartEl = e.target.closest?.('[data-qpop-time-start]');
    const timeEndEl = e.target.closest?.('[data-qpop-time-end]');
    if ((timeStartEl || timeEndEl) && activeAgentQuestion) {
      const aq = activeAgentQuestion;
      const ans = aq.answers[aq.currentIdx];
      if (!ans) return;
      if (timeStartEl) ans.timeStart = timeStartEl.value;
      if (timeEndEl) ans.timeEnd = timeEndEl.value;
      syncQpopRangeCustomText(ans);
      ans.skipped = false;
      runQuestionStepValidation(aq, aq.currentIdx, { showError: Boolean(ans.error) });
      syncQuestionSubmitState(aq);
      return;
    }
    const inputEl = e.target.closest?.('[data-qpop-custom]');
    if (!inputEl || !activeAgentQuestion) return;
    const aq = activeAgentQuestion;
    const ans = aq.answers[aq.currentIdx];
    if (!ans) return;
    ans.customText = inputEl.value;
    ans.selectedIdx = inputEl.value ? 'custom' : null;
    ans.skipped = false;
    const popEl = bridge.agentQuestionPopoverEl;
    popEl.querySelectorAll('[data-qpop-opt]').forEach((b) => { b.dataset.selected = 'false'; });
    const wrap = popEl.querySelector('[data-qpop-custom-wrap]');
    if (wrap) wrap.dataset.selected = String(Boolean(inputEl.value.trim()));
    const shouldShowErrNow = Boolean(ans.error) || /^POL-\d{4}-\d{4}$/i.test(inputEl.value.trim());
    runQuestionStepValidation(aq, aq.currentIdx, { showError: shouldShowErrNow });
    syncQuestionSubmitState(aq);
  });

  bridge.agentQuestionPopoverEl?.addEventListener('keydown', (e) => {
    if (!activeAgentQuestion) return;
    const zone = e.target.closest?.('[data-qpop-upload-zone]');
    if (zone && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      zone.querySelector('[data-qpop-file-input]')?.click();
      return;
    }
    if (e.key === 'Enter' && !e.isComposing) {
      const submitBtn = bridge.agentQuestionPopoverEl.querySelector('[data-qpop-submit]');
      if (submitBtn && !submitBtn.disabled) {
        e.preventDefault();
        submitBtn.click();
      }
    }
  });

  ctx.fn.dismissAgentQuestion = dismissAgentQuestion;
  ctx.fn.normalizeReplyQuestionPrompt = normalizeReplyQuestionPrompt;
  ctx.fn.reassignClipSlot = reassignClipSlot;
  ctx.fn.renderAgentClipItemHtml = renderAgentClipItemHtml;
  ctx.fn.openAgentQuestionPopover = openAgentQuestionPopover;
}
