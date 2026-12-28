import { avatarSrc } from '../../shared/avatar.js';
import { ICON_CLOSE_SM } from '../../data/icons.js';
import { STAGE_META } from '../../data/constants.js';

const ASSIGNMENT_FIXTURES = Object.freeze([
  { caseId: 'CASE-2026-0148', plate: '51K-892.41', stage: 'Select scenario', assignees: ['minh-tran'] },
  { caseId: 'CASE-2026-0147', plate: '30A-451.28', stage: 'Negotiating', assignees: ['thai-bang', 'minh-tran'] },
  { caseId: 'CASE-2026-0146', plate: '75A-113.09', stage: 'Needs input', assignees: ['lan-pham'] },
  { caseId: 'CASE-2026-0145', plate: '29H-672.50', stage: 'Settled', assignees: ['mai-nguyen'] },
  { caseId: 'CASE-2026-0144', plate: '51F-204.68', stage: 'Reviewing', assignees: [] },
  { caseId: 'CASE-2026-0143', plate: '51B-447.06', stage: 'Select scenario', assignees: ['thai-bang'] },
  { caseId: 'CASE-2026-0142', plate: '43A-780.34', stage: 'Negotiating', assignees: ['minh-tran', 'mai-nguyen'] },
  { caseId: 'CASE-2026-0141', plate: '30G-145.86', stage: 'Needs input', assignees: ['lan-pham', 'mai-nguyen'] }
]);

const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const readValue = (event) => String(event.detail?.value ?? event.target?.value ?? '').trim();

const getActiveAccounts = (getAccounts) => getAccounts()
  .filter((account) => account.status === 'Active');

const createAssignments = () => ASSIGNMENT_FIXTURES.map((assignment) => ({
  ...assignment,
  assignees: [...assignment.assignees]
}));

const getAssigneeLabel = (assignment, accounts) => {
  if (!assignment.assignees.length) return '<span class="ux-admin-assignment-unassigned">Unassigned</span>';

  return assignment.assignees.map((id) => {
    const account = accounts.find((item) => item.id === id);
    return account ? escapeHtml(account.name) : '';
  }).filter(Boolean).join('<span class="ux-admin-assignment-separator">, </span>');
};

const getAssigneeText = (assignment, accounts) => assignment.assignees.map((id) => {
  const account = accounts.find((item) => item.id === id);
  return account?.name || '';
}).filter(Boolean).join(', ') || 'Unassigned';

const getStageInfo = (stage) => STAGE_META[stage]
  || Object.values(STAGE_META).find((meta) => meta.label === stage)
  || { label: stage, badge: 'neutral' };

const getVisibleAssignments = (state, accounts, assignments) => {
  const query = state.query.toLowerCase();

  return assignments.filter((assignment) => {
    const matchesQuery = !query
      || assignment.caseId.toLowerCase().includes(query)
      || assignment.plate.toLowerCase().includes(query);
    const matchesAssignee = !state.assignee
      || (state.assignee === 'unassigned'
        ? assignment.assignees.length === 0
        : assignment.assignees.includes(state.assignee));

    return matchesQuery && matchesAssignee;
  });
};

const renderWorkload = (root, accounts, workloadAdjustments) => {
  const workload = root.querySelector('[data-admin-workload]');
  if (!workload) return;

  workload.innerHTML = accounts.map((account) => `
    <div class="ux-admin-workload-item" aria-label="${escapeHtml(account.name)}: ${escapeHtml(Number(account.activeCases) + (workloadAdjustments.get(account.id) || 0))} active cases">
      <img class="ds-avatar" alt="" src="${avatarSrc(account.name)}">
      <span class="ux-admin-workload-name">${escapeHtml(account.name)}</span>
      <ds-badge tone="neutral">${escapeHtml(Number(account.activeCases) + (workloadAdjustments.get(account.id) || 0))}</ds-badge>
    </div>
  `).join('');
};

