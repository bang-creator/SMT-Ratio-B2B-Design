import { isReducedMotionPreferred } from '../../shared/formatters.js';
import { avatarSrc } from '../../shared/avatar.js';

// Prototype presence fixtures.
const people = {
  self: { name: 'Thai Bang (you)', color: 'purple' },
  minh: { name: 'Minh Tran', color: 'seafoam' },
  lan: { name: 'Lan Pham', color: 'orange' },
  mai: { name: 'Mai Nguyen', color: 'magenta' },
};
export const peerColor = name => Object.values(people).find(person => person.name === name)?.color;
const sessions = {
  'CASE-2026-0148': { 'draft-1': ['minh'], 'draft-2': ['lan'] },
  'CASE-2026-0147': { 'draft-1': ['minh'], v1: ['minh'] },
  'CASE-2026-0146': { 'draft-1': ['lan'] },
  'CASE-2026-0142': { 'draft-1': ['minh'], 'draft-2': ['lan'] },
  'CASE-2026-0145': { 'draft-1': ['mai'] },
};
const peers = (caseId, draftId) => sessions[caseId]?.[draftId] || [];

export function draftActivity(c, draftId) {
  const editable = draftId === c.versioning.activeDraftId;
  const scope = editable && demoEdits[c.id]?.[draftId];
  const exporting = (editable || !draftId.startsWith('draft-')) && exportEdits.get(c.id + draftId) > Date.now();
  const editing = exporting ? (editable ? 'Next action in Step 4' : 'the customer notice in Step 4')
    : scope === 'case' ? 'case details in Step 1' : scope === 'adjustment:f4' ? 'an adjustment in Step 3' : '';
  return peers(c.id, draftId).map((id, index) => ({
    ...people[id], editing: index === 0 ? editing : '',
  }));
}

function draftAvatars(caseId, draftId, destination) {
  const members = ['self', ...peers(caseId, draftId)];
  return `<span class="ux-collab-avatar-stack">${members.map(id => {
    const {name, color} = people[id];
    const jump = destination?.peer === people[id];
    const label = jump ? `Jump to ${name}` : name;
    const avatar = `<img src="${avatarSrc(name)}" alt="${name}" class="ds-avatar ux-collab-avatar" data-presence-color="${color}">`;
    return `<ds-tooltip placement="bottom" text="${label}">
      ${jump ? `<span slot="content">Jump to <strong>${name}</strong></span><ds-button variant="ghost" size="xs" icon-only class="ux-peer-jump" aria-label="${label}">${avatar}</ds-button>` : avatar}
    </ds-tooltip>`;
  }).join('')}</span>`;
}

// Only these example edits have an owner. Viewing a draft alone never locks it.
const demoEdits = {
  'CASE-2026-0148': { 'draft-1': 'case', 'draft-2': 'case' },
  'CASE-2026-0142': { 'draft-1': 'case' },
  'CASE-2026-0147': { 'draft-1': 'adjustment:f4' },
  'CASE-2026-0146': { 'draft-1': 'case' },
};

// Demo edits must release even when the viewer is looking at a different draft.
const editDeadlines = new WeakMap();
export function finishDemoEdit(c) {
  const id = c.versioning.activeDraftId;
  if (demoEdits[c.id]) delete demoEdits[c.id][id];
}

export function expireDemoEdit(ctx, c) {
  const v = c.versioning;
  const id = v.activeDraftId;
  if (!demoEdits[c.id]?.[id] || editDeadlines.get(v) === id) return;
  editDeadlines.set(v, id);
  setTimeout(() => {
    if (!demoEdits[c.id]?.[id]) return;
    delete demoEdits[c.id][id];
    if (ctx.getCase() !== c || ctx.store.activeNav !== 'case-detail') return;
    if (v.activeNodeId === id && ctx.store.activeStep === 3 && !ctx.fn.runningStepState[3]) {
      ctx.fn.renderStep3Body(c, false);
    }
    ctx.fn.syncHeaderVersionChip(c);
  }, 30000);
}

export function peerEditor(c, scope) {
  if (c?.versioning?.activeDraftId !== c?.versioning?.activeNodeId) return null;
  const draft = c?.versioning?.activeNodeId;
  if (demoEdits[c?.id]?.[draft] !== scope) return null;
  return people[peers(c.id, draft)[0]];
}

