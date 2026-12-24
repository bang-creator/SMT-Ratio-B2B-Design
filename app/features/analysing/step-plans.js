import { CASE_SCENARIO_PROFILES } from '../../data/analysing-profiles.js';

export const escHtml = (str) => String(str)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

export function getCaseAnalysisRecord(caseId, getCaseRows) {
  const rows = getCaseRows();
  const row = rows.find((r) => r.querySelector('code')?.textContent?.trim() === caseId) || rows[0];
  const cells = row ? row.querySelectorAll('td') : [];
  const resolvedId = cells[0]?.querySelector('code')?.textContent?.trim() || caseId || 'CASE-2026-0148';
  const plate = cells[1]?.textContent?.trim() || '51K-892.41';
  const state = row?.dataset.stage || row?.dataset.state || 'pending_chart';
  const scenario = row?.dataset.scenarioKey || cells[3]?.textContent?.trim() || 'Intersection T-bone';
  const baseRatio = cells[4]?.querySelector('.ds-ratio-cell__value')?.textContent?.trim() || '80 : 20';
  const profile = CASE_SCENARIO_PROFILES[scenario] || CASE_SCENARIO_PROFILES['Intersection T-bone'];
  return { caseId: resolvedId, plate, state, scenario, baseRatio, profile };
}

export const CASE_EASE_STANDARD = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const CASE_EASE_ENTER = 'cubic-bezier(0.16, 1, 0.3, 1)';
export const CASE_SPRING = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)')
  ? 'linear(0,.0213,.0739,.1443,.2235,.305,.3849,.4606,.5305,.594,.6508,.7011,.7452,.7836,.8168,.8454,.8699,.8907,.9084,.9234,.9361,.9467,.9557,.9632,.9694,.9747,.979,.9826,.9857,.9882,.9902,.992,.9934,.9946,.9955,.9963,1)'
  : 'cubic-bezier(0.22, 1, 0.36, 1)';

export const REASON_CHECK_SVG = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 14L8.5 17.5L19 6.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="square"/></svg>';

