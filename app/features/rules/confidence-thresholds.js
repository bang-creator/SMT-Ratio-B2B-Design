import { DEFAULT_CONFIDENCE_THRESHOLD } from '../../data/constants.js';
import { factTypes, groups } from '../../data/fact-types.js';
import { ICON_UNDO } from '../../data/icons.js';
import { esc } from '../../shared/formatters.js';
import { createConfirmDialogController } from '../../shared/confirm-dialog.js';

// Illustrative sample-video estimates only. The first pair follows AMS.DO.231.
const samples = [[90, 78], [86, 81], [83, 84], [92, 76], [79, 85], [94, 82], [88, 80]];
function estimate(index, threshold) {
  const [pass, accuracy] = samples[index % samples.length];
  const delta = threshold - DEFAULT_CONFIDENCE_THRESHOLD;
  return [Math.min(100, pass - delta), Math.min(100, accuracy + Math.round(delta * 17 / 30))];
}

const categories = { facts: 'Facts', adjustments: 'Adjustments' };
const formatPercent = value => `${Number(value.toFixed(2))}%`;
const valid = (value) => Number.isFinite(value) && value >= 0 && value <= 100;
const metric = (label) => `<td>
  <ds-tooltip disabled>
    <span class="ux-threshold-metric">
      <ds-progress label="${label}"></ds-progress>
      <span class="ux-num"></span>
      <ds-badge pill tone="default" class="ux-num" data-delta hidden></ds-badge>
    </span>
  </ds-tooltip>
</td>`;

function changeRows(changes) {
  return Object.entries(categories).map(([type, label]) => {
    const rows = changes.filter(change => change.type === type);
    return rows.length ? `<div class="ux-field">
      <span class="ux-rule-timeline__state">${label}</span>
      ${rows.map(({ name, before, after }) => `
        <div class="ux-threshold-change"><span>${esc(name)}</span>
          <span class="ux-num">${before}% → <span>${after}%</span></span>
        </div>`).join('')}
    </div>` : '';
  }).join('');
}

function timeline(history) {
  if (!history.length) return '<p class="ux-label">No threshold changes yet.</p>';
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });
  const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium' });
  const days = new Map();
  for (const entry of history) {
    const day = date.format(entry.at);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(entry);
  }
  return [...days].map(([day, entries]) => `
    <section class="ux-rule-timeline">
      <span class="ux-label">${day === date.format(new Date()) ? 'Today' : day}</span>
      ${entries.map(({ actor, at, changes, note }) => `
        <article class="ux-rule-timeline__item">
          <span class="ux-rule-timeline__dot" aria-hidden="true"></span>
          <div class="ux-rule-timeline__body">
            <div class="ux-rule-timeline__top"><span>${esc(actor)}</span>
              <time class="ux-rule-timeline__state" datetime="${at.toISOString()}">${time.format(at)}</time>
            </div>
            ${changeRows(changes)}
            <p class="ux-rule-timeline__reason"><span class="ux-rule-timeline__state">Reason for change</span>${esc(note)}</p>
          </div>
        </article>`).join('')}
    </section>`).join('');
}

