export function initCasesToolbarFilter() {
  const caseSearchInput = document.querySelector('[data-case-search]');
  const stateFilter = document.querySelector('[data-case-state-filter]');
  const scenarioFilter = document.querySelector('[data-case-scenario-filter]');
  const faultFilter = document.querySelector('[data-case-fault-filter]');
  const caseFilterReset = document.querySelector('[data-view="cases"] [data-ds-filter-reset]');
  const caseViewTabs = document.querySelector('[data-case-view-tabs]');
  const caseTableEl = document.getElementById('accident-case-table');
  const caseGridEl = document.querySelector('[data-case-grid]');
  const caseGridEmptyEl = document.querySelector('[data-case-grid-empty]');
  const getCaseRows = () => Array.from(document.querySelectorAll('#accident-case-table tbody tr[data-case-row]'));
  const getCaseCards = () => Array.from(document.querySelectorAll('[data-case-grid] [data-case-card]'));
  const caseEmptyRow = document.querySelector('[data-case-empty]');
  const reloadCasesBtn = document.querySelector('[data-action="reload-cases"]');
  let activeStateFilter = 'all';
  let activeScenarioFilter = 'all';
  let activeFaultFilter = 'all';
  let isCaseGridView = false;

  const syncCasesFilterReset = () => {
    if (!caseFilterReset) return;
    const hasSearch = Boolean((caseSearchInput?.value || '').trim());
    const hasFilter = activeStateFilter !== 'all' || activeScenarioFilter !== 'all' || activeFaultFilter !== 'all';
    caseFilterReset.hidden = !(hasSearch || hasFilter);
  };

  const filterCaseTable = () => {
    const query = (caseSearchInput?.value || '').trim().toLowerCase();
    let visibleCount = 0;

    const matchesItem = (el) => {
      const isArchived = el.dataset.archived === 'true';
      const rowStage = el.dataset.stage || el.dataset.state || '';
      const matchesState = activeStateFilter === 'all' || rowStage === activeStateFilter;
      const rowChart = el.dataset.chartCode || '';
      const matchesScenario = activeScenarioFilter === 'all' || rowChart === activeScenarioFilter;
      const rowBias = el.dataset.faultBias || '';
      const matchesFault = activeFaultFilter === 'all' || rowBias === activeFaultFilter;
      const rowText = (el.textContent || '').toLowerCase();
      const matchesQuery = query.length === 0 || rowText.includes(query);
      return !isArchived && matchesState && matchesScenario && matchesFault && matchesQuery;
    };

    getCaseRows().forEach((row) => {
      const visible = matchesItem(row);
      row.hidden = !visible;
      if (visible) visibleCount += 1;
    });

    getCaseCards().forEach((card) => {
      card.hidden = !matchesItem(card);
    });

    if (caseEmptyRow) {
      caseEmptyRow.hidden = isCaseGridView || visibleCount > 0;
    }
    if (caseGridEmptyEl) {
      caseGridEmptyEl.hidden = !isCaseGridView || visibleCount > 0;
    }
    syncCasesFilterReset();
  };

  caseViewTabs?.addEventListener('ds-change', (event) => {
    isCaseGridView = event.detail?.value === 'grid';
    if (caseTableEl) caseTableEl.hidden = isCaseGridView;
    if (caseGridEl) caseGridEl.hidden = !isCaseGridView;
    filterCaseTable();
  });

  caseSearchInput?.addEventListener('input', filterCaseTable);
  stateFilter?.addEventListener('ds-change', (event) => {
    activeStateFilter = event.detail?.value || 'all';
    filterCaseTable();
  });
  scenarioFilter?.addEventListener('ds-change', (event) => {
    activeScenarioFilter = event.detail?.value || 'all';
    filterCaseTable();
  });
  faultFilter?.addEventListener('ds-change', (event) => {
    activeFaultFilter = event.detail?.value || 'all';
    filterCaseTable();
  });
  caseFilterReset?.addEventListener('click', () => {
    if (caseSearchInput) caseSearchInput.value = '';
    if (stateFilter) stateFilter.value = '';
    if (scenarioFilter) scenarioFilter.value = '';
    if (faultFilter) faultFilter.value = '';
    activeStateFilter = 'all';
    activeScenarioFilter = 'all';
    activeFaultFilter = 'all';
    filterCaseTable();
  });

  reloadCasesBtn?.addEventListener('click', () => {
    reloadCasesBtn.dataset.reloading = 'true';
    setTimeout(() => {
      delete reloadCasesBtn.dataset.reloading;
    }, 600);
  });

  return { getCaseRows, filterCaseTable, syncCasesFilterReset };
}
