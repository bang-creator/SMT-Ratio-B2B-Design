import { peerActivity } from '../../data/recent-changes.js';
const CATEGORY_OPTIONS = [
  { value: 'Accounts', label: 'Accounts' },
  { value: 'Assignments', label: 'Assignments' },
  { value: 'Analysis', label: 'Analysis' }
];

const ACTIVITY_FIXTURES = Object.freeze([
  { time: '12 min ago', actor: 'Thai Bang', action: 'Role changed', category: 'Accounts', target: 'Minh Tran', before: 'Staff', after: 'Manager' },
  { time: '34 min ago', actor: 'Minh Tran', action: 'Assignment added', category: 'Assignments', target: 'CASE-2026-0148', before: 'Unassigned', after: 'Lan Pham' },
  { time: '1 hr ago', actor: 'Lan Pham', action: 'Analysis canceled', category: 'Analysis', target: 'CASE-2026-0143', before: 'Running', after: 'Canceled' },
  { time: '2 hrs ago', actor: 'Thai Bang', action: 'Account created', category: 'Accounts', target: 'Mai Nguyen', before: '—', after: 'Active' },
  { time: '3 hrs ago', actor: 'Thai Bang', action: 'Account disabled', category: 'Accounts', target: 'Quang Vo', before: 'Active', after: 'Disabled' },
  { time: '4 hrs ago', actor: 'Thai Bang', action: 'Account reactivated', category: 'Accounts', target: 'Duc Le', before: 'Disabled', after: 'Active' },
  { time: 'Yesterday, 16:18', actor: 'Minh Tran', action: 'Assignment removed', category: 'Assignments', target: 'CASE-2026-0138', before: 'Mai Nguyen', after: 'Unassigned' },
  { time: 'Yesterday, 14:06', actor: 'Thai Bang', action: 'Account deleted', category: 'Accounts', target: 'Bao Nguyen', before: 'Active', after: 'Deleted' },
  { time: 'Yesterday, 11:42', actor: 'Lan Pham', action: 'Assignment added', category: 'Assignments', target: 'CASE-2026-0129', before: 'Unassigned', after: 'Mai Nguyen' },
  { time: 'Yesterday, 09:15', actor: 'Minh Tran', action: 'Analysis canceled', category: 'Analysis', target: 'CASE-2026-0122', before: 'Running', after: 'Canceled' }
]);

const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const getVisibleEvents = (state) => {
  const query = state.query.toLowerCase();
  return [...peerActivity, ...ACTIVITY_FIXTURES].filter((event) => {
    const matchesQuery = !query
      || event.actor.toLowerCase().includes(query)
      || event.target.toLowerCase().includes(query);
    const matchesCategory = !state.category || event.category === state.category;
    return matchesQuery && matchesCategory;
  });
};

const renderRows = (root, state) => {
  const tbody = root.querySelector('[data-admin-activity-tbody]');
  const count = root.querySelector('[data-admin-activity-count]');
  if (!tbody || !count) return;

  const events = getVisibleEvents(state);
  count.textContent = `${events.length} event${events.length === 1 ? '' : 's'}`;
  if (!events.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="ux-admin-empty">
            <strong>No activity found</strong>
            <span>Clear a filter or try a different search.</span>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = events.map((event) => `
    <tr>
      <td><time class="ux-admin-activity-time">${escapeHtml(event.time)}</time></td>
      <td>${escapeHtml(event.actor)}</td>
      <td>${escapeHtml(event.action)}${event.draftId
        ? `<div class="ux-admin-activity-time">${escapeHtml(event.draftLabel)} · Step ${event.step}</div>`
        : ''}</td>
      <td class="ux-admin-activity-target">${escapeHtml(event.target)}</td>
      <td>
        <span class="ux-admin-activity-change">
          <span class="ux-admin-activity-change__before">${escapeHtml(event.before)}</span>
          <span class="ux-admin-activity-change__arrow" aria-hidden="true">→</span>
          <span class="ux-admin-activity-change__after">${escapeHtml(event.after)}</span>
        </span>
      </td>
    </tr>
  `).join('');
};

export const createActivityLogController = () => {
  const state = { query: '', category: '' };
  let root = null;

  const render = () => {
    if (!root) return;
    root.innerHTML = `
      <div class="ds-filter-bar ds-workspace-toolbar ux-rule-toolbar ux-admin-activity-toolbar" role="toolbar" aria-label="Activity log controls">
        <div class="ds-filter-bar__group">
          <ds-input type="search" pill clearable value="${escapeHtml(state.query)}" placeholder="Search person or case ID" aria-label="Search activity by person or case ID" data-admin-activity-search></ds-input>
          <ds-select variant="filter" clearable placeholder="Category" aria-label="Filter activity by category" data-admin-activity-category></ds-select>
        </div>
        <div class="ux-admin-table-meta" aria-live="polite"><span data-admin-activity-count></span></div>
      </div>
      <div class="ds-table-wrap ds-workspace-table ux-admin-table-wrap" tabindex="0" role="region" aria-label="Activity log table">
        <table class="ds-table ux-admin-table ux-admin-activity-table" aria-label="Activity log">
          <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Change</th></tr></thead>
          <tbody data-admin-activity-tbody></tbody>
        </table>
      </div>
    `;
    const category = root.querySelector('[data-admin-activity-category]');
    if (category) {
      category.options = CATEGORY_OPTIONS;
      category.value = state.category;
    }
    renderRows(root, state);
  };

  return {
    mount(nextRoot) {
      root = nextRoot;
      render();
    },
    setQuery(value) {
      state.query = String(value).trim();
      renderRows(root, state);
    },
    setCategory(value) {
      state.category = String(value).trim();
      renderRows(root, state);
    }
  };
};
