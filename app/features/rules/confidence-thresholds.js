import { distributionHtml, updateDistribution } from './question-distribution.js';
import { DEFAULT_CONFIDENCE_THRESHOLD, DEFAULT_QUESTION_LIMIT } from '../../data/constants.js';
import { factTypes, groups } from '../../data/fact-types.js';
import { ICON_HELP, ICON_EDIT_CASE } from '../../data/icons.js';
import { esc, renderRingMeterHtml } from '../../shared/formatters.js';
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
const indicators = [
  { label: 'Auto-pass rate', help: 'Share of AI results used automatically without asking a reviewer.' },
  { label: 'Estimated accuracy', help: 'Share of automatically accepted results that match the verified answers in sample cases.' },
  { label: 'Questions / case', help: 'Average questions a reviewer would answer per case. Each filled dot represents one question.' },
];
const indicatorLabel = ({ label, help }) => `
  <span class="ds-table__th-content">${label}
    <ds-tooltip text="${help}">
      <span class="ux-threshold-help" tabindex="0" role="img" aria-label="${help}">${ICON_HELP}</span>
    </ds-tooltip>
  </span>`;

// Prototype fixture: two AI results per enabled item per case, one question per held result.
function previewEstimates(items, current) {
  let results = 0, accepted = 0, correct = 0;
  for (const { key, index, disabled } of items) {
    if (disabled) continue;
    const threshold = current(key);
    if (!valid(threshold)) return [];
    const [pass, accuracy] = estimate(index, threshold);
    results += 2;
    accepted += 2 * pass / 100;
    correct += 2 * pass / 100 * accuracy / 100;
  }
  if (!results) return [];
  return [100 * accepted / results, accepted ? 100 * correct / accepted : NaN, results - accepted]
    .map(value => Number(value.toFixed(2)));
}

function updateQuestionDots(grid, value) {
  const side = Math.max(3, Math.ceil(Math.sqrt(value)));
  if (grid.childElementCount !== side * side) {
    grid.style.setProperty('--columns', side);
    grid.innerHTML = '<span></span>'.repeat(side * side);
  }
  Array.from(grid.children).forEach((dot, index) => {
    dot.style.setProperty('--filled', Math.min(1, Math.max(0, value - index)) * 100 + '%');
  });
}

function updateEstimate(card, value, saved) {
  const output = card.querySelector('[data-estimate]');
  const ring = card.querySelector('.ux-ring-meter');
  const graphic = ring ?? card.querySelector('.ux-threshold-dots');
  const badge = card.querySelector('ds-badge');
  const available = Number.isFinite(value);
  const display = available ? (ring ? formatPercent(value) : String(value)) : '—';
  if (output.textContent !== display) output.textContent = display;
  const diff = Number((value - saved).toFixed(2));
  badge.hidden = !diff;
  if (diff) {
    const delta = `${diff > 0 ? '+' : ''}${diff}${ring ? ' pp' : ''}`;
    if (badge.textContent !== delta) badge.textContent = delta;
    badge.setAttribute('aria-label', `${delta} compared with saved thresholds`);
  }
  graphic.hidden = !available;
  if (!available) return;
  if (ring) {
    ring.dataset.empty = String(value === 0);
    ring.querySelector('.ux-ring-meter__arc').setAttribute('stroke-dashoffset', 100 - value);
  } else {
    updateQuestionDots(graphic, value);
  }
}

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
  return Object.entries({ ...categories, limit: 'Clarify' }).map(([type, label]) => {
    const unit = type === 'limit' ? '' : '%';
    const rows = changes.filter(change => change.type === type);
    return rows.length ? `<div class="ux-field">
      <span class="ux-rule-timeline__state">${label}</span>
      ${rows.map(({ name, before, after }) => `
        <div class="ux-threshold-change"><span>${esc(name)}</span>
          <span class="ux-num">${before}${unit} → <span>${after}${unit}</span></span>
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
            ${note ? `<p class="ux-rule-timeline__reason"><span class="ux-rule-timeline__state">Reason for change</span>${esc(note)}</p>` : ''}
          </div>
        </article>`).join('')}
    </section>`).join('');
}