export function markPeerEdit(target, peer) {
  target.querySelector('.ux-peer-tag')?.remove();
  if (!peer) {
    delete target.dataset.presenceColor;
    delete target.dataset.peerFocus;
    return;
  }
  target.dataset.presenceColor = peer.color;
  target.dataset.peerFocus = peer.name;
  const [first, ...rest] = peer.name.split(' ');
  const tag = createText('span', 'ux-peer-tag', first);
  if (rest.length) tag.append(createText('span', 'ux-peer-tag__surname', ' ' + rest.join(' ')));
  tag.setAttribute('aria-hidden', 'true');
  (target.querySelector('.ux-dialog__title-wrap') || target).append(tag);
}

// One local preview per draft. Keep the form open when the other editor leaves.
export function previewCaseEdit(dialog, c, ctx) {
  const draftId = c.versioning?.activeNodeId;
  const peer = peerEditor(c, 'case');
  const form = dialog.querySelector('[data-ux-create-form]');
  const save = dialog.querySelector('[data-ux-create-submit]');
  const close = dialog.querySelector('[data-ux-dialog-close]');
  const title = dialog.querySelector('#dlg-create-title');
  const message = dialog.querySelector('[data-edit-message]');
  const resume = dialog.querySelector('[data-resume-edit]');
  let timer;
  const update = (locked, hint = '', action = '') => {
    markPeerEdit(dialog, locked && !action ? peer : null);
    form.inert = locked;
    dialog.toggleAttribute('data-view-only', locked);
    title.textContent = locked ? 'Case details' : 'Edit case';
    dialog.setAttribute('label', title.textContent);
    message.textContent = hint;
    message.hidden = !hint;
    resume.hidden = !action;
    resume.textContent = action;
    save.hidden = locked;
    close.textContent = locked ? 'Close' : 'Cancel';
  };
  const watchIdle = () => {
    if (form.inert) return;
    clearTimeout(timer);
    if (!resume.hidden) update(false);
    timer = setTimeout(() => {
      update(false, 'Editing will pause in 30 seconds due to inactivity.', 'Keep editing');
      timer = setTimeout(() => {
        update(true, 'Editing paused. Your changes are still here.', 'Resume editing');
        resume.focus();
      }, 30000);
    }, 120000);
  };
  const activate = () => {
    update(false);
    watchIdle();
  };
  resume.onclick = activate;
  const events = ['pointerdown', 'keydown', 'input', 'ds-change'];
  events.forEach(type => form.addEventListener(type, watchIdle));
  if (peer) {
    update(true, `View only while ${peer.name} edits this form.`);
    timer = setTimeout(() => {
      delete demoEdits[c.id][draftId];
      ctx.fn.syncHeaderVersionChip(c);
      update(true, `${peer.name} finished editing. You can now edit this form.`, 'Edit case');
    }, 30000);
  } else activate();
  dialog.addEventListener('ux-dialog-closed', () => {
    clearTimeout(timer);
    events.forEach(type => form.removeEventListener(type, watchIdle));
    resume.onclick = null;
    update(false);
  }, { once: true });
}

const createText = (tagName, className, text) => {
  const element = document.createElement(tagName);
  element.className = className;
  element.textContent = text;
  return element;
};

// One simulated Save per version. Rerendering another field keeps the same deadline.
const exportEdits = new Map();
export function syncExportEdit(ctx, c, panel, tab) {
  const version = c.versioning?.activeNodeId;
  if (ctx.fn.inactiveDraft(c) || c.isClosed || c.id !== 'CASE-2026-0147') return;
  const report = tab === 'report';
  if (version !== (report ? 'draft-1' : 'v1')) return;
  const edit = panel.querySelector(report
    ? '[data-ux-s4-edit-report="nextAction"]'
    : '[data-ux-s4-edit-notice="result"]');
  if (!edit || edit.disabled || edit.hasAttribute('disabled')) return;
  const row = edit.closest('.ux-s4-row, .ux-s4-compose-item');
  const key = c.id + version;
  if (!exportEdits.has(key)) exportEdits.set(key, Date.now() + 30000);
  const remaining = exportEdits.get(key) - Date.now();
  if (remaining <= 0) return;
  const peer = people.minh;
  const label = report ? 'Next action' : 'Processing result & conclusion';
  markPeerEdit(row, peer);
  row.title = peer.name + ' is editing ' + label;
  edit.disabled = true;
  ctx.fn.syncHeaderVersionChip(c);
  // Release in place so another open editor keeps its unsaved text.
  setTimeout(() => {
    if (!row.isConnected) return;
    markPeerEdit(row, null);
    row.removeAttribute('title');
    edit.disabled = false;
    if (ctx.getCase() === c && ctx.store.activeStep === 4) {
      ctx.fn.syncHeaderVersionChip(c);
      ctx.fn.renderFloatBar(c);
    }
  }, remaining);
}