export function mountThresholds(root, ctx, getAdjustments, renderStatusHtml) {
  const { openDialogSmooth, closeDialogSmooth, showUxToast } = ctx;
  const saved = ctx.store.confidenceThresholds ??= new Map();
  const drafts = new Map();
  const history = [];
  let items = [];
  root.innerHTML = `
    <div class="ds-filter-bar ds-workspace-toolbar ux-rule-toolbar">
      <div class="ds-filter-bar__group">
        <ds-segmented value="facts" aria-label="Threshold category"></ds-segmented>
      </div>
      <div class="ds-filter-bar__actions">
        <ds-button variant="secondary" data-history>History</ds-button>
      </div>
    </div>
    <div class="ds-table-wrap ds-workspace-table ux-threshold-scroll" tabindex="0" role="region" aria-label="Confidence thresholds">
      <table class="ds-table" aria-label="Confidence thresholds">
        <thead><tr>
          <th scope="col" data-item-label></th><th scope="col">Threshold</th>
          <th scope="col"><ds-tooltip text="Share of sample cases that pass without manual review."><span tabindex="0">Auto-pass rate</span></ds-tooltip></th>
          <th scope="col"><ds-tooltip text="Share of auto-passed cases that match the verified answer."><span tabindex="0">Estimated accuracy</span></ds-tooltip></th>
        </tr></thead>
      </table>
      <div class="ux-float-bar-dock" data-actions hidden>
        <div class="ux-float-bar" role="region" aria-label="Threshold changes">
          <span class="ux-float-bar__context" role="status" data-summary></span>
          <ds-button variant="ghost" pill data-fix hidden></ds-button>
          <ds-button variant="danger" pill data-discard>Discard</ds-button>
          <ds-button variant="primary" pill data-save>Save changes</ds-button>
        </div>
      </div>
    </div>
    <ds-dialog class="ux-dialog" size="md" label="Save confidence thresholds" hide-close closedby="any" data-confirm>
      <div class="ux-form">
        <div class="ux-form" data-changes></div>
        <ds-textarea label="Reason for change *" rows="3" required placeholder="Explain why these thresholds are changing"></ds-textarea>
        <p class="ux-rt-scope">Only new cases in your company will use these thresholds. Existing cases keep their original thresholds, even when reanalysed.</p>
      </div>
      <div class="ux-dialog__footer" slot="footer">
        <ds-button variant="secondary" data-ux-dialog-close>Cancel</ds-button>
        <ds-button variant="primary" data-ux-confirm-submit disabled>Save changes</ds-button>
      </div>
    </ds-dialog>
    <ds-dialog class="ux-dialog" size="sm" label="Discard changes?" hide-close closedby="any" data-reset>
      <p class="ux-dialog__desc" data-ux-confirm-desc></p>
      <div class="ux-dialog__footer" slot="footer">
        <ds-button variant="secondary" data-ux-dialog-close>Cancel</ds-button>
        <ds-button variant="danger-solid" data-ux-confirm-submit>Discard changes</ds-button>
      </div>
    </ds-dialog>
    <ds-dialog variant="drawer" label="Threshold history" data-log closedby="any">
      <div class="ux-form" data-entries></div>
    </ds-dialog>`;

  const find = (selector) => root.querySelector(selector);
  const category = find('ds-segmented');
  const table = find('table');
  const save = find('[data-save]');
  const fix = find('[data-fix]');
  const reason = find('ds-textarea');
  const confirm = find('[data-confirm] [data-ux-confirm-submit]');
  const createDialog = dialog => createConfirmDialogController({ dialog, openDialogSmooth, closeDialogSmooth });
  const controller = createDialog(find('[data-confirm]'));
  const discard = createDialog(find('[data-reset]'));
  const baseline = key => saved.get(key) ?? DEFAULT_CONFIDENCE_THRESHOLD;
  const current = key => drafts.get(key) ?? baseline(key);
  const invalidItems = () => items.filter(item => !valid(current(item.key)));

  const disabledMetrics = `
    <td>—</td>
    <td>
      <div class="ds-table__cell-inline">
        <span>—</span>
        <ds-tooltip text="Enable this adjustment in Ratio Config to use its threshold.">
          <span tabindex="0">${renderStatusHtml(false)}</span>
        </ds-tooltip>
      </div>
    </td>`;
  const activeMetrics = metric('Auto-pass rate') + metric('Estimated accuracy');

  function syncActions() {
    const errors = invalidItems();
    const count = drafts.size;
    if (!count) reason.value = '';
    find('[data-actions]').hidden = !count;
    find('[data-summary]').textContent = `${count} unsaved change${count === 1 ? '' : 's'}`;
    save.disabled = Boolean(errors.length) || !count;
    fix.hidden = !errors.length;
    fix.textContent = `Fix ${errors.length} error${errors.length === 1 ? '' : 's'}`;
    category.options = Object.entries(categories).map(([value, title]) => {
      const total = items.filter(item => item.type === value).length;
      const errorsHere = errors.filter(item => item.type === value).length;
      const label = `${title} (${total})` + (errorsHere ? ` · ${errorsHere} error${errorsHere === 1 ? '' : 's'}` : '');
      return { value, label };
    });
  }

  function updateRow(row) {
    if (row.hasAttribute('data-inactive')) return;
    const { key, index } = row.dataset;
    const value = current(key);
    const changed = drafts.has(key);
    row.toggleAttribute('data-edited', changed);
    const undo = row.querySelector('[data-undo]').closest('ds-tooltip');
    undo.hidden = !changed;
    undo.text = `Restore ${baseline(key)}%`;
    if (!changed) undo.open = false;
    const isValid = valid(value);
    row.querySelector('ds-input').error = isValid ? '' : 'Enter 0–100%.';
    const values = isValid ? estimate(Number(index), value) : [];
    const original = changed && isValid ? estimate(Number(index), baseline(key)) : null;
    row.querySelectorAll('ds-progress').forEach((bar, i) => {
      const tooltip = bar.closest('ds-tooltip');
      const delta = tooltip.querySelector('[data-delta]');
      const after = isValid ? formatPercent(values[i]) : '—';
      bar.value = values[i] ?? 0;
      bar.nextElementSibling.textContent = after;
      delta.hidden = !original;
      tooltip.disabled = !original;
      if (!original) {
        tooltip.open = false;
        tooltip.text = '';
        delta.removeAttribute('tabindex');
        return;
      }
      const diff = Number((values[i] - original[i]).toFixed(2));
      const before = formatPercent(original[i]);
      delta.textContent = `${diff > 0 ? '+' : ''}${diff} pp`;
      tooltip.text = `${before} → ${after} · pp = percentage points`;
      delta.tabIndex = 0;
      delta.setAttribute('aria-label', tooltip.text);
    });
  }

  function render() {
    const facts = category.value === 'facts';
    find('[data-item-label]').textContent = facts ? 'Fact' : 'Adjustment';
    table.querySelectorAll('tbody').forEach(body => body.remove());
    for (const group of facts ? groups : ['Adjustments']) {
      const body = table.createTBody();
      const rows = items.filter(item => item.group === group);
      body.innerHTML = (facts ? `<tr><th colspan="4" scope="rowgroup">${esc(group)}</th></tr>` : '')
        + rows.map(({ key, name, index, disabled }) => `
          <tr data-key="${esc(key)}" data-index="${index}" ${disabled ? 'data-inactive' : ''}>
            <td>${esc(name)}</td>
            <td>
              <div class="ux-threshold-field">
                <ds-input type="number" stepper step="1" ${disabled ? 'disabled' : 'required'}
                  aria-label="${esc(name)} threshold (%)" value="${Number.isFinite(current(key)) ? current(key) : ''}"></ds-input>
                <span aria-hidden="true">%</span>
                ${disabled ? '' : `<ds-tooltip hidden>
                  <ds-button icon-only variant="ghost" data-undo aria-label="Undo change to ${esc(name)}">${ICON_UNDO}</ds-button>
                </ds-tooltip>`}
              </div>
            </td>
            ${disabled ? disabledMetrics : activeMetrics}
          </tr>`).join('');
      if (!rows.length) body.innerHTML = '<tr><td colspan="4">No adjustments available.</td></tr>';
      body.querySelectorAll('[data-key]').forEach(updateRow);
    }
    find('.ux-threshold-scroll').scrollTop = 0;
    syncActions();
  }

  function refresh() {
    items = [
      ...factTypes.map(({ id, title, group }, index) => ({ key: 'fact-' + id, name: title, group, index, type: 'facts' })),
      ...getAdjustments().map(({ id, name, enabled }, index) => ({
        key: 'adjustment-' + id, name, group: 'Adjustments', index, type: 'adjustments', disabled: !enabled,
      })),
    ];
    for (const key of drafts.keys()) {
      if (!items.some(item => item.key === key && !item.disabled)) drafts.delete(key);
    }
    render();
  }

  category.addEventListener('ds-change', render);
  table.addEventListener('ds-input', event => {
    const row = event.target.closest('[data-key]');
    if (!row || row.hasAttribute('data-inactive')) return;
    const key = row.dataset.key;
    const wasEdited = drafts.has(key);
    const raw = String(event.detail.value).trim();
    const value = raw ? Number(raw) : NaN;
    if (value === baseline(key)) drafts.delete(key);
    else drafts.set(key, value);
    updateRow(row);
    syncActions();
    if (!wasEdited && drafts.has(key)) {
      event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });

  table.addEventListener('click', event => {
    const undo = event.target.closest('[data-undo]');
    if (!undo) return;
    const row = undo.closest('[data-key]');
    drafts.delete(row.dataset.key);
    const input = row.querySelector('ds-input');
    input.value = String(baseline(row.dataset.key));
    updateRow(row);
    syncActions();
    input.focus();
  });

  fix.addEventListener('click', async () => {
    const errors = invalidItems();
    const error = errors.find(item => item.type === category.value) ?? errors[0];
    if (!error) return;
    if (category.value !== error.type) {
      category.value = error.type;
      render();
    }
    const input = table.querySelector(`[data-key="${CSS.escape(error.key)}"] ds-input`);
    await input.updateComplete;
    if (!input.isConnected) return;
    input.scrollIntoView({ block: 'center', inline: 'nearest' });
    input.focus();
  });

  function finishEditing() {
    drafts.clear();
    table.querySelectorAll('[data-edited]').forEach(row => {
      row.querySelector('ds-input').value = String(baseline(row.dataset.key));
      updateRow(row);
    });
    syncActions();
  }

  find('[data-discard]').addEventListener('click', () => discard.open({
    description: 'All unsaved thresholds in Facts and Adjustments will return to their last saved values.',
    onConfirm: finishEditing,
  }));

  reason.addEventListener('ds-input', () => { confirm.disabled = !reason.value.trim(); });
  save.addEventListener('click', () => {
    const changes = items.filter(item => drafts.has(item.key)).map(({ key, name, type }) => ({
      key, name, type, before: baseline(key), after: drafts.get(key),
    }));
    find('[data-changes]').innerHTML = changeRows(changes);
    confirm.disabled = !reason.value.trim();
    controller.open({ onConfirm: () => {
      const note = reason.value.trim();
      if (!note) return;
      changes.forEach(({ key, after }) => saved.set(key, after));
      history.unshift({ changes, note, actor: ctx.fn.getCurrentAccount().name, at: new Date() });
      finishEditing();
      showUxToast('Thresholds saved for new cases');
    } });
  });

  find('[data-history]').addEventListener('click', () => {
    find('[data-entries]').innerHTML = timeline(history);
    openDialogSmooth(find('[data-log]'));
  });
  return { refresh };
}
