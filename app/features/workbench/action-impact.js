import { avatarSrc } from '../../shared/avatar.js';
import { esc } from '../../shared/formatters.js';
import { runningDraftStep } from './analysis-presence.js';
import { draftActivity } from './collaboration.js';

// A case action covers every version. A draft action only affects its target.
export function actionImpact(ctx, c, nodeId) {
  const { drafts, confirmedVersions } = c.versioning;
  const nodes = [...drafts, ...confirmedVersions.map(v => ({ id: v.ver, label: v.ver }))];
  const viewers = [];
  const reasons = [];
  let progress;
  let title;
  for (const { id, label } of nodes) {
    if (nodeId !== undefined && id !== nodeId) continue;
    const prefix = nodeId ? '' : label + ' · ';
    for (const person of draftActivity(c, id)) {
      if (person.editing) reasons.push(prefix + person.name + ' is editing ' + person.editing + '.');
      else viewers.push({ ...person, label: nodeId ? 'this draft' : label });
    }
    const step = runningDraftStep(c, id) || (ctx.fn.exportRunning?.(c, id) && 4);
    if (step) {
      progress ??= { id, step };
      reasons.push(prefix + 'AI is analysing Step ' + step + '.');
    }
    if (nodeId) title = label;
  }
  return {
    title: (title || 'Case') + ' is in use',
    reasons, progress,
    peers: viewers.length > 0,
    render(dialog) {
      const impact = dialog.querySelector('[data-draft-impact]');
      impact.hidden = !viewers.length;
      impact.innerHTML = viewers.map(({ name, color, label }) => `<div>
        <img class="ds-avatar ux-collab-avatar" data-presence-color="${color}" alt="" src="${avatarSrc(name)}">
        <span><strong>${esc(name)}</strong> is viewing ${esc(label)}.</span></div>`).join('');
    },
  };
}