export function mountThresholds(root, ctx, getAdjustments, renderStatusHtml) {
  const { openDialogSmooth, closeDialogSmooth, showUxToast } = ctx;
  const saved = ctx.store.confidenceThresholds ??= new Map();
  let draft = null;
  const history = [];
  let items = [];
  root.innerHTML = `
    <section class="ux-threshold-overview" aria-label="Estimated impact across facts and adjustments">
      <div class="ux-qual-kpis" aria-live="polite" aria-atomic="true">
        ${indicators.map((indicator, i) => `
          <div class="ux-qual-kpi">
            ${indicatorLabel(indicator)}
            <div class="ux-qual-kpi__metric-row">
              <span class="ux-qual-kpi__val ux-num" data-estimate></span>
              <ds-badge class="ux-num" pill tone="default" hidden></ds-badge>
            </div>
            ${i === 2 ? '<span class="ux-threshold-dots" aria-hidden="true"></span>'
              : renderRingMeterHtml(100, { tone: i === 0 ? 'neutral' : 'info' })}
          </div>`).join('')}
      </div>
    </section>
    ${distributionHtml}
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
          <th scope="col">${indicatorLabel(indicators[0])}</th>
          <th scope="col">${indicatorLabel(indicators[1])}</th>
          <th scope="col" aria-label="Actions"></th>
        </tr></thead>
      </table>
    </div>
    <ds-dialog class="ux-dialog" size="md" label="Save confidence threshold" hide-close closedby="any" data-confirm>
      <div class="ux-form">
        <div class="ux-form" data-changes></div>
        <ds-textarea label="Reason for change *" rows="3" required placeholder="Explain why this threshold is changing"></ds-textarea>
      </div>
      <div class="ux-dialog__footer" slot="footer">
        <ds-button variant="secondary" data-ux-dialog-close>Cancel</ds-button>
        <ds-button variant="primary" data-ux-confirm-submit disabled>Save</ds-button>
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
  const estimates = root.querySelectorAll('.ux-threshold-overview .ux-qual-kpi');
  const table = find('table');
  const reason = find('ds-textarea');
  const confirm = find('[data-confirm] [data-ux-confirm-submit]');
  const createDialog = dialog => createConfirmDialogController({ dialog, openDialogSmooth, closeDialogSmooth });
  const controller = createDialog(find('[data-confirm]'));
  const discard = createDialog(find('[data-reset]'));
  const limitInput = find('#question-limit');
  const limitSave = find('[data-limit-save]');
  const limitCancel = find('[data-limit-cancel]');
  const savedLimit = () => ctx.store.questionLimit ?? DEFAULT_QUESTION_LIMIT;
  const baseline = key => key === 'limit' ? savedLimit() : saved.get(key) ?? DEFAULT_CONFIDENCE_THRESHOLD;
  const validLimit = n => Number.isInteger(n) && n >= 0 && n <= 25;
  const current = key => draft?.key === key ? draft.value : baseline(key);
  const dirty = () => draft && draft.value !== baseline(draft.key);

  const disabledMetrics = `
    <td>—</td><td>—</td>
    <td>
      <ds-tooltip text="Enable this adjustment in Ratio Config to use its threshold.">
        <span tabindex="0">${renderStatusHtml(false)}</span>
      </ds-tooltip>
    </td>`;
  const activeMetrics = metric(indicators[0].label) + metric(indicators[1].label);

  function syncOverview() {
    const editingLimit = draft?.type === 'limit';
    limitInput.disabled = Boolean(draft && !editingLimit);
    if (!editingLimit) limitInput.value = String(savedLimit());
    limitInput.error = editingLimit && !validLimit(draft.value) ? 'Enter 0–25' : '';
    limitCancel.hidden = limitSave.hidden = !editingLimit;
    limitSave.disabled = !editingLimit || !validLimit(draft.value) || !dirty();
    const preview = previewEstimates(items, current);
    const savedPreview = dirty() ? previewEstimates(items, baseline) : preview;
    updateDistribution(find('.ux-question-chart__plot'), preview[2] ?? savedPreview[2],
      validLimit(current('limit')) ? current('limit') : savedLimit());
    estimates.forEach((card, i) => updateEstimate(card, preview[i], savedPreview[i]));
  }

  function updateRow(row) {
    if (row.hasAttribute('data-inactive')) return;
    const { key, index } = row.dataset;
    const value = current(key);
    const editing = draft?.key === key;
    const changed = editing && dirty();
    const isValid = valid(value);
    row.toggleAttribute('data-editing', editing);
    row.querySelector('[data-value]').textContent = formatPercent(baseline(key));
    row.querySelector('[data-save]').disabled = !changed || !isValid;
    const input = row.querySelector('ds-input');
    input.error = isValid ? '' : 'Enter 0–100%.';
    if (!editing) input.value = String(baseline(key));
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
      body.innerHTML = (facts ? `<tr><th colspan="5" scope="rowgroup">${esc(group)}</th></tr>` : '')
        + rows.map(({ key, name, index, disabled }) => `
          <tr data-key="${esc(key)}" data-index="${index}" ${disabled ? 'data-inactive' : ''}>
            <td>${esc(name)}</td>
            <td>
              <span data-value>${formatPercent(baseline(key))}</span>
              ${disabled ? '' : `<div class="ux-threshold-field">
                <ds-input type="number" stepper step="1" required
                  aria-label="${esc(name)} threshold (%)" value="${Number.isFinite(current(key)) ? current(key) : ''}"></ds-input>
                <span aria-hidden="true">%</span>
              </div>`}
            </td>
            ${disabled ? disabledMetrics : `${activeMetrics}
              <td>
                <ds-tooltip text="Edit threshold" data-edit>
                  <ds-button icon-only variant="ghost" aria-label="Edit ${esc(name)} threshold">${ICON_EDIT_CASE}</ds-button>
                </ds-tooltip>
                <div class="ds-table__cell-inline">
                  <ds-button variant="ghost" data-cancel>Cancel</ds-button>
                  <ds-button variant="primary" data-save>Save</ds-button>
                </div>
              </td>`}
          </tr>`).join('');
      if (!rows.length) body.innerHTML = '<tr><td colspan="5">No adjustments available.</td></tr>';
      body.querySelectorAll('[data-key]').forEach(updateRow);
    }
    find('.ux-threshold-scroll').scrollTop = 0;
    syncOverview();
  }

  function refresh() {
    items = [
      ...factTypes.map(({ id, title, group }, index) => ({ key: 'fact-' + id, name: title, group, index, type: 'facts' })),
      ...getAdjustments().map(({ id, name, enabled }, index) => ({
        key: 'adjustment-' + id, name, group: 'Adjustments', index, type: 'adjustments', disabled: !enabled,
      })),
    ];
    if (draft && draft.type !== 'limit' && !items.some(item => item.key === draft.key && !item.disabled)) finishEditing();
    category.options = Object.entries(categories).map(([value, title]) => ({
      value, label: `${title} (${items.filter(item => item.type === value).length})`,
    }));
    render();
  }

  function finishEditing(focus = false) {
    const row = table.querySelector('[data-editing]');
    draft = null;
    reason.value = '';
    if (row) {
      updateRow(row);
      if (focus) row.querySelector('[data-edit] ds-button').focus();
    }
    syncOverview();
  }

  function switchEditor(next) {
    const proceed = () => {
      if (draft) finishEditing();
      next();
    };
    if (!dirty()) return proceed();
    discard.open({
      description: `Discard your unsaved change to ${draft.name}?`,
      onConfirm: proceed,
    });
  }

  function editLimit() {
    if (limitInput.disabled) return;
    const value = limitInput.value.trim() ? Number(limitInput.value) : NaN;
    draft = value === savedLimit() ? null : { key: 'limit', name: 'Max questions / case', type: 'limit', value };
    if (!draft) reason.value = '';
    syncOverview();
  }
  limitInput.addEventListener('ds-input', editLimit);
  limitInput.addEventListener('ds-change', editLimit);
  limitCancel.addEventListener('click', () => finishEditing());
  limitSave.addEventListener('click', confirmChange);

  category.addEventListener('ds-change', event => {
    if (draft?.type === 'limit') return render();
    const target = event.detail.value;
    if (draft) category.value = draft.type;
    switchEditor(() => {
      category.value = target;
      render();
    });
  });

  table.addEventListener('ds-input', event => {
    const row = event.target.closest('[data-editing]');
    if (!row || draft?.key !== row.dataset.key) return;
    const raw = String(event.detail.value).trim();
    draft.value = raw ? Number(raw) : NaN;
    updateRow(row);
    syncOverview();
  });

  table.addEventListener('click', event => {
    const row = event.target.closest('[data-key]:not([data-inactive])');
    if (!row) return;
    if (event.target.closest('[data-cancel]')) return finishEditing(true);
    if (event.target.closest('[data-save]')) return confirmChange();
    if (!event.target.closest('[data-edit], [data-value]')) return;
    switchEditor(() => {
      const { key } = row.dataset;
      const { name, type } = items.find(item => item.key === key);
      draft = { key, name, type, value: baseline(key) };
      syncOverview();
      row.querySelector('[data-edit]').open = false;
      updateRow(row);
      const input = row.querySelector('ds-input');
      input.focus();
      input.select();
    });
  });

  table.addEventListener('keydown', event => {
    if (!event.target.closest('[data-editing]')) return;
    if (event.key === 'Escape') finishEditing(true);
    if (event.key === 'Enter' && event.composedPath()[0].matches('input')) {
      event.preventDefault();
      confirmChange();
    }
  });

  reason.addEventListener('ds-input', () => { confirm.disabled = !reason.value.trim(); });
  function confirmChange() {
    if (!dirty()) return;
    const { key, name, type, value: after } = draft;
    const isLimit = type === 'limit';
    if (!(isLimit ? validLimit(after) : valid(after))) return;
    const changes = [{ key, name, type, before: baseline(key), after }];
    const save = note => {
      if (isLimit) ctx.store.questionLimit = after;
      else saved.set(key, after);
      history.unshift({ changes, note, actor: ctx.fn.getCurrentAccount().name, at: new Date() });
      finishEditing(true);
      if (isLimit) limitInput.focus();
      showUxToast(isLimit ? 'Question limit saved' : 'Threshold saved for new cases');
    };
    if (isLimit) return save();
    find('[data-changes]').innerHTML = changeRows(changes);
    confirm.disabled = !reason.value.trim();
    controller.open({ label: 'Save confidence threshold', onConfirm: () => {
      const note = reason.value.trim();
      if (note) save(note);
    } });
  }

  find('[data-history]').addEventListener('click', () => {
    find('[data-entries]').innerHTML = timeline(history);
    openDialogSmooth(find('[data-log]'));
  });
  return { refresh };
}