function jumpDestination(ctx, c) {
  if (c.isClosed) return null;
  const step = ctx.store.activeStep;
  if (step === 4) {
    const row = ctx.fn.stepPanels[4]?.querySelector('[data-peer-focus]');
    if (row) {
      const tab = row.closest('ds-tab-panel').getAttribute('value');
      return { peer: people.minh, label: tab === 'notice' ? 'Customer notice' : 'Next action', step, tab, row };
    }
  }
  const editor = peerEditor(c, 'case');
  if (editor) return { peer: editor, label: 'Case details' };
  const peer = peerEditor(c, 'adjustment:f4');
  const card = ctx.fn.step3BodyEl?.querySelector('[data-peer-focus][data-ux-factor="f4"]');
  if (peer && card && !ctx.fn.step3BodyEl.hidden && step <= 3 && c.step3AnalysedKey) {
    return { peer, label: 'Negotiation · Adjustment details', step: 3, row: card };
  }
  return null;
}

function jumpToPeer(ctx, c) {
  const target = jumpDestination(ctx, c);
  if (!target) return;
  if (!target.row) return ctx.state.openCaseEditModal?.(c.id);
  if (target.step > ctx.store.activeStep) {
    if (ctx.fn.needsStepReanalysis(c, ctx.store.activeStep)) {
      ctx.showUxToast('Review your changes before switching steps.');
      return;
    }
    ctx.fn.requestStepForward(c, target.step, { fromStepper: true });
  } else if (target.step === 4 && target.tab === 'notice' && c.exportState.activeTab !== 'notice') {
    ctx.fn.goToStep4Notice(c);
  }
  requestAnimationFrame(() => {
    const row = jumpDestination(ctx, c)?.row;
    if (!row?.getClientRects().length || ctx.getCase() !== c) return;
    const reduced = isReducedMotionPreferred();
    row.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
    if (!row.hasAttribute('tabindex')) row.tabIndex = -1;
    row.focus({ preventScroll: true });
    if (!reduced) row.animate([{ outlineWidth: '2px' }, { outlineWidth: '4px' }, { outlineWidth: '2px' }], { duration: 750 });
  });
}

export function syncCasePresence(c, node, tone, chip, ctx) {
  const host = chip.parentElement.querySelector('[data-draft-presence]');
  if (!host) return;
  if (tone !== 'draft' || ctx.fn.inactiveDraft(c)) {
    host.hidden = true;
    host.replaceChildren();
    delete host.dataset.presenceKey;
    return;
  }
  const destination = jumpDestination(ctx, c);
  const id = node?.id;
  const key = `${c.id}:${id}:${destination?.label || ''}`;
  if (host.dataset.presenceKey !== key) {
    host.dataset.presenceKey = key;
    // The viewer stays visible even when there is no shared session.
    host.hidden = false;
    host.innerHTML = draftAvatars(c.id, id, destination);
    host.querySelector('.ux-peer-jump')?.addEventListener('click', () => jumpToPeer(ctx, c));
  }
}

// First visit simulates joining an existing run. Re-runs belong to the viewer.
export function analysisOwner(c, step, initial) {
  const id = initial && c.versioning?.activeNodeId === 'draft-1' && ((c.id === 'CASE-2026-0148' && step === 1) ||
    (c.id === 'CASE-2026-0147' && step === 3)) && peers(c.id, c.versioning?.activeNodeId)[0];
  return id ? { ...people[id], remote: true } : { ...people.self, name: 'you', avatarName: people.self.name };
}