export const UI_SVGS = {
  chevronDown: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 8.99993L12 14.9999L18 8.99988" stroke="currentColor" stroke-width="1.5" stroke-miterlimit="16"/></svg>',
  chevronSmall: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" class="ds-tool-run__more-icon" aria-hidden="true"><path d="M6 8.99993L12 14.9999L18 8.99988" stroke="currentColor" stroke-width="1.5" stroke-miterlimit="16"/></svg>',
  rotateMd: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  spinner: '<svg class="ds-tool-run__spinner" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-opacity=".2" stroke-width="1.75"/><path d="M8 2a6 6 0 0 1 6 6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>',
  check: (draw) => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="ds-tool-run__check-path${draw ? ' is-drawing' : ''}" pathLength="1" d="M3.25 8.5 6.5 11.75 12.75 4.75"/></svg>`,
  copy: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 22L9 9L22 9.00846L22 22H9Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 9V2.00977L2 2L2 17H9" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  copied: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="ds-tool-run__check-path is-drawing" pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

export const copyText = async (text) => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.className = 'ds-tool-run__sr-only';
  ta.setAttribute('readonly', '');
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
};

export const animateHeight = (el, { open, fade = true, reduced = false, duration = 340, opacityDelay = 0, onComplete } = {}) => {
  if (!el) return;
  if (el._hAnim) {
    el._hAnim.cancel();
    el._hAnim = null;
  }
  if (el._oAnim) {
    el._oAnim.cancel();
    el._oAnim = null;
  }
  if (reduced) {
    el.hidden = !open;
    el.style.removeProperty('height');
    el.style.removeProperty('opacity');
    el.style.removeProperty('overflow');
    onComplete?.();
    return;
  }
  if (open) {
    const wasHidden = el.hidden;
    const startHeight = wasHidden ? 0 : el.getBoundingClientRect().height;
    const startOpacity = wasHidden ? 0 : parseFloat(getComputedStyle(el).opacity) || 1;
    el.hidden = false;
    el.style.removeProperty('height');
    const targetHeight = el.scrollHeight;
    el.style.setProperty('overflow', 'hidden');
    el.style.setProperty('height', `${startHeight}px`);
    if (fade) el.style.setProperty('opacity', String(startOpacity));

    const anim = el.animate(
      [{ height: `${startHeight}px` }, { height: `${targetHeight}px` }],
      { duration, easing: CASE_SPRING, fill: 'forwards' }
    );
    el._hAnim = anim;
    if (fade) {
      el._oAnim = el.animate(
        [{ opacity: startOpacity }, { opacity: 1 }],
        { duration: 150, delay: opacityDelay, easing: CASE_EASE_STANDARD, fill: 'both' }
      );
    }
    anim.onfinish = () => {
      if (el._hAnim === anim) el._hAnim = null;
      anim.cancel();
      el._oAnim?.cancel();
      el._oAnim = null;
      el.style.removeProperty('height');
      el.style.removeProperty('opacity');
      el.style.removeProperty('overflow');
      onComplete?.();
    };
  } else {
    if (el.hidden) {
      onComplete?.();
      return;
    }
    const startHeight = el.getBoundingClientRect().height;
    const startOpacity = parseFloat(getComputedStyle(el).opacity) || 1;
    el.style.setProperty('overflow', 'hidden');
    el.style.setProperty('height', `${startHeight}px`);
    const anim = el.animate(
      [{ height: `${startHeight}px` }, { height: '0px' }],
      { duration, easing: CASE_SPRING, fill: 'forwards' }
    );
    el._hAnim = anim;
    if (fade) {
      el._oAnim = el.animate(
        [{ opacity: startOpacity }, { opacity: 0 }],
        { duration: 150, easing: CASE_EASE_STANDARD, fill: 'forwards' }
      );
    }
    anim.onfinish = () => {
      if (el._hAnim === anim) el._hAnim = null;
      anim.cancel();
      el._oAnim?.cancel();
      el._oAnim = null;
      el.hidden = true;
      el.style.removeProperty('height');
      el.style.removeProperty('opacity');
      el.style.removeProperty('overflow');
      onComplete?.();
    };
  }
};

export const createShimmer = (text, active, className) => {
  const wrapper = document.createElement('span');
  const isReducedMotion = () => (
    (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    || Boolean(wrapper.closest('[data-reduced-motion="true"]'))
    || document.documentElement?.dataset?.reducedMotion === 'true'
  );
  wrapper.className = `ds-tool-run-shimmer ${className || ''}`.trim();
  wrapper.dataset.state = active ? 'active' : 'idle';
  if (active) wrapper.setAttribute('aria-busy', 'true');

  const stage = document.createElement('span');
  stage.className = 'ds-tool-run-shimmer__stage';

  const label = document.createElement('span');
  label.className = 'ds-tool-run-shimmer__label';
  label.textContent = text;
  stage.appendChild(label);
  wrapper.appendChild(stage);

  const state = {
    text,
    active: Boolean(active),
    pos: 0,
    fade: active ? 0 : 1,
    rafId: 0,
    sweepStart: 0,
    sweepFrom: 0,
    sweepDuration: 1500,
    sweepMode: active ? 'delay' : 'idle',
    delayUntil: 0,
    fadeStart: 0,
    fadeFrom: active ? 0 : 1,
    fadeTo: active ? 0 : 1,
    fadeDuration: 0,
    widthAnim: null,
  };

  const applyVars = () => {
    wrapper.style.setProperty('--ts-pos', state.pos.toFixed(4));
    wrapper.style.setProperty('--ts-fade', `${(state.fade * 100).toFixed(1)}%`);
  };

  const cubicOut = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

  const tick = (now) => {
    state.rafId = 0;
    if (!wrapper.isConnected || wrapper.closest('[hidden]')) return;
    if (isReducedMotion()) {
      state.pos = 0;
      state.fade = 1;
      state.sweepMode = 'idle';
      applyVars();
      return;
    }
    let more = false;
    if (state.fade !== state.fadeTo) {
      const p = state.fadeDuration > 0 ? Math.min(1, (now - state.fadeStart) / state.fadeDuration) : 1;
      state.fade = state.fadeFrom + (state.fadeTo - state.fadeFrom) * cubicOut(p);
      if (p < 1) more = true;
      else state.fade = state.fadeTo;
    }
    if (state.active && !document.hidden) {
      if (state.sweepMode === 'delay' || state.sweepMode === 'pause') {
        if (now >= state.delayUntil) {
          state.sweepMode = 'sweep';
          state.sweepStart = now;
          state.sweepFrom = 0;
          state.sweepDuration = 1500;
          state.pos = 0;
        }
        more = true;
      } else if (state.sweepMode === 'sweep') {
        const p = Math.min(1, (now - state.sweepStart) / state.sweepDuration);
        state.pos = state.sweepFrom + (1 - state.sweepFrom) * p;
        if (p >= 1) {
          state.pos = 0;
          state.sweepMode = 'pause';
          state.delayUntil = now + 450;
        }
        more = true;
      } else {
        state.sweepMode = 'delay';
        state.delayUntil = now + 80;
        more = true;
      }
    } else if (state.sweepMode === 'finish') {
      const p = state.sweepDuration > 0 ? Math.min(1, (now - state.sweepStart) / state.sweepDuration) : 1;
      state.pos = state.sweepFrom + (1 - state.sweepFrom) * cubicOut(p);
      if (p >= 1) {
        state.pos = 0;
        state.sweepMode = 'idle';
      } else {
        more = true;
      }
    } else {
      state.sweepMode = 'idle';
    }
    applyVars();
    if (more) state.rafId = requestAnimationFrame(tick);
  };

  const ensureLoop = () => {
    if (!state.rafId && wrapper.isConnected && !wrapper.closest('[hidden]') && !isReducedMotion()) {
      state.rafId = requestAnimationFrame(tick);
    }
  };

  const setActive = (nextActive) => {
    const flag = Boolean(nextActive);
    if (state.active === flag) return;
    state.active = flag;
    wrapper.dataset.state = flag ? 'active' : 'idle';
    if (flag) wrapper.setAttribute('aria-busy', 'true');
    else wrapper.removeAttribute('aria-busy');

    const reduced = isReducedMotion();
    const now = performance.now();
    state.fadeStart = now;
    state.fadeFrom = state.fade;
    state.fadeTo = flag ? 0 : 1;
    state.fadeDuration = reduced ? 0 : (flag ? 180 : 320);

    if (flag) {
      state.sweepMode = 'delay';
      state.delayUntil = now + 80;
    } else if (!reduced && state.pos > 0 && state.pos < 1) {
      state.sweepMode = 'finish';
      state.sweepStart = now;
      state.sweepFrom = state.pos;
      state.sweepDuration = Math.min(360, 1500 * (1 - state.pos) * 0.5);
    } else {
      state.sweepMode = 'idle';
      state.pos = 0;
    }

    if (reduced) {
      state.fade = 1;
      state.pos = 0;
      applyVars();
    } else {
      ensureLoop();
    }
  };

  const setText = (nextText, nextActive) => {
    if (nextActive !== undefined) setActive(nextActive);
    if (nextText === state.text) return;
    const reduced = isReducedMotion();
    const prevWidth = stage.getBoundingClientRect().width;
    const prevLabel = stage.querySelector('.ds-tool-run-shimmer__label:not(.ds-tool-run-shimmer__label--exiting)');
    state.text = nextText;

    if (prevLabel) {
      if (reduced) {
        prevLabel.remove();
      } else {
        prevLabel.classList.add('ds-tool-run-shimmer__label--exiting');
        prevLabel.setAttribute('aria-hidden', 'true');
        prevLabel.animate(
          [{ opacity: 1, transform: 'translateY(0em)', filter: 'blur(0px)' }, { opacity: 0, transform: 'translateY(-0.24em)', filter: 'blur(2px)' }],
          { duration: 150, easing: CASE_EASE_STANDARD, fill: 'forwards' }
        ).onfinish = () => prevLabel.remove();
      }
    }

    const nextLabel = document.createElement('span');
    nextLabel.className = 'ds-tool-run-shimmer__label';
    nextLabel.textContent = nextText;
    stage.appendChild(nextLabel);

    if (!reduced) {
      nextLabel.animate(
        [{ opacity: 0, transform: 'translateY(0.3em)', filter: 'blur(4px)' }, { opacity: 1, transform: 'translateY(0em)', filter: 'blur(0px)' }],
        { duration: 200, easing: CASE_EASE_ENTER }
      );
      if (state.widthAnim) {
        state.widthAnim.cancel();
        state.widthAnim = null;
      }
      stage.dataset.sizing = 'true';
      const nextWidth = nextLabel.getBoundingClientRect().width;
      if (prevWidth > 0 && Math.abs(prevWidth - nextWidth) > 0.5) {
        const wAnim = stage.animate(
          [{ width: `${prevWidth}px` }, { width: `${nextWidth}px` }],
          { duration: 340, easing: CASE_SPRING, fill: 'forwards' }
        );
        state.widthAnim = wAnim;
        wAnim.onfinish = () => {
          if (state.widthAnim === wAnim) state.widthAnim = null;
          wAnim.cancel();
          delete stage.dataset.sizing;
        };
      } else {
        delete stage.dataset.sizing;
      }
    }
  };

  const start = () => {
    applyVars();
    if (state.active && !isReducedMotion()) {
      state.delayUntil = performance.now() + 80;
      ensureLoop();
    }
  };

  const destroy = () => {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = 0;
  };

  wrapper._shimmer = { setText, setActive, start, destroy };
  return wrapper;
};

export const renderKvHtml = (input) => {
  const rows = Object.entries(input).map(([k, v]) => {
    const isNull = v === null;
    const formatted = typeof v === 'string'
      ? v
      : Array.isArray(v) && v.every((x) => typeof x !== 'object' || x === null)
        ? v.map((x) => String(x)).join(', ')
        : JSON.stringify(v);
    return `<div class="ds-tool-run__kv-row"><dt class="ds-tool-run__kv-key">${escHtml(k)}</dt><dd class="ds-tool-run__kv-value${isNull ? ' ds-tool-run__literal' : ''}">${escHtml(formatted)}</dd></div>`;
  }).join('');
  return `<dl class="ds-tool-run__kv">${rows}</dl>`;
};

export const highlightJson = (line) => {
  const tokenRe = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|\b(true|false|null)\b/g;
  let out = '';
  let idx = 0;
  for (const m of line.matchAll(tokenRe)) {
    const start = m.index ?? 0;
    if (start > idx) out += escHtml(line.slice(idx, start));
    const [full, str, colon, num, lit] = m;
    if (str && colon) out += `<span class="ds-tool-run__json-key">${escHtml(str)}</span>${escHtml(colon)}`;
    else if (str) out += `<span class="ds-code-token--string">${escHtml(str)}</span>`;
    else if (num) out += `<span class="ds-code-token--number">${escHtml(num)}</span>`;
    else if (lit) out += `<span class="ds-tool-run__literal">${escHtml(lit)}</span>`;
    else out += escHtml(full);
    idx = start + full.length;
  }
  if (idx < line.length) out += escHtml(line.slice(idx));
  return out;
};

export const createCopyBtn = (getVal, label) => {
  const btn = document.createElement('ds-button');
  btn.variant = 'ghost';
  btn.size = 'sm';
  btn.iconOnly = true;
  btn.className = 'ds-tool-run__copy';
  btn.setAttribute('aria-label', label);
  btn.dataset.copyState = 'idle';

  const glyph = document.createElement('span');
  glyph.className = 'ds-tool-run__copy-glyph';
  glyph.dataset.state = 'idle';
  glyph.setAttribute('aria-hidden', 'true');
  glyph.innerHTML = UI_SVGS.copy;
  btn.appendChild(glyph);

  let resetTimer = 0;
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const val = typeof getVal === 'function' ? getVal() : getVal;
    const ok = await copyText(String(val ?? ''));
    const nextState = ok ? 'copied' : 'idle';
    btn.dataset.copyState = nextState;
    glyph.dataset.state = nextState;
    glyph.innerHTML = ok ? UI_SVGS.copied : UI_SVGS.copy;
    clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      if (!btn.isConnected) return;
      btn.dataset.copyState = 'idle';
      glyph.dataset.state = 'idle';
      glyph.innerHTML = UI_SVGS.copy;
    }, 1600);
  });
  return btn;
};

export const createSection = (label, copyValue, contentNode) => {
  const section = document.createElement('div');
  section.className = 'ds-tool-run__section';
  section.setAttribute('role', 'group');
  section.setAttribute('aria-label', label);

  const head = document.createElement('div');
  head.className = 'ds-tool-run__section-head';

  const labelEl = document.createElement('span');
  labelEl.className = 'ds-tool-run__section-label';
  labelEl.textContent = label;
  head.appendChild(labelEl);

  if (copyValue) head.appendChild(createCopyBtn(copyValue, `Copy ${label.toLowerCase()}`));

  const well = document.createElement('div');
  well.className = 'ds-tool-run__well';
  well.appendChild(contentNode);

  section.appendChild(head);
  section.appendChild(well);
  return section;
};

export const renderOutputNode = (output) => {
  if (output.type === 'prose') {
    const p = document.createElement('p');
    p.className = 'ds-tool-run__prose';
    p.textContent = String(output.text || '');
    return p;
  }
  if (output.type === 'json') {
    const lines = (JSON.stringify(output.value, null, 2) ?? '').split('\n');
    const pre = document.createElement('pre');
    pre.className = 'ds-tool-run__json ds-scrollbar';
    pre.innerHTML = lines.map((line) => `<span class="ds-tool-run__json-line">${highlightJson(line)}</span>`).join('');
    return pre;
  }
  if (output.type === 'list') {
    const foldBody = document.createElement('div');
    foldBody.className = 'ds-tool-run__fold-body';
    const ul = document.createElement('ul');
    ul.className = 'ds-tool-run__list';
    ul.innerHTML = output.items.map((item) => (
      `<li class="ds-tool-run__list-row">` +
      `<span class="ds-tool-run__list-lead">${escHtml(item.lead || '')}</span>` +
      `<span class="ds-tool-run__list-title">${escHtml(item.title)}</span>` +
      `<ds-badge pill tone="default" class="ds-tool-run__list-tag"${item.tag ? '' : ' hidden'}>${escHtml(item.tag || '')}</ds-badge>` +
      `</li>`
    )).join('');
    foldBody.appendChild(ul);
    return foldBody;
  }
  const foldBody = document.createElement('div');
  foldBody.className = 'ds-tool-run__fold-body';
  const scroll = document.createElement('div');
  scroll.className = 'ds-tool-run__table-scroll ds-scrollbar';
  scroll.innerHTML = (
    `<table class="ds-tool-run__table">` +
    `<thead><tr>${output.columns.map((c) => `<th scope="col">${escHtml(c)}</th>`).join('')}</tr></thead>` +
    `<tbody>${output.rows.map((r) => `<tr>${r.map((cell) => `<td>${escHtml(String(cell))}</td>`).join('')}</tr>`).join('')}</tbody>` +
    `</table>`
  );
  foldBody.appendChild(scroll);
  return foldBody;
};

export const formatOutputCopyText = (output) => {
  if (!output) return '';
  if (output.type === 'prose') return String(output.text || '');
  if (output.type === 'json') return JSON.stringify(output.value, null, 2) ?? '';
  if (output.type === 'list') return output.items.map((item) => `${item.lead} ${item.title} (${item.tag})`).join('\n');
  if (output.type === 'table') return [output.columns, ...output.rows].map((r) => r.join('\t')).join('\n');
  return '';
};

export const formatContextLine = (ctx) => {
  if (!ctx || !ctx.text) return '';
  const prefix = ctx.mode === 'none' ? '' : (ctx.cueLabel ? `${ctx.cueLabel} — ` : '');
  return `${prefix}${ctx.text}`;
};

const stripCamRefs = (text) => String(text || '')
  .replace(/\s*(?:verified across|detected on|confirmed on|captured on)\s+Cam\s*\d+(?:\s*&\s*(?:Cam\s*\d+|overhead CCTV))?/gi, '')
  .replace(/\s*\(\s*Cam\s*\d+\s*\)/gi, '')
  .replace(/\s{2,}/g, ' ')
  .trim();

const buildStatementOnlyStep1Steps = (rec) => {
  const { caseId, plate, scenario, baseRatio, profile, guidance, contexts, statementCount, statements } = rec;
  const statementSignalState = stripCamRefs(profile?.signalState || '') || 'Right-of-way and signal timing described in statements';
  const cleanContexts = Array.isArray(contexts) ? contexts.filter((item) => item?.text) : [];
  const cleanGuidance = String(guidance || '').trim();
  const contextLines = cleanContexts.map(formatContextLine).filter(Boolean);
  const guidanceLines = cleanGuidance ? cleanGuidance.split(/\s*\|\s*/).filter(Boolean) : [];
  const allNotes = contextLines.length ? contextLines : guidanceLines;
  const hasContext = allNotes.length > 0;
  const stmtList = Array.isArray(statements) ? statements : [];
  const stmtCount = Number.isFinite(statementCount) ? statementCount : stmtList.length;
  const confNum = hasContext ? Math.min(96.8, 91.2 + allNotes.length * 1.1) : 91.2;
  const fitNum = hasContext ? Math.min(95.4, 89.6 + allNotes.length * 1.4) : 89.6;
  const confVal = `${confNum.toFixed(1)}% conf`;
  const matchFit = `${fitNum.toFixed(1)}%`;
  const stmtCountLabel = stmtCount > 0
    ? `${stmtCount} statement${stmtCount === 1 ? '' : 's'}`
    : 'Statements';
  const readTitle = rec?.fieldReportName
    ? `Read field report (${rec.fieldReportName})`
    : (stmtCount > 0 ? `Read field report (${stmtCount} excerpt${stmtCount === 1 ? '' : 's'})` : 'Read field report');

  return [
    {
      id: 'stmt-read',
      tool: 'report-read',
      title: readTitle,
      runningTitle: 'Reading field report',
      durationMs: 2200,
      summary: rec?.fieldReportName ? 'Field report' : stmtCountLabel,
      proseOnly: true,
      thinkingSteps: [
        `Ingesting field report excerpts and case intake notes for ${caseId}${plate ? ` (${plate})` : ''}...`,
        'Parsed officer scene measurements, sequence notes, and disputed points.',
      ],
      output: {
        type: 'prose',
        text: `Read field report${rec?.fieldReportName ? ` (${rec.fieldReportName})` : ''} for ${caseId}${plate ? ` (${plate})` : ''} without camera feeds.${hasContext ? ` Context: ${allNotes.join('; ')}.` : ''}`,
      },
    },
    {
      id: 'stmt-extract-facts',
      tool: 'fact-extraction',
      title: 'Extracted accident facts',
      runningTitle: 'Extracting accident facts',
      durationMs: 2400,
      summary: 'Key facts',
      proseOnly: true,
      thinkingSteps: [
        `Extracting approach geometry, signal state, and maneuver notes for ${scenario}...`,
        `Grouped core accident facts from field report (${statementSignalState}).`,
      ],
      output: {
        type: 'prose',
        text: `Extracted structured accident facts for ${scenario} from field report: ${statementSignalState}; ${profile.violation}.${hasContext ? ` Notes applied: ${allNotes.join('; ')}.` : ''}`,
      },
    },
    {
      id: 'stmt-rank-scenarios',
      tool: 'knia-ranking',
      title: `Ranked accident cases (${matchFit} fit)`,
      runningTitle: 'Ranking accident cases',
      durationMs: 2400,
      summary: confVal,
      proseOnly: true,
      thinkingSteps: [
        hasContext
          ? `Scoring accident case candidates against field report facts (${allNotes.join('; ')})...`
          : 'Scoring accident case candidates against field report facts and right-of-way rules...',
        `Top candidate ${profile.chart} ranked at ${matchFit} fit (${confVal}).`,
      ],
      output: {
        type: 'prose',
        text: `Ranked matching accident cases from field report facts (${confVal}): ${profile.chart} (${scenario}) scored ${matchFit} fit based on documented maneuvers and right-of-way alignment.`,
      },
    },
    {
      id: 'stmt-recommendations',
      tool: 'knia-engine',
      title: `Prepared recommendations (${baseRatio})`,
      runningTitle: 'Preparing recommendations',
      durationMs: 2200,
      summary: baseRatio,
      proseOnly: true,
      thinkingSteps: [
        `Cross-referencing ${profile.chart} baseline fault split (${baseRatio}) and checking applicable criteria from field report...`,
        `Prepared recommendation summary with base ratio ${baseRatio} (${confVal}) for adjuster review.`,
      ],
      output: {
        type: 'prose',
        text: `Prepared accident case recommendation for ${profile.chart} (${scenario}) with baseline fault ratio ${baseRatio} (${confVal}) derived from field report.${hasContext ? ` Context: ${allNotes.join(' · ')}.` : ''}`,
      },
    },
  ];
};

export const buildStepsForRecord = (rec) => {
  if (rec?.hasVideo === false) {
    return buildStatementOnlyStep1Steps(rec);
  }
  const { caseId, plate, scenario, baseRatio, profile, guidance, contexts } = rec;
  const cleanContexts = Array.isArray(contexts) ? contexts.filter((item) => item?.text) : [];
  const cleanGuidance = String(guidance || '').trim();
  const contextLines = cleanContexts.map(formatContextLine).filter(Boolean);
  const guidanceLines = cleanGuidance ? cleanGuidance.split(/\s*\|\s*/).filter(Boolean) : [];
  const allNotes = contextLines.length ? contextLines : guidanceLines;
  const hasContext = allNotes.length > 0;
  const confNum = hasContext ? Math.min(99.4, 96.4 + allNotes.length * 1.1) : 96.4;
  const fitNum = hasContext ? Math.min(99.2, 94.2 + allNotes.length * 1.6) : 94.2;
  const confVal = `${confNum.toFixed(1)}% conf`;
  const matchFit = `${fitNum.toFixed(1)}%`;
  return [
    {
      id: 'video-sync',
      tool: 'video-sync',
      title: 'Synchronized 4 camera streams and IMU telemetry',
      runningTitle: 'Synchronizing 4 camera streams and IMU telemetry',
      durationMs: 2800,
      summary: '4 feeds',
      proseOnly: true,
      thinkingSteps: [
        `Aligning 24.0s timecodes across CAM 01 front dashcam, CAM 02 rear camera, CAM 03 counterparty feed, and CAM 04 intersection CCTV for ${caseId} (${plate})...`,
        'Frame lock verified within 16ms across all 4 synchronized feeds; peak triaxial deceleration impulse detected at timestamp 00:12.4.'
      ],
      output: {
        type: 'prose',
        text: `Synchronized 4 feeds (Cam 1–4) over 00:00.0–00:24.0 at 60 fps / 100 Hz telemetry for ${caseId} (${plate}): Cam 1 Insured front ${profile.insuredSpeed} km/h (0.00s), Cam 2 Insured rear ${profile.insuredSpeed} km/h (+0.01s), Cam 3 Counterparty front ${profile.counterpartySpeed} km/h (+0.02s), and Cam 4 Intersection overhead fixed (0.00s).`,
      },
    },
    {
      id: 'frame-detection',
      tool: 'frame-detection',
      title: 'Detected 4 keyframes and impact at 00:12.4',
      runningTitle: 'Detecting vehicle trajectories and impact frame',
      durationMs: 3000,
      summary: '4 keyframes',
      proseOnly: true,
      thinkingSteps: [
        `Running multi-frame object tracking for insured vehicle (${plate}) and counterparty across approach, entry, braking, and collision frames...`,
        `Locked ${scenario.toLowerCase()} trajectory markers: entry transition at 00:09.8, braking onset at 00:11.6, primary contact impact at 00:12.4.`
      ],
      output: {
        type: 'prose',
        text: `Detected 4 trajectory keyframes across 00:08.5–00:15.5 for ${plate}: entry approach at 00:09.8 (${scenario}), signal phase at 00:11.6 (${profile.signalState}), primary contact impact at 00:12.4, and post-impact resting trajectory at 00:14.8.`,
      },
    },
    {
      id: 'kinematics-eval',
      tool: 'kinematics-eval',
      title: hasContext
        ? `Refined kinematics & right-of-way (${confVal})`
        : 'Evaluated kinematics and right-of-way rules',
      runningTitle: hasContext
        ? `Re-evaluating trajectories with ${allNotes.length} context${allNotes.length === 1 ? '' : 's'}`
        : 'Evaluating speed, lane state, and right-of-way',
      durationMs: 3000,
      summary: confVal,
      proseOnly: true,
      thinkingSteps: [
        hasContext
          ? `Incorporating adjuster context (${allNotes.join('; ')}) into optical-flow velocity vectors, braking latency, and right-of-way alignment...`
          : 'Reconstructing optical-flow velocity vectors, braking reaction latency, and lane boundary compliance leading into contact at 00:12.4...',
        `${profile.violation}. Geometric reconstruction confirms right-of-way attribution at ${confVal}.`
      ],
      output: {
        type: 'prose',
        text: `Evaluated approach kinematics (Insured ${profile.insuredSpeed} km/h, Counterparty ${profile.counterpartySpeed} km/h) leading into 00:12.4 impact (${confVal}). ${profile.violation}.${hasContext ? ` Adjuster context applied: ${allNotes.join('; ')}.` : ''}`,
      },
    },
    {
      id: 'knia-engine',
      tool: 'knia-engine',
      title: `Computed base fault ratio (${baseRatio}) via ${profile.chart}`,
      runningTitle: 'Matching KNIA accident scenario and base ratio',
      durationMs: 2800,
      summary: baseRatio,
      proseOnly: true,
      thinkingSteps: [
        `Cross-referencing collision vector against ${profile.chart} (${scenario}) and checking applicable speed/reaction negligence adjustments...`,
        `Matched ${profile.chart} with ${matchFit} precedent fit; ${profile.modifierSummary.toLowerCase()}, yielding finalized base ratio ${baseRatio}.`
      ],
      output: {
        type: 'prose',
        text: `Matched ${profile.chart} (${scenario}) under the KNIA Assessment Guide (${matchFit} fit): ${profile.signalState}; ${profile.modifierSummary.toLowerCase()}, yielding finalized base ratio ${baseRatio} (${confVal}).${hasContext ? ` Context: ${allNotes.join(' · ')}.` : ''}`,
      },
    },
  ];
};