const renderRows = (root, state, accounts, assignments) => {
  const tbody = root.querySelector('[data-admin-assignment-tbody]');
  const count = root.querySelector('[data-admin-assignment-count]');
  if (!tbody || !count) return;

  const visibleAssignments = getVisibleAssignments(state, accounts, assignments);
  count.textContent = `${visibleAssignments.length} case${visibleAssignments.length === 1 ? '' : 's'}`;

  const selectionCount = root.querySelector('[data-admin-assignment-selection-count]');
  const selectionActions = root.querySelector('[data-admin-assignment-selection-actions]');
  const selectedCount = state.selectedCaseIds.size;
  if (selectionCount) selectionCount.textContent = `${selectedCount} selected`;
  if (selectionActions) selectionActions.hidden = selectedCount === 0;

  if (!visibleAssignments.length) {
    const selectAll = root.querySelector('[data-assign-select-all]');
    if (selectAll) {
      selectAll.checked = false;
      selectAll.indeterminate = false;
    }
    tbody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="ux-admin-empty">
            <strong>No cases found</strong>
            <span>Try a different search or assignee.</span>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = visibleAssignments.map((assignment) => {
    const stageInfo = getStageInfo(assignment.stage);
    const assigneeText = getAssigneeText(assignment, accounts);
    return `
    <tr data-assignment-row="${escapeHtml(assignment.caseId)}" class="${state.openCaseId === assignment.caseId ? 'is-selected' : ''}" tabindex="0" aria-selected="${state.openCaseId === assignment.caseId}">
      <td class="ux-admin-selection-cell"><ds-checkbox data-assign-select="${escapeHtml(assignment.caseId)}" ${state.selectedCaseIds.has(assignment.caseId) ? 'checked' : ''} aria-label="Select ${escapeHtml(assignment.caseId)}"></ds-checkbox></td>
      <td title="${escapeHtml(assignment.caseId)}"><span class="ux-admin-case-id">${escapeHtml(assignment.caseId)}</span></td>
      <td title="${escapeHtml(assignment.plate)}">${escapeHtml(assignment.plate)}</td>
      <td title="${escapeHtml(stageInfo.label || assignment.stage)}"><ds-badge tone="${escapeHtml(stageInfo.badge || 'neutral')}">${escapeHtml(stageInfo.label || assignment.stage)}</ds-badge></td>
      <td title="${escapeHtml(assigneeText)}">${getAssigneeLabel(assignment, accounts)}</td>
    </tr>
  `;
  }).join('');

  const selectAll = root.querySelector('[data-assign-select-all]');
  if (selectAll) {
    const selectedVisibleCount = visibleAssignments.filter((assignment) => state.selectedCaseIds.has(assignment.caseId)).length;
    selectAll.checked = visibleAssignments.length > 0 && selectedVisibleCount === visibleAssignments.length;
    selectAll.indeterminate = selectedVisibleCount > 0 && selectedVisibleCount < visibleAssignments.length;
  }
};

const setSelectOptions = (root, accounts) => {
  const select = root.querySelector('[data-admin-assignee-filter]');
  if (!select) return;

  select.options = [
    ...accounts.map((account) => ({ value: account.id, label: account.name })),
    { value: 'unassigned', label: 'Unassigned' }
  ];
};

const getPanel = (root) => root.closest('.ux-admin-workspace')?.querySelector('[data-admin-account-panel]');

const getOpenAssignment = (state, assignments) => assignments.find(
  (assignment) => assignment.caseId === state.openCaseId
);

const getPeople = (state, accounts) => {
  const query = state.peopleQuery.toLowerCase();

  return [...accounts]
    .filter((account) => !query
      || account.name.toLowerCase().includes(query)
      || String(account.email ?? '').toLowerCase().includes(query))
    .sort((left, right) => {
      const leftSelected = state.draftAssignees.includes(left.id);
      const rightSelected = state.draftAssignees.includes(right.id);
      if (leftSelected !== rightSelected) return leftSelected ? -1 : 1;
      return left.name.localeCompare(right.name);
    });
};

const getBulkCaseSummary = (assignments) => {
  const visibleIds = assignments.map((assignment) => assignment.caseId);
  if (visibleIds.length <= 2) return visibleIds.join(' · ');
  return `${visibleIds.slice(0, 2).join(' · ')} +${visibleIds.length - 2} more`;
};

const renderPeopleList = (panel, state, accounts) => {
  const list = panel.querySelector('[data-admin-assignee-list]');
  const selectedCount = panel.querySelector('[data-admin-selected-count]');
  const warning = panel.querySelector('[data-admin-assignment-warning]');
  if (!list || !selectedCount || !warning) return;

  const selectedActiveCount = accounts.filter((account) => state.draftAssignees.includes(account.id)).length;
  selectedCount.textContent = `${selectedActiveCount} selected`;
  warning.hidden = state.panelMode === 'bulk' || selectedActiveCount !== 0;

  const saveButton = panel.querySelector('[data-admin-assignment-save]');
  if (saveButton) saveButton.disabled = state.panelMode === 'bulk' && selectedActiveCount === 0;

  const people = getPeople(state, accounts);
  list.innerHTML = people.length ? people.map((account) => {
    const isSelected = state.draftAssignees.includes(account.id);
    return `
      <ds-list-item class="ux-admin-assignee-option" data-admin-assignee-option="${escapeHtml(account.id)}" tabindex="0">
        <span class="ux-admin-assignee-person" title="${escapeHtml(account.name)}">
          <span class="ux-admin-assignee-name">${escapeHtml(account.name)}</span>
          <span class="ux-admin-assignee-email" title="${escapeHtml(account.email)}">${escapeHtml(account.email)}</span>
        </span>
        <ds-checkbox slot="action" data-admin-assignee-id="${escapeHtml(account.id)}" ${isSelected ? 'checked' : ''} aria-label="${isSelected ? 'Remove' : 'Add'} ${escapeHtml(account.name)}"></ds-checkbox>
      </ds-list-item>
    `;
  }).join('') : `
    <div class="ux-admin-assignee-empty">No active people found.</div>
  `;
};

const renderPanel = (panel, state, accounts) => {
  const assignment = state.openCaseId
    ? state.assignments.find((item) => item.caseId === state.openCaseId)
    : null;
  const bulkAssignments = state.bulkCaseIds
    .map((caseId) => state.assignments.find((item) => item.caseId === caseId))
    .filter(Boolean);
  if (!panel || (state.panelMode === 'single' && !assignment) || (state.panelMode === 'bulk' && !bulkAssignments.length)) return;

  const isBulk = state.panelMode === 'bulk';

  panel.innerHTML = `
    <div class="ux-rule-detail__head">
      <div class="ux-rule-detail__head-top">
        <span class="ux-rule-detail__eyebrow">${isBulk ? 'Bulk assignment' : 'Assignment'}</span>
        <ds-button variant="ghost" icon-only type="button" data-admin-assignment-close aria-label="Close assignment panel" title="Close">${ICON_CLOSE_SM}</ds-button>
      </div>
      <h2 class="ux-rule-detail__title">${isBulk ? `Assign to ${bulkAssignments.length} cases` : escapeHtml(assignment.caseId)}</h2>
    </div>
    <div class="ux-rule-detail__scroll ds-scrollbar">
      ${isBulk ? `
        <div class="ux-admin-assignment-bulk-context">
          <span class="ux-admin-assignment-context-label">Selected cases</span>
          <span class="ux-admin-assignment-context-value">${escapeHtml(getBulkCaseSummary(bulkAssignments))}</span>
          <p>Each selected person will be added to every selected case. Existing assignees stay.</p>
        </div>
      ` : `
        <div class="ux-admin-assignment-context">
          <div>
            <span class="ux-admin-assignment-context-label">Plate</span>
            <span class="ux-admin-assignment-context-value">${escapeHtml(assignment.plate)}</span>
          </div>
          <div>
            <span class="ux-admin-assignment-context-label">Stage</span>
            <span class="ux-admin-assignment-context-value">${escapeHtml(assignment.stage)}</span>
          </div>
        </div>
      `}
      <section class="ux-admin-assignees">
        <div class="ux-admin-assignee-heading">
          <h3>Assignees</h3>
          <span data-admin-selected-count>0 selected</span>
        </div>
        <ds-input data-admin-assignee-search label="Search people" placeholder="Name or email" value="${escapeHtml(state.peopleQuery)}" clearable></ds-input>
        <ds-list variant="structured" class="ux-admin-assignee-list" data-admin-assignee-list></ds-list>
      </section>
    </div>
    <div class="ux-rule-detail__footer">
      <span class="ux-admin-assignment-warning" data-admin-assignment-warning hidden>This case will be unassigned.</span>
      <div class="ux-rule-detail__footer-actions">
        <ds-button variant="secondary" type="button" data-admin-assignment-cancel>Cancel</ds-button>
        <ds-button variant="primary" type="button" data-admin-assignment-save${isBulk ? ' disabled' : ''}>${isBulk ? `Assign to ${bulkAssignments.length} cases` : 'Save'}</ds-button>
      </div>
    </div>
  `;
  renderPeopleList(panel, state, accounts);
};

const render = (root, state, getAccounts) => {
  const accounts = getActiveAccounts(getAccounts);
  const search = root.querySelector('[data-admin-assignment-search]');
  const select = root.querySelector('[data-admin-assignee-filter]');
  if (search) search.value = state.query;
  renderWorkload(root, accounts, state.workloadAdjustments);
  setSelectOptions(root, accounts);
  if (select) select.value = state.assignee;
  renderRows(root, state, accounts, state.assignments);
};

export const createAssignmentsController = ({ getAccounts }) => {
  const state = {
    query: '',
    assignee: '',
    openCaseId: '',
    panelMode: '',
    bulkCaseIds: [],
    selectedCaseIds: new Set(),
    peopleQuery: '',
    draftAssignees: [],
    assignments: createAssignments(),
    workloadAdjustments: new Map()
  };
  let mountedRoot = null;
  let mountedWorkspace = null;

  const focusPeopleSearch = () => {
    mountedWorkspace?.querySelector('[data-admin-assignee-search]')?.focus();
  };

  const closePanel = () => {
    const panel = mountedRoot && getPanel(mountedRoot);
    state.openCaseId = '';
    state.panelMode = '';
    state.bulkCaseIds = [];
    state.peopleQuery = '';
    state.draftAssignees = [];
    if (panel) {
      panel.hidden = true;
      panel.innerHTML = '';
    }
    mountedWorkspace?.classList.remove('is-panel-open');
    if (mountedRoot) renderRows(mountedRoot, state, getActiveAccounts(getAccounts), state.assignments);
  };

  const openPanel = (caseId) => {
    const panel = mountedRoot && getPanel(mountedRoot);
    const assignment = state.assignments.find((item) => item.caseId === caseId);
    if (!panel || !assignment) return;

    state.openCaseId = caseId;
    state.panelMode = 'single';
    state.bulkCaseIds = [];
    state.peopleQuery = '';
    state.draftAssignees = assignment.assignees.slice();
    panel.hidden = false;
    mountedWorkspace?.classList.add('is-panel-open');
    renderPanel(panel, state, getActiveAccounts(getAccounts));
    renderRows(mountedRoot, state, getActiveAccounts(getAccounts), state.assignments);
    focusPeopleSearch();
  };

  const openBulkPanel = () => {
    const panel = mountedRoot && getPanel(mountedRoot);
    const selectedAssignments = state.assignments.filter((assignment) => state.selectedCaseIds.has(assignment.caseId));
    if (!panel || !selectedAssignments.length) return;

    state.openCaseId = '';
    state.panelMode = 'bulk';
    state.bulkCaseIds = selectedAssignments.map((assignment) => assignment.caseId);
    state.peopleQuery = '';
    state.draftAssignees = [];
    panel.hidden = false;
    mountedWorkspace?.classList.add('is-panel-open');
    renderPanel(panel, state, getActiveAccounts(getAccounts));
    renderRows(mountedRoot, state, getActiveAccounts(getAccounts), state.assignments);
    focusPeopleSearch();
  };

  const toggleAssignee = (accountId, checked) => {
    const selected = new Set(state.draftAssignees);
    if (checked) selected.add(accountId);
    else selected.delete(accountId);
    state.draftAssignees = [...selected];
    const panel = mountedRoot && getPanel(mountedRoot);
    if (!panel) return;
    renderPeopleList(panel, state, getActiveAccounts(getAccounts));
    focusPeopleSearch();
  };

  const savePanel = () => {
    if (state.panelMode === 'bulk') {
      if (!state.draftAssignees.length) return;
      const selectedAssignments = state.assignments.filter((assignment) => state.bulkCaseIds.includes(assignment.caseId));
      const activeAccounts = getActiveAccounts(getAccounts);
      selectedAssignments.forEach((assignment) => {
        state.draftAssignees.forEach((accountId) => {
          if (assignment.assignees.includes(accountId)) return;
          assignment.assignees.push(accountId);
          const adjustment = state.workloadAdjustments.get(accountId) || 0;
          state.workloadAdjustments.set(accountId, adjustment + 1);
        });
      });
      state.selectedCaseIds.clear();
      closePanel();
      if (mountedRoot) {
        renderWorkload(mountedRoot, activeAccounts, state.workloadAdjustments);
        renderRows(mountedRoot, state, activeAccounts, state.assignments);
      }
      return;
    }

    const assignment = getOpenAssignment(state, state.assignments);
    if (!assignment) return;

    const previous = new Set(assignment.assignees);
    const next = new Set(state.draftAssignees);
    getActiveAccounts(getAccounts).forEach((account) => {
      const wasAssigned = previous.has(account.id);
      const isAssigned = next.has(account.id);
      if (wasAssigned === isAssigned) return;
      const adjustment = state.workloadAdjustments.get(account.id) || 0;
      state.workloadAdjustments.set(account.id, adjustment + (isAssigned ? 1 : -1));
    });
    assignment.assignees = [...state.draftAssignees];
    closePanel();
    if (mountedRoot) renderWorkload(mountedRoot, getActiveAccounts(getAccounts), state.workloadAdjustments);
  };

  const clearSelection = () => {
    state.selectedCaseIds.clear();
    if (mountedRoot) renderRows(mountedRoot, state, getActiveAccounts(getAccounts), state.assignments);
  };

  const toggleCaseSelection = (caseId, checked) => {
    if (checked) state.selectedCaseIds.add(caseId);
    else state.selectedCaseIds.delete(caseId);
    renderRows(mountedRoot, state, getActiveAccounts(getAccounts), state.assignments);
  };

  const toggleVisibleSelection = (checked) => {
    const visibleAssignments = getVisibleAssignments(state, getActiveAccounts(getAccounts), state.assignments);
    visibleAssignments.forEach((assignment) => {
      if (checked) state.selectedCaseIds.add(assignment.caseId);
      else state.selectedCaseIds.delete(assignment.caseId);
    });
    renderRows(mountedRoot, state, getActiveAccounts(getAccounts), state.assignments);
  };

  const handleInput = (event) => {
    const target = event.target.closest('[data-admin-assignment-search], [data-admin-assignee-search]');
    if (!target) return;
    if (target.matches('[data-admin-assignee-search]')) {
      state.peopleQuery = readValue(event);
      const panel = mountedRoot && getPanel(mountedRoot);
      if (panel) renderPeopleList(panel, state, getActiveAccounts(getAccounts));
      return;
    }
    state.query = readValue(event);
    state.selectedCaseIds.clear();
    renderRows(mountedRoot, state, getActiveAccounts(getAccounts), state.assignments);
  };

  const handleChange = (event) => {
    const filter = event.target.closest('[data-admin-assignee-filter]');
    const checkbox = event.target.closest('[data-admin-assignee-id]');
    const selection = event.target.closest('[data-assign-select]');
    const selectAll = event.target.closest('[data-assign-select-all]');
    if (selection) {
      toggleCaseSelection(selection.dataset.assignSelect, Boolean(event.detail?.checked ?? selection.checked));
      return;
    }
    if (selectAll) {
      toggleVisibleSelection(Boolean(event.detail?.checked ?? selectAll.checked));
      return;
    }
    if (filter) {
      state.assignee = readValue(event);
      state.selectedCaseIds.clear();
      renderRows(mountedRoot, state, getActiveAccounts(getAccounts), state.assignments);
      return;
    }
    if (checkbox) toggleAssignee(checkbox.dataset.adminAssigneeId, Boolean(event.detail?.checked));
  };

  const handleClick = (event) => {
    const close = event.target.closest('[data-admin-assignment-close], [data-admin-assignment-cancel]');
    if (close) {
      closePanel();
      return;
    }
    if (event.target.closest('[data-admin-assignment-save]')) {
      savePanel();
      return;
    }
    if (event.target.closest('[data-admin-bulk]')) {
      openBulkPanel();
      return;
    }
    if (event.target.closest('[data-admin-assignment-clear]')) {
      clearSelection();
      return;
    }
    if (event.target.closest('[data-assign-select]')) return;
    const option = event.target.closest('[data-admin-assignee-option]');
    if (option && !event.target.closest('ds-checkbox')) {
      const checkbox = option.querySelector('[data-admin-assignee-id]');
      if (checkbox) toggleAssignee(checkbox.dataset.adminAssigneeId, !state.draftAssignees.includes(checkbox.dataset.adminAssigneeId));
      return;
    }
    const row = event.target.closest('[data-assignment-row]');
    if (row) openPanel(row.dataset.assignmentRow);
  };

  const handleKeydown = (event) => {
    if (event.key === 'Escape' && state.panelMode) {
      event.preventDefault();
      closePanel();
      return;
    }
    if (event.target.closest('[data-assign-select]') || event.target.closest('[data-assign-select-all]')) return;
    const row = event.target.closest('[data-assignment-row]');
    if (row && event.key === 'Enter') {
      event.preventDefault();
      openPanel(row.dataset.assignmentRow);
      return;
    }
    const option = event.target.closest('[data-admin-assignee-option]');
    if (option && event.key === 'Enter') {
      event.preventDefault();
      const checkbox = option.querySelector('[data-admin-assignee-id]');
      if (checkbox) toggleAssignee(checkbox.dataset.adminAssigneeId, !state.draftAssignees.includes(checkbox.dataset.adminAssigneeId));
    }
  };

  const mount = (root) => {
    if (!root) return;
    if (mountedWorkspace) {
      mountedWorkspace.removeEventListener('ds-input', handleInput);
      mountedWorkspace.removeEventListener('ds-change', handleChange);
      mountedWorkspace.removeEventListener('click', handleClick);
      mountedWorkspace.removeEventListener('keydown', handleKeydown);
    }
    mountedRoot = root;
    mountedWorkspace = root.closest('.ux-admin-workspace');
    mountedWorkspace?.addEventListener('ds-input', handleInput);
    mountedWorkspace?.addEventListener('ds-change', handleChange);
    mountedWorkspace?.addEventListener('click', handleClick);
    mountedWorkspace?.addEventListener('keydown', handleKeydown);
    closePanel();
    render(root, state, getAccounts);
  };

  return { mount };
};
