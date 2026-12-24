import { getSelectedChart } from '../../shared/ratio-math.js';
import { clampRatioUnit, esc, renderSplitBarHtml } from '../../shared/formatters.js';
import { SLOT_PRESETS } from '../../data/constants.js';
import {
  ICON_ALERT_TRIANGLE,
  ICON_ARROW_RIGHT,
  ICON_CHEVRON_DOWN_SM,
  ICON_CHEVRON_LEFT_SM,
  ICON_CLOCK_SM,
  ICON_COPY_SM,
  ICON_EDIT_SM,
  ICON_Q_CIRCLE_SM,
  ICON_RETRY_SM,
  ICON_STOP_SM,
  ICON_TOOL_DB_SM,
} from '../../data/icons.js';

export function registerAgentUi(ctx) {
  const { bridge, getCase, store } = ctx;

  const getAgentScreenContextLabel = (navId = store.activeNav || 'home', stepNum = store.activeStep || 1, c = getCase()) => {
    if (navId === 'history') return 'Sharing “History · Activity log”';
    if (navId === 'archived') return 'Sharing “Archived cases”';
    if (navId === 'rule-management') return 'Sharing “Ratio Config”';
    if (navId === 'case-detail' && c?.id) {
      const stepTitles = { 1: 'Accident scenario', 2: 'Validate evidence', 3: 'Negotiation', 4: 'Export' };
      return `Sharing “${stepTitles[stepNum] || 'Case workbench'}”`;
    }
    return 'Sharing “Home · Accident cases”';
  };

  const syncAgentContextBar = () => {
    const bar = bridge.agentContextBarEl;
    if (!bar) return;
    const detached = Boolean(store.agentScopeDetached);
    bar.dataset.detached = String(detached);
    bar.hidden = detached;
    if (!detached && bridge.agentContextLabelEl) {
      bridge.agentContextLabelEl.textContent = getAgentScreenContextLabel(store.activeNav, store.activeStep, getCase());
    }
  };

  bridge.agentContextDismissBtn?.addEventListener('click', () => {
    store.agentScopeDetached = true;
    syncAgentContextBar();
    syncAgentWelcomePrompts(store.activeNav);
  });

  const getContextualAgentConfig = (navId = store.activeNav || 'home', stepNum = store.activeStep || 1, c = getCase()) => {
    if (store.agentScopeDetached) {
      return {
        welcome: [
          ['Create new case', 'Create new case'],
          ['Edit case info', 'Edit case info'],
        ],
      };
    }

    const isDetail = navId === 'case-detail';
    if (!isDetail) {
      if (navId === 'home') {
        return {
          welcome: [
            ['Create new case', 'Create new case'],
            ['Edit case info', 'Edit case info'],
          ],
        };
      }
      return {
        welcome: [
          ['Create new case', 'Create new case'],
        ],
      };
    }

    if (c?.isClosed) {
      return { welcome: [] };
    }

    if (stepNum === 1) {
      if (c?.stage === 'undetermined') {
        return {
          welcome: [
            ['Select scenario', 'Select scenario'],
            ['Edit case info', 'Edit case info'],
          ],
        };
      }
      return {
        welcome: [
          ['Switch scenario', 'Switch scenario'],
          ['Edit case info', 'Edit case info'],
        ],
      };
    }

    if (stepNum === 2) {
      return {
        welcome: [
          ['Add evidence', 'Add evidence'],
          ['Manage evidence', 'Manage evidence'],
          ['Switch scenario', 'Switch scenario'],
        ],
      };
    }

    if (stepNum === 3) {
      const pendingCnt = (c?.factors || []).filter((f) => !f.archivedUnder && f.status === 'negotiating').length;
      const welcome = [];
      if (pendingCnt > 0) welcome.push(['Apply all pending adjustments', 'Apply all pending adjustments']);
      welcome.push(['Add adjustment', 'Add adjustment']);
      return { welcome };
    }

    const welcome = [];
    welcome.push(['Edit case info', 'Edit case info']);
    return { welcome };
  };

  const syncAgentWelcomePrompts = (navId = store.activeNav) => {
    syncAgentContextBar();
    const cfg = getContextualAgentConfig(navId, store.activeStep, getCase());
    const listEl = bridge.agentWelcome?.querySelector('.ds-agent-panel__suggestions');
    if (listEl) {
      listEl.innerHTML = (cfg.welcome || []).map(([prompt, label], idx) => (
        `<button type="button" class="ds-agent-panel__suggestion" data-agent-prompt="${esc(prompt)}"${idx === 0 ? ' data-primary="true"' : ''}>${esc(label)}</button>`
      )).join('');
    }
  };

  const agentHistoryMenuEl = bridge.agentHistoryMenu;

  const agentHistoryBtnEl = bridge.agentHistoryBtn;

  const agentTitleEl = bridge.agentTitleEl;

  const syncAgentHeaderTitle = (title) => {
    if (agentTitleEl) agentTitleEl.textContent = title || 'SMT Case Agent';
  };

  const makeAgentMsgId = () => `amsg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const renderCardDsSelectHtml = ({ selectAttr, value, options, ariaLabel }) => `
    <ds-select ${selectAttr} value="${esc(String(value ?? ''))}" aria-label="${esc(ariaLabel)}">
      ${(options || []).map((opt) => `<option value="${esc(opt.value)}"${String(opt.value) === String(value) ? ' selected' : ''}>${esc(opt.label)}</option>`).join('')}
    </ds-select>
  `;

  const renderCardRowControlHtml = (card, row) => {
    const edit = row.edit;
    if (!edit) return '';
    if (edit.kind === 'text') {
      return `<ds-input type="text" data-card-field="${esc(edit.field)}" value="${esc(edit.rawValue ?? '')}" placeholder="${esc(edit.placeholder || '')}" aria-label="${esc(row.label)}"></ds-input>`;
    }
    if (edit.kind === 'textarea') {
      return `<ds-textarea rows="2" data-card-field="${esc(edit.field)}" value="${esc(edit.rawValue ?? '')}" placeholder="${esc(edit.placeholder || '')}" aria-label="${esc(row.label)}"></ds-textarea>`;
    }
    if (edit.kind === 'select') {
      return renderCardDsSelectHtml({
        selectAttr: `data-card-field-select="${esc(edit.field)}"`,
        value: edit.rawValue,
        options: edit.options || [],
        ariaLabel: row.label,
      });
    }
    if (edit.kind === 'clips') {
      const clips = Array.isArray(card.payload?.clips) ? card.payload.clips : [];
      return `
        <div class="ux-agent-card__file-list" data-card-clip-list>
          ${clips.map((cl, idx) => ctx.fn.renderAgentClipItemHtml(cl, { removeAttr: 'data-card-clip-remove', slotAttr: 'data-card-clip-slot', idx })).join('')}
        </div>
        <div class="ux-agent-card__upload-bar">
          <ds-button variant="secondary" size="sm" data-card-clip-upload-btn>Upload clip</ds-button>
          <input type="file" data-card-clip-file-input multiple hidden />
        </div>
      `;
    }
    if (edit.kind === 'field-report') {
      const report = card.payload?.fieldReport || null;
      const label = report ? `${report.fileName} (${report.status === 'ready' ? 'Ready' : 'Read failed'})` : 'None attached';
      return `
        <div class="ux-agent-card__val" data-card-dyn="fieldReport">${esc(label)}</div>
        <div class="ux-agent-card__upload-bar">
          <ds-button variant="secondary" data-card-report-upload-btn>${report ? 'Replace report' : 'Upload report'}</ds-button>
          ${report ? '<ds-button variant="ghost" data-card-report-remove-btn>Remove</ds-button>' : ''}
          <input type="file" data-card-report-file-input hidden />
        </div>
      `;
    }
    if (edit.kind === 'evidence') {
      const camOptions = SLOT_PRESETS.map((sp) => ({ value: String(sp.slot), label: sp.label }));
      return `
        <div class="ux-agent-card__stack">
          <span class="ux-agent-card__sublabel">Camera source</span>
          ${renderCardDsSelectHtml({
            selectAttr: `data-card-ev-cam-select="${edit.opIdx}"`,
            value: String(edit.cam),
            options: camOptions,
            ariaLabel: 'Camera source',
          })}
          <span class="ux-agent-card__sublabel">Timestamp (moment or range)</span>
          <ds-input type="text" data-card-ev-cue="${edit.opIdx}" value="${esc(edit.cueText || '')}" placeholder="00:11.6 or 00:09.6-00:11.2" aria-label="Timestamp"></ds-input>
          ${edit.showRationale ? `
            <span class="ux-agent-card__sublabel">Description</span>
            <ds-textarea rows="2" data-card-ev-rationale="${edit.opIdx}" value="${esc(edit.supportText || '')}" placeholder="Describe supporting observation..."></ds-textarea>
          ` : ''}
        </div>
      `;
    }
    if (edit.kind === 'modifier-add') {
      return `
        <div class="ux-agent-card__stack">
          <ds-input type="text" data-card-mod-title="${edit.opIdx}" value="${esc(edit.title || '')}" placeholder="Adjustment title..." aria-label="Adjustment title"></ds-input>
          <ds-segmented size="sm" aria-label="Party" data-card-mod-seg="mod-side" data-op-idx="${edit.opIdx}" value="${esc(edit.side || 'counterparty')}">
            <button value="counterparty">Counterparty</button>
            <button value="insured">Insured</button>
          </ds-segmented>
          <ds-segmented size="sm" aria-label="Adjustment percentage" data-card-mod-seg="mod-delta" data-op-idx="${edit.opIdx}" value="${esc(String(edit.delta || 10))}">
            ${[5, 10, 15, 20].map((n) => `<button value="${n}">${n}%</button>`).join('')}
          </ds-segmented>
          <ds-segmented size="sm" aria-label="Target status" data-card-mod-seg="mod-status" data-op-idx="${edit.opIdx}" value="${esc(edit.nextStatus || 'negotiating')}">
            <button value="negotiating">Pending</button>
            <button value="agreed">Applied</button>
          </ds-segmented>
        </div>
      `;
    }
    if (edit.kind === 'modifier-status') {
      return `
        <ds-segmented size="sm" aria-label="Target status" data-card-mod-seg="mod-status" data-op-idx="${edit.opIdx}" value="${esc(edit.nextStatus || 'agreed')}">
          <button value="agreed">Applied</button>
          <button value="negotiating">Pending</button>
          <button value="excluded">Excluded</button>
        </ds-segmented>
      `;
    }
    if (edit.kind === 'ratio') {
      const oppVal = 100 - Math.max(0, Math.min(100, Number(edit.rawValue) || 0));
      return `
        <div class="ux-agent-card__ratio-edit">
          <ds-input type="number" min="0" max="100" step="1" class="ux-agent-card__ratio-input" data-card-field="finalOur" value="${esc(edit.rawValue ?? '')}" aria-label="Insured fault percentage"></ds-input>
          <span class="ux-agent-card__ratio-opp" data-card-dyn="ratio-opp">% : ${oppVal}%</span>
        </div>
      `;
    }
    return '';
  };

  const syncCardRatioBars = (rootEl) => {
    if (!rootEl) return;
    rootEl.querySelectorAll('.ux-agent-card__ratio-track[data-ratio-our]').forEach((el) => {
      const pct = Number(el.dataset.ratioOur);
      if (Number.isFinite(pct)) {
        el.style.setProperty('--ratio-a', String(clampRatioUnit(pct)));
      }
    });
  };

  const renderAgentCardCuesInnerHtml = (card) => (card.cues || []).map((cue, idx) => `
    <button type="button" class="ux-ev-tag" data-agent-preview-cue="${esc(card.id)}" data-cue-idx="${idx}" aria-label="Preview ${esc(cue.label)}">${ICON_CLOCK_SM}<span>${esc(cue.label)}</span></button>
  `).join('');

  const renderAgentCardRowHtml = (card, row, isPending) => {
    const hideRow = row.dynKey === 'override-reason-row' && (isPending ? Boolean(row.hidden) : !card.payload?.isOverride);
    const isEditable = isPending && Boolean(row.edit);
    const dynAttr = row.dynKey ? ` data-card-dyn="${esc(row.dynKey)}"` : '';
    const rowDynAttr = row.dynKey === 'override-reason-row' ? ' data-card-dyn-row="override-reason"' : '';
    if (row.kind === 'ratio-bar') {
      const insPct = row.insuredPct ?? 50;
      const oppPct = row.opponentPct ?? (100 - insPct);
      return `
        <div class="ux-agent-card__field ux-agent-card__field--ratio"${rowDynAttr}${hideRow ? ' hidden' : ''}>
          <div class="ux-agent-card__field-head">
            <span class="ds-label">${esc(row.label)}</span>
            <span class="ux-agent-card__ratio-val ux-num" data-card-dyn="projected-ratio">${esc(row.value)}</span>
          </div>
          <div class="ux-agent-card__ratio-box">
            ${renderSplitBarHtml({
              cls: 'ux-ratio-bar--neutral ux-agent-card__ratio-track',
              ariaLabel: `Projected fault ratio ${row.value}`,
              attrs: `aria-valuenow="${esc(insPct)}" data-card-dyn="projected-ratio-bar" data-ratio-our="${esc(insPct)}"`,
            })}
            <div class="ux-agent-card__ratio-legend ux-num">
              <span class="ux-agent-card__ratio-leg ux-agent-card__ratio-leg--a" data-card-dyn="projected-ratio-insured">Insured ${esc(insPct)}%</span>
              <span class="ux-agent-card__ratio-leg ux-agent-card__ratio-leg--b" data-card-dyn="projected-ratio-opponent">Counterparty ${esc(oppPct)}%</span>
            </div>
          </div>
        </div>
      `;
    }
    if (isEditable) {
      return `
        <div class="ux-agent-card__field" data-editable="true"${rowDynAttr}${hideRow ? ' hidden' : ''}>
          <div class="ux-agent-card__field-head">
            <span class="ds-label">${esc(row.label)}</span>
          </div>
          ${renderCardRowControlHtml(card, row)}
          ${row.errorKey ? `<div class="ux-agent-card__error" data-card-error="${esc(row.errorKey)}">${esc(card.errors?.[row.errorKey] || '')}</div>` : ''}
        </div>
      `;
    }
    return `
      <div class="ux-agent-card__field"${rowDynAttr}${hideRow ? ' hidden' : ''}>
        <div class="ux-agent-card__field-head">
          <span class="ds-label">${esc(row.label)}</span>
        </div>
        <div class="ux-agent-card__value-box">
          <div class="ux-agent-card__val"${dynAttr}>${esc(row.value)}</div>
        </div>
      </div>
    `;
  };

  const renderAgentCardHtml = (card) => {
    if (!card) return '';
    const status = card.status || 'pending';
    const isPending = status === 'pending';
    const isCollapsed = isPending ? false : (card.collapsed !== false);
    const badgeClass = status === 'applied'
      ? 'green'
      : status === 'superseded' || status === 'canceled'
        ? 'default'
        : 'yellow';
    const statusLabel = status === 'applied'
      ? 'Applied'
      : status === 'superseded'
        ? 'Superseded'
        : status === 'canceled'
          ? 'Canceled'
          : 'Unconfirmed';
    const badgeHtml = isPending ? '' : `<ds-badge pill tone="${badgeClass}">${statusLabel}</ds-badge>`;
    const rawRows = card.rows || [];
    const groups = [];
    rawRows.forEach((row) => {
      const gName = row.group || '';
      const prevGroup = groups[groups.length - 1];
      if (!prevGroup || prevGroup.name !== gName) {
        groups.push({ name: gName, rows: [row] });
      } else {
        prevGroup.rows.push(row);
      }
    });
    const rowsHtml = groups.map((g) => {
      const parts = [];
      let metaRun = [];
      const flushMeta = () => {
        if (!metaRun.length) return;
        parts.push(`
          <div class="ux-agent-card__meta-grid">
            ${metaRun.map((mr) => {
              const dynAttr = mr.dynKey ? ` data-card-dyn="${esc(mr.dynKey)}"` : '';
              const fullCls = mr.fullWidth || metaRun.length === 1 ? ' ux-agent-card__meta-item--full' : '';
              return `
                <div class="ux-agent-card__meta-item${fullCls}">
                  <span class="ux-agent-card__meta-label">${esc(mr.label)}</span>
                  <span class="ux-agent-card__meta-val"${dynAttr}>${esc(mr.value)}</span>
                </div>
              `;
            }).join('')}
          </div>
        `);
        metaRun = [];
      };
      g.rows.forEach((row) => {
        const isMetaPlain = !(isPending && row.edit) && row.kind !== 'ratio-bar' && row.dynKey !== 'override-reason-row';
        if (isMetaPlain) {
          metaRun.push(row);
        } else {
          flushMeta();
          parts.push(renderAgentCardRowHtml(card, row, isPending));
        }
      });
      flushMeta();
      const bodyInner = parts.join('');
      if (!g.name) return bodyInner;
      return `
        <div class="ux-agent-card__group">
          <div class="ux-agent-card__group-title">${esc(g.name)}</div>
          ${bodyInner}
        </div>
      `;
    }).join('');
    const cuesInner = renderAgentCardCuesInnerHtml(card);
    const hasCuesSlot = card.uc === 'uc53' && (cuesInner || (card.cues || []).length);
    const cuesHtml = hasCuesSlot ? `<div class="ux-agent-card__cues" data-card-cues>${cuesInner}</div>` : '';
    const headHtml = isPending ? `
      <div class="ux-agent-card__head">
        <span class="ux-agent-qpop__qicon" aria-hidden="true">${ICON_Q_CIRCLE_SM}</span>
        <h4 class="ux-agent-card__title" data-card-title>${esc(card.title || 'Confirmation')}</h4>
        ${badgeHtml}
      </div>
    ` : `
      <button type="button" class="ux-agent-card__head ux-agent-card__head--toggle" data-agent-card-toggle="${esc(card.id)}" aria-expanded="${!isCollapsed}">
        <h4 class="ux-agent-card__title" data-card-title>${esc(card.title || 'Confirmation')}</h4>
        <span class="ux-agent-card__head-aside">
          ${badgeHtml}
          <span class="ux-agent-card__chev" aria-hidden="true">${ICON_CHEVRON_DOWN_SM}</span>
        </span>
      </button>
    `;
    const footHtml = isPending ? `
      <div class="ux-agent-card__foot">
        <ds-button variant="ghost" size="sm" data-agent-card-cancel="${esc(card.id)}">Cancel</ds-button>
        <ds-button variant="primary" size="sm" data-agent-card-confirm="${esc(card.id)}"${card.hasErrors ? ' disabled' : ''}>${esc(card.confirmLabel || 'Confirm')}</ds-button>
      </div>
    ` : '';
    return `
      <div class="ux-agent-card-wrap">
        <div class="ux-agent-card__warn" data-card-warn role="status"${card.warning ? '' : ' hidden'}>
          ${ICON_ALERT_TRIANGLE}
          <span data-card-warn-text>${esc(card.warning || '')}</span>
        </div>
        <div class="ux-agent-card" data-agent-card="${esc(card.id)}" data-status="${esc(status)}" data-collapsed="${isPending ? 'false' : String(isCollapsed)}">
          ${headHtml}
          <div class="ux-agent-card__body">
            ${card.subtitle ? `<p class="ux-agent-card__subtitle" data-card-subtitle>${esc(card.subtitle)}</p>` : ''}
            ${rowsHtml ? `<div class="ux-agent-card__rows">${rowsHtml}</div>` : ''}
            ${cuesHtml}
            ${footHtml}
          </div>
        </div>
      </div>
    `;
  };

  const isAgentReducedMotion = () => Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    || document.documentElement.dataset.reducedMotion === 'true'
  );

  const formatAgentInlineHtml = (raw) => {
    let html = esc(raw || '');
    html = html.replace(/`([^`]+)`/g, '<code class="ux-agent-inline-code">$1</code>');
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong class="ux-agent-strong">$1</strong>');
    html = html.replace(/\b(CASE-\d{4}-\d{3,4}|POL-\d{4}-\d{4}|KNIA-\d{3}|Scenario\s+\d{3}|\d{2}:\d{2}(?:\.\d+)?)\b/g, (m) => `<code class="ux-agent-inline-code">${m}</code>`);
    html = html.replace(/\n/g, '<br>');
    return html;
  };

  ctx.state.activeAgentStream = null;

  ctx.state.agentAutoFollow = true;

  let agentScrollLerpId = 0;

  ctx.state.agentProgrammaticScrollUntil = 0;

  const updateJumpToBottomState = () => {
    const sc = bridge.agentScroll;
    const btn = bridge.agentJumpBottomBtn;
    if (!sc || !btn) return;
    const msgOpen = Boolean(bridge.agentMessages && !bridge.agentMessages.hidden);
    const distFromBottom = sc.scrollHeight - sc.scrollTop - sc.clientHeight;
    const shouldShow = msgOpen && !ctx.state.agentAutoFollow && distFromBottom > 36;
    btn.dataset.visible = String(shouldShow);
    btn.tabIndex = shouldShow ? 0 : -1;
  };

  const scrollAgentToBottom = ({ immediate = false } = {}) => {
    const sc = bridge.agentScroll;
    if (!sc) return;
    ctx.state.agentProgrammaticScrollUntil = performance.now() + 260;
    if (immediate || isAgentReducedMotion()) {
      cancelAnimationFrame(agentScrollLerpId);
      agentScrollLerpId = 0;
      sc.scrollTop = sc.scrollHeight;
      updateJumpToBottomState();
      return;
    }
    if (agentScrollLerpId) return;
    const tick = () => {
      if (!ctx.state.agentAutoFollow || !bridge.agentScroll) {
        agentScrollLerpId = 0;
        return;
      }
      ctx.state.agentProgrammaticScrollUntil = performance.now() + 80;
      const target = Math.max(0, sc.scrollHeight - sc.clientHeight);
      const diff = target - sc.scrollTop;
      if (diff <= 1.2) {
        sc.scrollTop = target;
        agentScrollLerpId = 0;
        updateJumpToBottomState();
        return;
      }
      sc.scrollTop += diff * 0.28;
      agentScrollLerpId = requestAnimationFrame(tick);
    };
    agentScrollLerpId = requestAnimationFrame(tick);
  };

  bridge.agentScroll?.addEventListener('scroll', () => {
    const sc = bridge.agentScroll;
    if (!sc) return;
    const dist = sc.scrollHeight - sc.scrollTop - sc.clientHeight;
    if (dist > 36 && performance.now() > ctx.state.agentProgrammaticScrollUntil) {
      ctx.state.agentAutoFollow = false;
    } else if (dist <= 12) {
      ctx.state.agentAutoFollow = true;
    }
    updateJumpToBottomState();
  }, { passive: true });

  bridge.agentJumpBottomBtn?.addEventListener('click', () => {
    const sc = bridge.agentScroll;
    if (!sc) return;
    ctx.state.agentAutoFollow = true;
    if (isAgentReducedMotion()) {
      sc.scrollTop = sc.scrollHeight;
    } else {
      sc.scrollTo({ top: sc.scrollHeight, behavior: 'smooth' });
    }
    updateJumpToBottomState();
  });

  const setAgentStreamingUi = (streaming) => {
    const btn = bridge.agentSendBtn;
    if (!btn) return;
    btn.dataset.streaming = String(Boolean(streaming));
    btn.setAttribute('aria-label', streaming ? 'Stop response' : 'Send message');
    btn.setAttribute('title', streaming ? 'Stop response (Esc)' : 'Send message');
    bridge.syncAgentComposerState?.();
  };

  const agentOrbRegistry = new Map();

  const cleanupDetachedAgentOrbs = () => {
    agentOrbRegistry.forEach((entry, canvas) => {
      if (!canvas?.isConnected) {
        entry.handle?.destroy?.();
        agentOrbRegistry.delete(canvas);
      }
    });
  };

  const mountThoughtOrb = (containerEl, { running = false } = {}) => {
    cleanupDetachedAgentOrbs();
    const canvas = containerEl?.querySelector('.ux-agent-thought__orb-canvas');
    if (!canvas) return null;
    const prev = agentOrbRegistry.get(canvas);
    if (prev) prev.handle?.destroy?.();
    const handle = bridge.mountSolvingOrb?.(canvas, {
      size: 20,
      running,
      isReducedMotion: isAgentReducedMotion,
    }) || null;
    agentOrbRegistry.set(canvas, { canvas, handle });
    return handle;
  };

  const settleThoughtElementInPlace = (thoughtSlotEl, msg) => {
    if (!thoughtSlotEl || !msg) return;
    const thEl = thoughtSlotEl.querySelector('.ux-agent-thought');
    if (!thEl) {
      if (msg.thoughtText) {
        thoughtSlotEl.innerHTML = renderThoughtHtml(msg, false);
        mountThoughtOrb(thoughtSlotEl, { running: false });
      }
      return;
    }
    const sec = Math.max(1, Math.round(msg.thoughtSec || 1));
    thEl.dataset.phase = 'done';
    const labelEl = thEl.querySelector('.ux-agent-thought__label');
    if (labelEl) labelEl.textContent = `Thought for ${sec}s`;
    const canvas = thEl.querySelector('.ux-agent-thought__orb-canvas');
    const orbEntry = canvas ? agentOrbRegistry.get(canvas) : null;
    orbEntry?.handle?.setRunning?.(false);
  };

  const renderThoughtHtml = (m, isStreamingThought = false) => {
    if (!m.thoughtText && !isStreamingThought) return '';
    const sec = Math.max(1, Math.round(m.thoughtSec || 1));
    const phase = isStreamingThought ? 'thinking' : 'done';
    const label = isStreamingThought ? 'Thinking' : `Thought for ${sec}s`;
    const expanded = Boolean(m.thoughtOpen);
    return `
      <div class="ux-agent-thought" data-phase="${phase}">
        <button type="button" class="ux-agent-thought__trigger" data-agent-thought-toggle="${esc(m.id)}" aria-expanded="${expanded}">
          <span class="ux-agent-thought__mark" aria-hidden="true"><canvas class="ux-agent-thought__orb-canvas"></canvas></span>
          <span class="ux-agent-thought__label">${esc(label)}</span>
          <span class="ux-agent-thought__chev" aria-hidden="true">${ICON_ARROW_RIGHT}</span>
        </button>
        <div class="ux-agent-thought__collapse" data-open="${expanded}">
          <div class="ux-agent-thought__body">
            <p class="ux-agent-thought__text">${esc(m.thoughtText || 'Analyzing case context, policy records, and KNIA rules…')}</p>
          </div>
        </div>
      </div>
    `;
  };

  const renderToolHtml = (tool, msgId) => {
    if (!tool) return '';
    const status = tool.status || 'done';
    const open = Boolean(tool.open);
    const label = status === 'running' ? (tool.labelRunning || 'Checking workspace') : (tool.labelDone || 'Checked workspace');
    return `
      <div class="ux-agent-tool" data-status="${esc(status)}">
        <button type="button" class="ux-agent-tool__pill" data-agent-tool-toggle="${esc(msgId)}" aria-expanded="${open}">
          <span class="ux-agent-tool__icon" aria-hidden="true">${ICON_TOOL_DB_SM}</span>
          <span class="ux-agent-tool__label">${esc(label)}</span>
          ${status !== 'running' && tool.summary ? `<span class="ux-agent-tool__summary">${esc(tool.summary)}</span>` : ''}
        </button>
        <div class="ux-agent-tool__collapse" data-open="${open}">
          <div class="ux-agent-tool__collapse-inner">
            <div class="ux-agent-tool__detail">
              ${tool.query ? `<div class="ux-agent-tool__query">${esc(tool.query)}</div>` : ''}
              ${tool.result ? `<div class="ux-agent-tool__result">${esc(tool.result)}</div>` : ''}
            </div>
          </div>
        </div>
      </div>
    `;
  };

  const renderAssistantActionsHtml = (m) => {
    const versions = Array.isArray(m.versions) && m.versions.length ? m.versions : null;
    const total = versions ? versions.length : 1;
    const curIdx = versions ? Math.max(0, Math.min(total - 1, Number(m.activeVersionIdx ?? total - 1))) : 0;
    return `
      <div class="ux-agent-actions">
        ${total > 1 ? `
          <span class="ux-agent-ver-nav" aria-label="Response version">
            <ds-button variant="ghost" size="xs" icon-only class="ux-agent-action-btn" data-agent-ver-prev="${esc(m.id)}" aria-label="Previous version" title="Previous version"${curIdx === 0 ? ' disabled' : ''}>${ICON_CHEVRON_LEFT_SM}</ds-button>
            <span class="ux-agent-ver-nav__label">${curIdx + 1} / ${total}</span>
            <ds-button variant="ghost" size="xs" icon-only class="ux-agent-action-btn" data-agent-ver-next="${esc(m.id)}" aria-label="Next version" title="Next version"${curIdx >= total - 1 ? ' disabled' : ''}>${ICON_ARROW_RIGHT}</ds-button>
          </span>
        ` : ''}
        <ds-button variant="ghost" size="xs" icon-only class="ux-agent-action-btn" data-agent-copy-msg="${esc(m.id)}" aria-label="Copy response" title="Copy">${ICON_COPY_SM}</ds-button>
        <ds-button variant="ghost" size="xs" icon-only class="ux-agent-action-btn" data-agent-retry-msg="${esc(m.id)}" aria-label="Retry response" title="Retry">${ICON_RETRY_SM}</ds-button>
      </div>
    `;
  };

  const renderUserTurnEl = (m, { enter = false } = {}) => {
    const turn = document.createElement('div');
    turn.className = `ux-agent-turn ux-agent-turn--user${enter ? ' ux-agent-turn--enter' : ''}`;
    turn.dataset.msgId = m.id;
    turn.innerHTML = `
      <div class="ux-agent-user-row">
        <div class="ux-agent-user-actions">
          <ds-button variant="ghost" size="xs" icon-only class="ux-agent-action-btn" data-agent-copy-msg="${esc(m.id)}" aria-label="Copy message" title="Copy">${ICON_COPY_SM}</ds-button>
          <ds-button variant="ghost" size="xs" icon-only class="ux-agent-action-btn" data-agent-edit-user="${esc(m.id)}" aria-label="Edit message" title="Edit">${ICON_EDIT_SM}</ds-button>
        </div>
        <div class="ds-agent-msg ds-agent-msg--user">${formatAgentInlineHtml(m.text)}</div>
      </div>
    `;
    return turn;
  };

  const renderAssistantTurnEl = (m, { isLatest = false, enter = false, streaming = false } = {}) => {
    const turn = document.createElement('div');
    turn.className = `ux-agent-turn ux-agent-turn--assistant${isLatest ? ' ux-agent-turn--latest' : ''}${enter ? ' ux-agent-turn--enter' : ''}`;
    turn.dataset.msgId = m.id;
    if (streaming) turn.setAttribute('aria-busy', 'true');

    const thoughtSlot = document.createElement('div');
    thoughtSlot.dataset.agentSlot = 'thought';
    if (m.thoughtText) {
      thoughtSlot.innerHTML = renderThoughtHtml(m, false);
      mountThoughtOrb(thoughtSlot, { running: false });
    }

    const toolSlot = document.createElement('div');
    toolSlot.dataset.agentSlot = 'tool';
    if (m.tool) toolSlot.innerHTML = renderToolHtml(m.tool, m.id);

    const proseEl = document.createElement('div');
    proseEl.className = 'ux-agent-prose';
    proseEl.dataset.agentSlot = 'prose';
    if (!streaming && m.text) proseEl.innerHTML = formatAgentInlineHtml(m.text);

    const stoppedSlot = document.createElement('div');
    stoppedSlot.dataset.agentSlot = 'stopped';
    if (m.stopped && m.stoppedBeforeAnswer) {
      stoppedSlot.innerHTML = `<div class="ux-agent-stopped">${ICON_STOP_SM}<span>Stopped before answering</span></div>`;
    } else if (m.stopped) {
      stoppedSlot.innerHTML = `<div class="ux-agent-stopped">${ICON_STOP_SM}<span>Stopped</span></div>`;
    }

    const cardSlot = document.createElement('div');
    cardSlot.dataset.agentSlot = 'card';
    if (!streaming && m.card && m.card.status !== 'pending') cardSlot.innerHTML = renderAgentCardHtml(m.card);

    const repliesSlot = document.createElement('div');
    repliesSlot.dataset.agentSlot = 'replies';

    const actionsSlot = document.createElement('div');
    actionsSlot.dataset.agentSlot = 'actions';

    turn.append(thoughtSlot, toolSlot, proseEl, stoppedSlot, cardSlot, repliesSlot, actionsSlot);
    return turn;
  };

  const syncTaskAssistantActions = (sess) => {
    if (!bridge.agentMessages || !sess?.messages?.length) return;
    const finalIds = new Set();
    let curTaskAssistantMsgs = [];
    const flushTask = () => {
      if (!curTaskAssistantMsgs.length) return;
      const lastMsg = curTaskAssistantMsgs[curTaskAssistantMsgs.length - 1];
      const turnEl = bridge.agentMessages.querySelector(`.ux-agent-turn[data-msg-id="${CSS.escape(lastMsg.id)}"]`);
      const isStreaming = Boolean(turnEl?.hasAttribute('aria-busy'));
      const hasInteractiveStep = Boolean(lastMsg.questionPrompt) || lastMsg.card?.status === 'pending';
      if (!isStreaming && !hasInteractiveStep) {
        finalIds.add(lastMsg.id);
      }
      curTaskAssistantMsgs = [];
    };
    sess.messages.forEach((m) => {
      if (m.role === 'user') {
        flushTask();
      } else if (m.role === 'assistant') {
        curTaskAssistantMsgs.push(m);
      }
    });
    flushTask();
    sess.messages.forEach((m) => {
      if (m.role !== 'assistant') return;
      const turnEl = bridge.agentMessages.querySelector(`.ux-agent-turn[data-msg-id="${CSS.escape(m.id)}"]`);
      const actionsSlot = turnEl?.querySelector('[data-agent-slot="actions"]');
      if (!actionsSlot) return;
      actionsSlot.innerHTML = finalIds.has(m.id) ? renderAssistantActionsHtml(m) : '';
    });
  };

  const renderQaSummaryTurnEl = (m, { enter = false } = {}) => {
    const turn = document.createElement('div');
    turn.className = `ux-agent-turn ux-agent-turn--assistant${enter ? ' ux-agent-turn--enter' : ''}`;
    turn.dataset.msgId = m.id;
    const answered = (Array.isArray(m.questions) ? m.questions : []).filter((item) => !item.skipped);
    turn.innerHTML = `
      <div class="ux-agent-qa-summary">
        <div class="ux-agent-qa-summary__list">
          ${answered.map((item) => `
            <div class="ux-agent-qa-summary__item">
              <span class="ux-agent-qa-summary__q">${esc(item.shortLabel || item.text)}</span>
              <span class="ux-agent-qa-summary__a">${esc(item.answerLabel)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    return turn;
  };

  ctx.fn.syncAgentContextBar = syncAgentContextBar;
  ctx.fn.syncAgentWelcomePrompts = syncAgentWelcomePrompts;
  ctx.fn.agentHistoryMenuEl = agentHistoryMenuEl;
  ctx.fn.agentHistoryBtnEl = agentHistoryBtnEl;
  ctx.fn.syncAgentHeaderTitle = syncAgentHeaderTitle;
  ctx.fn.makeAgentMsgId = makeAgentMsgId;
  ctx.fn.syncCardRatioBars = syncCardRatioBars;
  ctx.fn.syncTaskAssistantActions = syncTaskAssistantActions;
  ctx.fn.renderAgentCardCuesInnerHtml = renderAgentCardCuesInnerHtml;
  ctx.fn.renderAgentCardHtml = renderAgentCardHtml;
  ctx.fn.isAgentReducedMotion = isAgentReducedMotion;
  ctx.fn.formatAgentInlineHtml = formatAgentInlineHtml;
  ctx.fn.updateJumpToBottomState = updateJumpToBottomState;
  ctx.fn.scrollAgentToBottom = scrollAgentToBottom;
  ctx.fn.setAgentStreamingUi = setAgentStreamingUi;
  ctx.fn.cleanupDetachedAgentOrbs = cleanupDetachedAgentOrbs;
  ctx.fn.mountThoughtOrb = mountThoughtOrb;
  ctx.fn.settleThoughtElementInPlace = settleThoughtElementInPlace;
  ctx.fn.renderThoughtHtml = renderThoughtHtml;
  ctx.fn.renderToolHtml = renderToolHtml;
  ctx.fn.renderAssistantActionsHtml = renderAssistantActionsHtml;
  ctx.fn.renderUserTurnEl = renderUserTurnEl;
  ctx.fn.renderAssistantTurnEl = renderAssistantTurnEl;
  ctx.fn.renderQaSummaryTurnEl = renderQaSummaryTurnEl;
}
