import { ICON_CLOSE_SM, ICON_PLUS } from '../../data/icons.js';
import { createConfirmDialogController } from '../../shared/confirm-dialog.js';
import { createAssignmentsController } from './assignments.js';
import { createActivityLogController } from './activity-log.js';

const ACCOUNT_FIXTURES = Object.freeze([
  { id: 'thai-bang', name: 'Thai Bang', email: 'thai.bang@smtratio.test', role: 'Admin', activeCases: 24, status: 'Active' },
  { id: 'minh-tran', name: 'Minh Tran', email: 'minh.tran@smtratio.test', role: 'Manager', activeCases: 18, status: 'Active' },
  { id: 'lan-pham', name: 'Lan Pham', email: 'lan.pham@smtratio.test', role: 'Staff', activeCases: 9, status: 'Active' },
  { id: 'quang-vo', name: 'Quang Vo', email: 'quang.vo@smtratio.test', role: 'Admin', activeCases: 0, status: 'Disabled' },
  { id: 'mai-nguyen', name: 'Mai Nguyen', email: 'mai.nguyen@smtratio.test', role: 'Staff', activeCases: 6, status: 'Active' },
  { id: 'duc-le', name: 'Duc Le', email: 'duc.le@smtratio.test', role: 'Manager', activeCases: 0, status: 'Disabled' }
]);

const ROLE_OPTIONS = [
  { value: 'Admin', label: 'Admin' },
  { value: 'Manager', label: 'Manager' },
  { value: 'Staff', label: 'Staff' }
];

const STATUS_OPTIONS = [
  { value: 'Active', label: 'Active' },
  { value: 'Disabled', label: 'Disabled' }
];

const DEMO_PASSWORD = 'demo-only';

const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const readValue = (event) => String(event.detail?.value ?? event.target?.value ?? '').trim();

const getAccountForView = (state, account) => (
  account?.id === 'thai-bang'
    ? { ...account, role: state.demoRole[0].toUpperCase() + state.demoRole.slice(1) }
    : account
);

const getVisibleAccounts = (state) => {
  const query = state.query.toLowerCase();

  return state.accounts.filter((account) => {
    const visibleAccount = getAccountForView(state, account);
    const matchesQuery = !query
      || visibleAccount.name.toLowerCase().includes(query)
      || visibleAccount.email.toLowerCase().includes(query);
    const matchesRole = !state.role || visibleAccount.role === state.role;
    const matchesStatus = !state.status || account.status === state.status;

    return matchesQuery && matchesRole && matchesStatus;
  });
};

const getSelectedAccount = (state) => state.accounts.find((account) => account.id === state.selectedId);

const canEditAccount = (state, account) => Boolean(
  account
    && account.id !== 'thai-bang'
    && account.role !== 'Admin'
    && (state.demoRole === 'admin' || state.demoRole === 'manager')
);

const canManageAccount = (state, account) => Boolean(
  account
    && account.id !== 'thai-bang'
    && account.role !== 'Admin'
    && state.demoRole === 'admin'
);

const getRoleEditorOptions = (state, draft, isRoleEditable) => (
  state.demoRole === 'manager' && (isRoleEditable || draft?.role !== 'Admin')
    ? ROLE_OPTIONS.filter(({ value }) => value !== 'Admin')
    : ROLE_OPTIONS
);

const setSelectOptions = (root) => {
  const roleSelects = root.querySelectorAll('[data-admin-role-filter], [data-admin-role-editor]');
  const statusSelect = root.querySelector('[data-admin-status-filter]');
  roleSelects.forEach((select) => { select.options = ROLE_OPTIONS; });
  if (statusSelect) statusSelect.options = STATUS_OPTIONS;
};

const accountStatus = (status) => `
  <span class="ux-rule-status" data-enabled="${status === 'Active'}">
    <span class="ux-rule-status__dot" aria-hidden="true"></span>
    <span class="ux-rule-status__label">${escapeHtml(status)}</span>
  </span>`;

