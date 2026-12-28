import { avatarSrc } from '../../shared/avatar.js';
import { notifyAnalysisReady } from '../administration/notifications.js';
import { createConfirmDialogController } from '../../shared/confirm-dialog.js';
import { analysisOwner } from './collaboration.js';

// A run owns its clock and result. The visible step only subscribes to it.
const runs = new Map();
const seen = new Set();
const keyFor = (c, step, draftId = c?.versioning?.activeNodeId) => [c?.id, draftId, step].join(':');

export function runningDraftStep(c, draftId) {
  return [1, 2, 3].find(step => runs.has(keyFor(c, step, draftId)));
}

export function discardDraftAnalysis(c, draftId) {
  for (const step of [1, 2, 3]) {
    const key = keyFor(c, step, draftId);
    const run = runs.get(key);
    clearTimeout(run?.timer);
    runs.delete(key);
  }
}

export function isAnalysing(c, step) {
  return runs.has(keyFor(c, step));
}

// Navigation can return directly to an active analysis.
export function draftAnalysisStep(c) {
  return runningDraftStep(c, c.versioning?.activeNodeId);
}

function toggleNotification(ctx, run) {
  run.notify = !run.notify;
  run.syncButton?.();
  ctx.showUxToast(run.notify ? 'You’ll be notified when analysis finishes.' : 'Notification turned off.', 2400, 'info');
}

// Guard new requests only. Returning to an existing run is normal navigation.
export function warnIfBusy(ctx, c, { reanalyseStep } = {}) {
  if (!c || ctx.fn.getActiveVersionNode(c).isConfirmed) return false;
  if (reanalyseStep && ctx.fn.hasNextStepDataForCase(c, reanalyseStep)) return false;
  if (!draftAnalysisStep(c)) return false;
  return ctx.fn.draftBusy(c);
}

let cancelDialogController;
function confirmPeerStop(ctx, name, step, onConfirm) {
  cancelDialogController ??= createConfirmDialogController({
    dialog: document.getElementById('modal-peer-stop'),
    openDialogSmooth: ctx.openDialogSmooth,
    closeDialogSmooth: ctx.closeDialogSmooth,
  });
  cancelDialogController.open({
    title: 'Stop analysis?',
    description: `${name} started Step ${step}. Stopping it will end this analysis for everyone on this draft.`,
    label: 'Stop analysis',
    confirmLabel: 'Stop analysis',
    onConfirm,
  });
}

export function requestAnalysisStop(ctx, c) {
  const step = ctx.store.activeStep;
  const key = keyFor(c, step);
  const run = runs.get(key);
  const stop = () => {
    if (runs.get(key) !== run || ctx.store.activeStep !== step || keyFor(ctx.getCase(), step) !== key) return;
    ctx.fn.stopCurrentAnalysis(c);
  };
  if (run?.owner.remote) confirmPeerStop(ctx, run.owner.name, step, stop);
  else stop();
}

export function analysisPresence(ctx, c, step, forceRun, applyResult) {
  const draft = c.versioning.activeNodeId;
  const key = keyFor(c, step, draft);
  let run = runs.get(key);
  if (!run) {
    run = {
      label: draft.replace('draft-', 'Draft '),
      owner: analysisOwner(c, step, !forceRun && !seen.has(key)),
      time: new Date().toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'}),
      applyResult,
    };
    seen.add(key);
    runs.set(key, run);
  }

  const finish = () => {
    if (runs.get(key) !== run) return;
    clearTimeout(run.timer);
    runs.delete(key);
    ctx.fn.dismissFinishedProgress(c, draft);
    const v = c.versioning;
    const node = v.drafts.find(d => d.id === draft) || v.confirmedVersions.find(d => d.ver === draft);
    if (!node) return;
    // Write only the output of this step, even when another draft is on screen.
    run.applyResult(node.snapshot);
    if (v.activeNodeId === draft) run.applyResult(c);
    if (run.notify) notifyAnalysisReady(c.id, run.label, step);
    if (ctx.store.activeCaseId === c.id && v.activeNodeId === draft && ctx.store.activeNav === 'case-detail') {
      ctx.fn.runningStepState[step] = false;
      ctx.fn.syncStepperUI(c);
    }
    if (step === 1) ctx.fn.renderCaseQueueRows();
  };

  return {
    timeline(create) {
      if (!run.timeline) {
        run.timeline = create();
        run.timer = setTimeout(() => {
          finish();
          run.reveal?.();
        }, Math.max(0, run.timeline.end - Date.now()));
      }
      return run.timeline;
    },
    mount(group, reveal) {
      run.reveal = reveal;
      const row = document.createElement('div');
      row.className = 'ux-analysis-presence';
      const { name, color } = run.owner;
      row.innerHTML = `
        <img class="ds-avatar ux-collab-avatar" data-presence-color="${color}" alt="" src="${avatarSrc(run.owner.avatarName || name)}">
        <span>Started by ${name} at ${run.time}</span>
        <ds-button variant="primary"></ds-button>`;
      const button = row.querySelector('ds-button');
      const sync = () => {
        button.setAttribute('variant', run.notify ? 'secondary' : 'primary');
        button.textContent = run.notify ? 'Notifications on' : 'Notify me';
        button.setAttribute('aria-pressed', String(Boolean(run.notify)));
      };
      button.addEventListener('click', () => toggleNotification(ctx, run));
      run.syncButton = sync;
      sync();
      group.append(row);
      return (reason) => {
        row.remove();
        delete run.syncButton;
        delete run.reveal;
        if (reason === 'complete') finish();
        if (reason === 'stop' && runs.get(key) === run) {
          clearTimeout(run.timer);
          runs.delete(key);
        }
      };
    },
  };
}