const renderRows = (root, state) => {
  const tbody = root.querySelector('[data-admin-account-tbody]');
  if (!tbody) return;

  const accounts = getVisibleAccounts(state);

  if (!accounts.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="ux-admin-empty">
            <strong>No accounts found</strong>
            <span>Try a different search or filter.</span>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = accounts.map((account) => `
    <tr
      data-account-row="${escapeHtml(account.id)}"
      class="${state.selectedId === account.id ? 'is-selected' : ''}"
      tabindex="0"
      aria-selected="${state.selectedId === account.id}"
      aria-label="Open ${escapeHtml(account.name)} account details"
    >
      <td title="${escapeHtml(account.name)}"><span class="ux-admin-account-name">${escapeHtml(account.name)}</span></td>
      <td title="${escapeHtml(account.email)}">${escapeHtml(account.email)}</td>
      <td>${escapeHtml(getAccountForView(state, account).role)}</td>
      <td class="ux-admin-count-cell">${escapeHtml(account.activeCases)}</td>
      <td>${accountStatus(account.status)}</td>
    </tr>
  `).join('');
};

const renderAccountPanel = (root, state) => {
  const panel = root.querySelector('[data-admin-account-panel]');
  if (!panel) return;

  const account = getSelectedAccount(state);
  const isCreate = state.panelMode === 'create';
  const visibleAccount = getAccountForView(state, account);
  const isRoleEditable = canEditAccount(state, account);
  const canManage = canManageAccount(state, account);
  if (!isCreate && !account) {
    panel.hidden = true;
    return;
  }

  const draft = state.draft || visibleAccount || { name: '', email: '', role: 'Staff' };
  panel.hidden = false;
  panel.innerHTML = `
    <header class="ux-rule-detail__head">
      <div class="ux-rule-detail__head-top">
        ${isCreate ? '<h2 class="ux-rule-detail__title">Add account</h2>' : accountStatus(account.status)}
        <ds-button variant="ghost" icon-only type="button" data-admin-close aria-label="Close account details" title="Close">
          ${ICON_CLOSE_SM}
        </ds-button>
      </div>
      ${isCreate ? '' : `<h2 class="ux-rule-detail__title">${escapeHtml(account.name)}</h2>`}
    </header>

    <div class="ux-rule-detail__scroll ds-scrollbar">
      <form class="ux-admin-form" data-admin-form novalidate>
        ${isCreate ? `
          <div class="ux-field">
            <label class="ux-label" for="admin-account-name">Full name</label>
            <ds-input id="admin-account-name" value="${escapeHtml(draft.name)}" placeholder="Full name" data-admin-name></ds-input>
          </div>
          <div class="ux-field">
            <label class="ux-label" for="admin-account-email">Email</label>
            <ds-input id="admin-account-email" type="email" value="${escapeHtml(draft.email)}" placeholder="name@company.com" data-admin-email></ds-input>
          </div>
        ` : `
          <div class="ux-rule-kv-rows">
            <div class="ux-rule-kv-row">
              <span class="ux-rule-kv-row__key">Email</span>
              <span class="ux-rule-kv-row__val">${escapeHtml(draft.email)}</span>
            </div>
            <div class="ux-rule-kv-row">
              <span class="ux-rule-kv-row__key">Active cases</span>
              <span class="ux-rule-kv-row__val">${escapeHtml(account.activeCases)}</span>
            </div>
            ${isRoleEditable ? '' : `
              <div class="ux-rule-kv-row">
                <span class="ux-rule-kv-row__key">Role</span>
                <span class="ux-rule-kv-row__val">${escapeHtml(draft.role)}</span>
              </div>`}
          </div>
        `}
        ${isCreate || isRoleEditable ? `
          <div class="ux-field">
            <span class="ux-label" id="admin-account-role-label">Role</span>
            <ds-select aria-labelledby="admin-account-role-label" data-admin-role-editor></ds-select>
          </div>
        ` : ''}
        ${isCreate ? `
          <div class="ux-field">
            <label class="ux-label" for="admin-account-password">Password</label>
            <ds-input id="admin-account-password" type="password" autocomplete="new-password" data-admin-password aria-label="Password"></ds-input>
          </div>
        ` : `
          ${state.demoRole === 'admin' ? `
            <div class="ux-field">
              <label class="ux-label" for="admin-account-password">Demo password</label>
              <ds-input id="admin-account-password" type="password" value="${DEMO_PASSWORD}" readonly data-admin-password aria-label="Dummy password"></ds-input>
            </div>
          ` : ''}
        `}
        ${state.feedback ? `<div class="ux-admin-feedback" role="alert">${escapeHtml(state.feedback)}</div>` : ''}
      </form>
    </div>
    <footer class="ux-rule-detail__footer">
      ${!isCreate && canManage ? '<ds-button variant="danger" type="button" data-admin-delete>Delete</ds-button>' : ''}
      <div class="ux-rule-detail__footer-actions">
        ${!isCreate && canManage ? `<ds-button variant="secondary" type="button" data-admin-status>${account.status === 'Active' ? 'Disable' : 'Reactivate'}</ds-button>` : ''}
        <ds-button variant="secondary" type="button" data-admin-cancel>${isCreate || isRoleEditable ? 'Cancel' : 'Close'}</ds-button>
        ${isCreate || isRoleEditable ? `<ds-button variant="primary" type="button" data-admin-save>${isCreate ? 'Add account' : 'Save'}</ds-button>` : ''}
      </div>
    </footer>
    <ds-dialog class="ux-dialog" closedby="any" hide-close label="Confirm account change" data-admin-confirm-dialog>
      <div class="ux-dialog__title-wrap" slot="header">
        <h2 class="ux-dialog__title" data-ux-confirm-title>Confirm change</h2>
        <p class="ux-dialog__desc" data-ux-confirm-desc></p>
      </div>
      <div class="ux-dialog__footer" slot="footer">
        <ds-button variant="secondary" data-ux-dialog-close>Cancel</ds-button>
        <ds-button variant="danger-solid" data-ux-confirm-submit>Confirm</ds-button>
      </div>
    </ds-dialog>
  `;

  const roleEditor = panel.querySelector('[data-admin-role-editor]');
  if (roleEditor) {
    roleEditor.options = getRoleEditorOptions(state, draft, isRoleEditable);
    roleEditor.value = draft.role;
  }
};

const renderAdministration = (root, state) => {
  root.innerHTML = `
    <div class="ux-admin-workspace${state.panelMode ? ' is-panel-open' : ''}">
      <div class="ux-admin-workspace__main">
        <header class="ds-workspace-header ux-admin-header">
          <h1 class="ds-workspace-header__title">Administration</h1>
        </header>

        <div class="ux-rule-tabs-bar">
          <ds-tabs class="ux-rule-tabs" data-admin-tabs value="${state.activeTab}" label="Administration sections">
            <ds-tab slot="tab" value="accounts">Accounts</ds-tab>
            <ds-tab slot="tab" value="assignments">Assignments</ds-tab>
            <ds-tab slot="tab" value="activity-log">Activity log</ds-tab>
          </ds-tabs>
        </div>

        ${state.activeTab === 'assignments' ? `
          <div class="ux-admin-assignments" data-admin-assignments-mount>
            <div class="ux-admin-workload" data-admin-workload aria-label="Active account workload"></div>

            <div class="ds-filter-bar ds-workspace-toolbar ux-rule-toolbar" role="toolbar" aria-label="Assignment controls">
              <div class="ds-filter-bar__group">
                <ds-input type="search" pill clearable placeholder="Search case ID or plate" aria-label="Search cases by case ID or license plate" data-admin-assignment-search></ds-input>
                <ds-select variant="filter" clearable placeholder="Assignee" aria-label="Filter cases by assignee" data-admin-assignee-filter></ds-select>
              </div>
            </div>

            <div class="ux-admin-table-meta ux-admin-assignment-meta" aria-live="polite">
              <span data-admin-assignment-count></span>
              <span class="ux-admin-assignment-selection-count" data-admin-assignment-selection-count>0 selected</span>
              <div class="ux-admin-assignment-selection-actions" data-admin-assignment-selection-actions hidden>
                <ds-button variant="ghost" type="button" data-admin-assignment-clear>Clear</ds-button>
                <ds-button variant="primary" type="button" data-admin-bulk>Assign</ds-button>
              </div>
            </div>

            <div class="ds-table-wrap ds-workspace-table ux-admin-table-wrap" tabindex="0" role="region" aria-label="Assignments table">
              <table class="ds-table ux-admin-table ux-admin-assignments-table" aria-label="Assignments">
                <thead><tr><th class="ux-admin-selection-cell"><ds-checkbox data-assign-select-all aria-label="Select visible cases"></ds-checkbox></th><th>Case ID</th><th>License plate</th><th>Stage</th><th>Assignees</th></tr></thead>
                <tbody data-admin-assignment-tbody></tbody>
              </table>
            </div>
          </div>
        ` : state.activeTab === 'activity-log' ? `
          <div class="ux-admin-activity-log" data-admin-activity-log-mount></div>
        ` : `
          <div class="ds-filter-bar ds-workspace-toolbar ux-rule-toolbar" role="toolbar" aria-label="Accounts controls">
            <div class="ds-filter-bar__group">
              <ds-input type="search" pill clearable value="${escapeHtml(state.query)}" placeholder="Search name or email" aria-label="Search accounts by name or email" data-admin-search></ds-input>
              <ds-select variant="filter" clearable placeholder="Role" aria-label="Filter accounts by role" data-admin-role-filter></ds-select>
              <ds-select variant="filter" clearable placeholder="Status" aria-label="Filter accounts by status" data-admin-status-filter></ds-select>
            </div>
            <div class="ds-filter-bar__actions">
              <ds-button variant="primary" type="button" data-admin-add${state.demoRole === 'manager' ? ' hidden' : ''}>${ICON_PLUS}Add account</ds-button>
            </div>
          </div>


          <div class="ds-table-wrap ds-workspace-table ux-admin-table-wrap" tabindex="0" role="region" aria-label="Accounts table">
            <table class="ds-table ux-admin-table ux-admin-accounts-table" aria-label="Accounts">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Active cases</th><th>Status</th></tr></thead>
              <tbody data-admin-account-tbody></tbody>
            </table>
          </div>
        `}
      </div>
      <aside class="ux-rule-detail ux-admin-account-panel" data-admin-account-panel aria-label="Account details" hidden></aside>
    </div>
  `;

  if (state.activeTab === 'accounts') {
    setSelectOptions(root);
    renderRows(root, state);
  }
  renderAccountPanel(root, state);
};

export function registerAdministration(ctx) {
  const state = {
    accounts: ACCOUNT_FIXTURES.map((account) => ({ ...account })),
    query: '',
    role: '',
    status: '',
    selectedId: '',
    panelMode: '',
    draft: null,
    feedback: '',
    demoRole: 'admin',
    activeTab: 'accounts'
  };
  const root = document.querySelector('[data-view="administration"]');
  if (!root) return;

  let confirmController = null;
  const assignmentsController = createAssignmentsController({
    getAccounts: () => state.accounts
  });
  const activityLogController = createActivityLogController();
  const renderAdministrationView = () => {
    renderAdministration(root, state);
    if (state.activeTab === 'assignments') {
      assignmentsController.mount(root.querySelector('[data-admin-assignments-mount]'));
    }
    if (state.activeTab === 'activity-log') {
      activityLogController.mount(root.querySelector('[data-admin-activity-log-mount]'));
    }
    confirmController = state.activeTab === 'accounts'
      ? createConfirmDialogController({
        dialog: root.querySelector('[data-admin-confirm-dialog]'),
        openDialogSmooth: ctx.openDialogSmooth,
        closeDialogSmooth: ctx.closeDialogSmooth
      })
      : null;
  };

  const syncAdministrationNav = () => {
    const administrationNav = document.querySelector('[data-nav-id="administration"]');
    if (administrationNav) administrationNav.hidden = state.demoRole === 'staff';
  };

  const openAccount = (accountId) => {
    const account = state.accounts.find((item) => item.id === accountId);
    if (!account) return;
    state.selectedId = accountId;
    state.panelMode = 'detail';
    state.draft = { ...getAccountForView(state, account) };
    state.feedback = '';
    renderAdministrationView();
  };
  const openCreate = () => {
    state.selectedId = '';
    state.panelMode = 'create';
    state.draft = { name: '', email: '', role: 'Staff' };
    state.feedback = '';
    renderAdministrationView();
  };
  const closePanel = () => {
    state.selectedId = '';
    state.panelMode = '';
    state.draft = null;
    state.feedback = '';
    renderAdministrationView();
  };
  const savePanel = () => {
    const name = state.draft?.name?.trim() || '';
    const email = state.draft?.email?.trim() || '';
    if (state.panelMode === 'create') {
      if (!name || !email) {
        state.feedback = 'Enter a full name and email.';
        renderAdministrationView();
        return;
      }
      if (state.accounts.some((account) => account.email.toLowerCase() === email.toLowerCase())) {
        state.feedback = 'An account with this email already exists.';
        renderAdministrationView();
        return;
      }
      state.accounts.push({
        id: `account-${state.accounts.length + 1}`,
        name,
        email,
        role: state.draft.role || 'Staff',
        activeCases: 0,
        status: 'Active'
      });
      closePanel();
      return;
    }

    const account = getSelectedAccount(state);
    if (!canEditAccount(state, account)) return;
    account.role = state.draft.role || account.role;
    closePanel();
  };

  const openAccountConfirm = (action) => {
    const account = getSelectedAccount(state);
    if (!canManageAccount(state, account) || !confirmController) return;
    const consequence = 'Access is removed from assigned cases immediately. Cases without assignees return to Unassigned. History is retained.';
    confirmController.open({
      title: `${action === 'delete' ? 'Delete' : 'Disable'} ${account.name}?`,
      description: consequence,
      label: `${action === 'delete' ? 'Delete' : 'Disable'} account`,
      confirmLabel: action === 'delete' ? 'Delete' : 'Disable',
      onConfirm: () => {
        if (action === 'delete') {
          state.accounts = state.accounts.filter(({ id }) => id !== account.id);
          closePanel();
          return;
        }
        account.status = 'Disabled';
        renderAdministrationView();
      }
    });
  };

  const toggleAccountStatus = () => {
    const account = getSelectedAccount(state);
    if (!canManageAccount(state, account)) return;
    if (account.status === 'Disabled') {
      account.status = 'Active';
      renderAdministrationView();
      return;
    }
    openAccountConfirm('disable');
  };

  if (root.dataset.adminBound !== 'true') {
    root.addEventListener('ds-input', (event) => {
      if (event.target.closest('[data-admin-search]')) {
        state.query = readValue(event);
        renderRows(root, state);
      }
      if (event.target.closest('[data-admin-activity-search]')) {
        activityLogController.setQuery(readValue(event));
      }
      if (event.target.closest('[data-admin-name]')) state.draft.name = readValue(event);
      if (event.target.closest('[data-admin-email]')) state.draft.email = readValue(event);
    });

    root.addEventListener('ds-change', (event) => {
      const target = event.target;
      if (target.closest('[data-admin-tabs]')) {
        const nextTab = readValue(event);
        if (nextTab === 'accounts' || nextTab === 'assignments' || nextTab === 'activity-log') {
          state.activeTab = nextTab;
          state.selectedId = '';
          state.panelMode = '';
          state.draft = null;
          state.feedback = '';
          renderAdministrationView();
        }
        return;
      }
      if (target.closest('[data-admin-role-filter]')) state.role = readValue(event);
      if (target.closest('[data-admin-status-filter]')) state.status = readValue(event);
      if (target.closest('[data-admin-role-editor]')) state.draft.role = readValue(event);
      if (target.closest('[data-admin-activity-category]')) {
        activityLogController.setCategory(readValue(event));
      }
      if (target.closest('[data-admin-role-filter], [data-admin-status-filter]')) renderRows(root, state);
    });

    root.addEventListener('click', (event) => {
      const row = event.target.closest('[data-account-row]');
      if (row) openAccount(row.dataset.accountRow);
      if (event.target.closest('[data-admin-add]')) openCreate();
      if (event.target.closest('[data-admin-close], [data-admin-cancel]')) closePanel();
      if (event.target.closest('[data-admin-save]')) savePanel();
      if (event.target.closest('[data-admin-delete]')) openAccountConfirm('delete');
      if (event.target.closest('[data-admin-status]')) toggleAccountStatus();
    });

    root.addEventListener('keydown', (event) => {
      const row = event.target.closest('[data-account-row]');
      if (!row || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      openAccount(row.dataset.accountRow);
    });

    root.dataset.adminBound = 'true';
  }

  const currentAccount = state.accounts.find(({ id }) => id === 'thai-bang');
  ctx.fn.getCurrentAccount = () => getAccountForView(state, currentAccount);
  ctx.fn.setCurrentAccountName = (name) => { currentAccount.name = name; };
  ctx.store.demoRole = 'admin';
  syncAdministrationNav();
  ctx.fn.renderAdministrationView = renderAdministrationView;
  renderAdministrationView();
}
