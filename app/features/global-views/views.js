import { ICON_TRASH_SM } from '../../data/icons.js';
import {
  ASK_AI_BUTTON_HTML,
  clampRatioUnit,
  esc,
  getActivityCategoryBadge,
  formatKniaScenarioPill,
  renderScenarioPillHtml,
  renderSplitBarHtml,
} from '../../shared/formatters.js';
import { ARCHIVED_STAGE_OPTIONS, STAGE_META } from '../../data/constants.js';
import {
  createTablePagination,
  renderWorkspacePaginationHtml,
} from '../../shared/table-pagination.js';

const HISTORY_CATEGORY_OPTIONS = [
  ['all', 'All categories'],
  ['ANALYSIS', 'Analysis'],
  ['REPORT', 'Report'],
  ['NEGO', 'Negotiation'],
  ['NOTIFY', 'Notification'],
  ['CHAT', 'Chat'],
  ['OTHER', 'Other'],
];

export function registerGlobalViews(ctx) {
  const { bridge, getCase, logActivity, store } = ctx;

  let historyFilterType = 'all';

  let historyActorFilter = 'all';

  let historyCaseFilter = 'all';

  let historySearchQ = '';

  let renderHistoryRowsFn = () => {};

  const historyPager = createTablePagination({
    defaultPageSize: 10,
    onChange: () => renderHistoryRowsFn(),
  });

  const renderGlobalHistoryView = () => {
    const sec = ctx.fn.viewSections.history;
    if (!sec) return;

    const actorOptions = [
      ['all', 'All actors'],
      ...Array.from(new Set(['Adjuster', 'AI VLM', 'System', ...store.activityLog.map((l) => l.actor).filter(Boolean)])).map((a) => [a, a]),
    ];
    const caseOptions = [
      ['all', 'All cases'],
      ...Array.from(new Set([...store.cases.map((c) => c.id), ...store.activityLog.map((l) => l.caseId).filter(Boolean)])).map((id) => [id, id]),
    ];

    const renderHistoryRows = () => {
      const tbodyEl = sec.querySelector('[data-ux-hist-tbody]');
      if (!tbodyEl) return;
      const filtered = store.activityLog.filter((l) =>
        (historyFilterType === 'all' || l.type === historyFilterType) &&
        (historyActorFilter === 'all' || l.actor === historyActorFilter) &&
        (historyCaseFilter === 'all' || l.caseId === historyCaseFilter) &&
        (!historySearchQ || `${l.caseId} ${l.action} ${l.actor} ${l.type}`.toLowerCase().includes(historySearchQ))
      );
      const { pageItems } = historyPager.paginate(filtered, sec.querySelector('[data-ux-hist-pagination]'));
      const isFiltered = Boolean(
        historyFilterType !== 'all'
        || historyActorFilter !== 'all'
        || historyCaseFilter !== 'all'
        || historySearchQ,
      );
      tbodyEl.innerHTML = filtered.length === 0
        ? `<tr class="ds-table__empty-row"><td colspan="5" class="ds-table__empty-cell">${store.activityLog.length === 0 ? 'No activity logs yet' : 'No matching activity logs'}</td></tr>`
        : pageItems.map((l) => `
          <tr>
            <td class="ux-mono ux-case-history__time">${esc(l.time)}</td>
            <td><ds-button variant="ghost" size="sm" class="ux-mono ux-hist-case-link" data-ux-open-case="${esc(l.caseId)}">${esc(l.caseId)}</ds-button></td>
            <td><ds-badge pill tone="${getActivityCategoryBadge(l.type)}">${esc(l.type)}</ds-badge></td>
            <td>${esc(l.actor)}</td>
            <td>${esc(l.action)}</td>
          </tr>
        `).join('');
      tbodyEl.querySelectorAll('[data-ux-open-case]').forEach((b) => b.addEventListener('click', () => {
        ctx.fn.openCaseWorkbench(b.dataset.uxOpenCase, true);
      }));
      const resetBtn = sec.querySelector('[data-ux-hist-shell] [data-ds-filter-reset]');
      if (resetBtn) {
        resetBtn.hidden = !isFiltered;
      }
    };

    if (!sec.querySelector('[data-ux-hist-shell]')) {
      sec.innerHTML = `
        <header class="ds-workspace-header">
          <h1 class="ds-workspace-header__title">Activity log</h1>
          <div class="ds-workspace-header__actions">${ASK_AI_BUTTON_HTML}</div>
        </header>
        <div class="ds-filter-bar ds-workspace-toolbar" role="toolbar" aria-label="Activity log controls" data-ux-hist-shell>
          <div class="ds-filter-bar__group">
            <ds-input type="search" pill clearable value="${esc(historySearchQ)}" placeholder="Search case ID, actor, detail..." data-ux-hist-search aria-label="Filter history logs"></ds-input>

            <ds-select variant="filter" clearable data-ux-hist-category placeholder="Category" aria-label="Filter logs by category"></ds-select>

            <ds-select variant="filter" clearable data-ux-hist-actor placeholder="Actor" aria-label="Filter logs by actor"></ds-select>

            <ds-select variant="filter" clearable data-ux-hist-case placeholder="Case" aria-label="Filter logs by case"></ds-select>

            <ds-button variant="ghost" size="sm" icon-only data-ds-filter-reset aria-label="Clear all filters" title="Clear all filters" hidden>
              <ds-icon name="close" size="14"></ds-icon>
            </ds-button>
          </div>
        </div>
        <div class="ds-table-wrap ds-workspace-table" tabindex="0" role="region" aria-label="Activity history" data-ux-hist-stage>
          <table class="ds-table" aria-label="Activity log">
            <thead><tr><th>Time</th><th>Case ID</th><th>Category</th><th>Actor</th><th>Detail</th></tr></thead>
            <tbody data-ux-hist-tbody></tbody>
          </table>
        </div>
        ${renderWorkspacePaginationHtml({ attr: 'data-ux-hist-pagination', label: 'Activity log pagination' })}
      `;
      const histStageEl = sec.querySelector('[data-ux-hist-stage]');
      historyPager.bind(sec.querySelector('[data-ux-hist-pagination]'), histStageEl);
      const histSearchEl = sec.querySelector('[data-ux-hist-search]');
      const histCategoryEl = sec.querySelector('[data-ux-hist-category]');
      const histActorEl = sec.querySelector('[data-ux-hist-actor]');
      const histCaseEl = sec.querySelector('[data-ux-hist-case]');
      histSearchEl?.addEventListener('input', (e) => {
        historySearchQ = (e.target.value || '').trim().toLowerCase();
        historyPager.resetPage();
        renderHistoryRows();
      });
      histCategoryEl?.addEventListener('ds-change', (e) => {
        historyFilterType = e.detail?.value || 'all';
        historyPager.resetPage();
        renderHistoryRows();
      });
      histActorEl?.addEventListener('ds-change', (e) => {
        historyActorFilter = e.detail?.value || 'all';
        historyPager.resetPage();
        renderHistoryRows();
      });
      histCaseEl?.addEventListener('ds-change', (e) => {
        historyCaseFilter = e.detail?.value || 'all';
        historyPager.resetPage();
        renderHistoryRows();
      });
      sec.querySelector('[data-ux-hist-shell] [data-ds-filter-reset]')?.addEventListener('click', () => {
        historySearchQ = '';
        historyFilterType = 'all';
        historyActorFilter = 'all';
        historyCaseFilter = 'all';
        historyPager.resetPage();
        if (histSearchEl) histSearchEl.value = '';
        if (histCategoryEl) histCategoryEl.value = '';
        if (histActorEl) histActorEl.value = '';
        if (histCaseEl) histCaseEl.value = '';
        queueMicrotask(renderHistoryRows);
      });
    } else {
      const searchEl = sec.querySelector('[data-ux-hist-search]');
      if (searchEl && document.activeElement !== searchEl && searchEl.value !== historySearchQ) {
        searchEl.value = historySearchQ;
      }
    }

    renderHistoryRowsFn = renderHistoryRows;
    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-hist-category]'), HISTORY_CATEGORY_OPTIONS, historyFilterType);
    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-hist-actor]'), actorOptions, historyActorFilter);
    ctx.fn.setFilterSelectOptions(sec.querySelector('[data-ux-hist-case]'), caseOptions, historyCaseFilter);
    renderHistoryRows();
    bridge.syncAgentTriggers?.();
  };

  let archivedSearchQ = '';

  let archivedStageFilter = 'all';

  let archivedViewMode = 'list';

  const archivedPager = createTablePagination({
    defaultPageSize: 10,
    onChange: () => renderArchivedView(),
  });

  const getArchiveStage = c => c.archiveStage || STAGE_META[c.stage] || STAGE_META.pending_chart;

  const renderArchivedView = () => {
    const sec = ctx.fn.viewSections.archived;
    if (!sec) return;

    if (!sec.querySelector('[data-ux-arch-shell]')) {
      sec.innerHTML = `
        <header class="ds-workspace-header">
          <h1 class="ds-workspace-header__title">Archived cases</h1>
          <div class="ds-workspace-header__actions">${ASK_AI_BUTTON_HTML}</div>
        </header>
        <div class="ds-filter-bar ds-workspace-toolbar" role="toolbar" aria-label="Archived cases controls" data-ux-arch-shell>
          <div class="ds-filter-bar__group">
            <ds-input type="search" pill clearable data-ux-arch-search placeholder="Search archived cases..." aria-label="Search archived cases"></ds-input>

            <ds-select variant="filter" clearable data-ux-arch-stage placeholder="Stage" aria-label="Filter archived cases by stage"></ds-select>

            <ds-button variant="ghost" size="sm" icon-only data-ds-filter-reset aria-label="Clear all filters" title="Clear all filters" hidden>
              <ds-icon name="close" size="14"></ds-icon>
            </ds-button>
          </div>

          <div class="ds-filter-bar__actions">
            <ds-segmented class="ux-case-view-tabs" data-ux-arch-view value="${esc(archivedViewMode)}" aria-label="Archived cases display mode">
              <button value="list" data-icon="list-view" aria-label="List view" title="List view"></button>
              <button value="grid" data-icon="grid-view" aria-label="Grid view" title="Grid view"></button>
            </ds-segmented>
          </div>
        </div>

        <div class="ds-table-wrap ds-workspace-table" tabindex="0" role="region" aria-label="Archived cases table">
          <table class="ds-table" data-ux-arch-table aria-label="Archived cases">
            <thead>
              <tr>
                <th>Case ID</th>
                <th>License plate</th>
                <th>Stage</th>
                <th>Accident scenario</th>
                <th>Base ratio</th>
                <th class="ds-table__col-actions"></th>
              </tr>
            </thead>
            <tbody data-ux-arch-tbody>
              <tr class="ds-table__empty-row" data-ux-arch-empty hidden>
                <td colspan="6" class="ds-table__empty-cell">No archived cases</td>
              </tr>
            </tbody>
          </table>
          <div class="ux-case-grid" data-ux-arch-grid hidden></div>
          <div class="ux-case-grid-empty" data-ux-arch-grid-empty hidden>No archived cases</div>
        </div>
        ${renderWorkspacePaginationHtml({ attr: 'data-ux-arch-pagination', label: 'Archived cases pagination' })}
      `;

      const archSearchEl = sec.querySelector('[data-ux-arch-search]');
      const archStageEl = sec.querySelector('[data-ux-arch-stage]');
      const archViewEl = sec.querySelector('[data-ux-arch-view]');
      archivedPager.bind(sec.querySelector('[data-ux-arch-pagination]'), sec.querySelector('.ds-workspace-table'));
      ctx.fn.setFilterSelectOptions(archStageEl, [...ARCHIVED_STAGE_OPTIONS, ...(ctx.fn.videoArchiveStages || [])], archivedStageFilter);

      archSearchEl?.addEventListener('input', (e) => {
        archivedSearchQ = (e.target.value || '').trim().toLowerCase();
        archivedPager.resetPage();
        renderArchivedView();
      });
      archStageEl?.addEventListener('ds-change', (e) => {
        archivedStageFilter = e.detail?.value || 'all';
        archivedPager.resetPage();
        renderArchivedView();
      });
      sec.querySelector('[data-ux-arch-shell] [data-ds-filter-reset]')?.addEventListener('click', () => {
        archivedSearchQ = '';
        archivedStageFilter = 'all';
        archivedPager.resetPage();
        if (archSearchEl) archSearchEl.value = '';
        if (archStageEl) archStageEl.value = '';
        queueMicrotask(renderArchivedView);
      });
      archViewEl?.addEventListener('ds-change', (e) => {
        archivedViewMode = e.detail?.value === 'grid' ? 'grid' : 'list';
        renderArchivedView();
      });
    }

    const archResetBtn = sec.querySelector('[data-ux-arch-shell] [data-ds-filter-reset]');
    if (archResetBtn) {
      archResetBtn.hidden = !(archivedSearchQ || archivedStageFilter !== 'all');
    }

    const tbodyEl = sec.querySelector('[data-ux-arch-tbody]');
    const tableEl = sec.querySelector('[data-ux-arch-table]');
    const emptyRowEl = sec.querySelector('[data-ux-arch-empty]');
    const gridEl = sec.querySelector('[data-ux-arch-grid]');
    const gridEmptyEl = sec.querySelector('[data-ux-arch-grid-empty]');
    if (!tbodyEl || !tableEl || !gridEl) return;

    tbodyEl.querySelectorAll('tr[data-arch-row]').forEach((r) => r.remove());

    const isGrid = archivedViewMode === 'grid';
    tableEl.hidden = isGrid;
    gridEl.hidden = !isGrid;

    const videoCases = new Map((ctx.fn.archivedVideoCases?.() || []).map(c => [c.id, c]));
    const allArchived = [...videoCases.values(), ...store.cases.filter(c => c.archived && !c.accessRevoked)];
    const filtered = allArchived.filter((c) => {
      const stageInfo = getArchiveStage(c);
      const scenarioTitle = ctx.fn.getCaseScenarioTitle(c);
      const matchesStage = archivedStageFilter === 'all' || c.stage === archivedStageFilter || String(stageInfo.step) === archivedStageFilter;
      const haystack = `${c.id} ${c.plate} ${c.scenario || ''} ${c.selectedChart || ''} ${formatKniaScenarioPill(c)} ${scenarioTitle} ${stageInfo.label} ${c.baseRatio}`.toLowerCase();
      const matchesSearch = !archivedSearchQ || haystack.includes(archivedSearchQ);
      return matchesStage && matchesSearch;
    });

    const deleteButton = (id, grid = false) => `<ds-button variant="ghost" size="sm" icon-only
      class="${grid ? 'ux-case-grid-card__action' : ''}" data-ux-delete-case="${esc(id)}"
      aria-label="Delete ${esc(id)}" title="Delete case">${ICON_TRASH_SM}</ds-button>`;
    const restoreBtnHtml = (caseId) => `
      <ds-button variant="ghost" size="sm" icon-only data-ux-restore="${esc(caseId)}" aria-label="Restore ${esc(caseId)}" title="Restore">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
      </ds-button>
    `;
    const cardRestoreBtnHtml = (caseId) => `
      <ds-button variant="ghost" size="sm" icon-only class="ux-case-grid-card__action" data-ux-restore="${esc(caseId)}" aria-label="Restore ${esc(caseId)}" title="Restore">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C15.2716 2 18.1763 3.57111 20.0007 6V2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
      </ds-button>
    `;

    const gridCardsHtml = [];
    const { pageItems: archPageItems } = archivedPager.paginate(filtered, sec.querySelector('[data-ux-arch-pagination]'));
    archPageItems.forEach((c, idx) => {
      const stageInfo = getArchiveStage(c);
      const scenarioTitle = ctx.fn.getCaseScenarioTitle(c);
      const thumbSrc = c.thumb || `./assets/video-thumbs/cam-0${(idx % 4) + 1}.jpg`;
      const tr = document.createElement('tr');
      tr.dataset.archRow = '';
      tr.dataset.caseId = c.id;
      tr.tabIndex = 0;
      tr.innerHTML = `
        <td>
          <div class="ux-case-id-cell">
            <span class="ux-case-row-thumb" aria-hidden="true">
              <img class="ux-case-row-thumb__img" src="${esc(thumbSrc)}" alt="" decoding="async" />
            </span>
            <code>${esc(c.id)}</code>
          </div>
        </td>
        <td>${esc(c.plate)}</td>
        <td><ds-badge pill tone="${stageInfo.badge}">${esc(stageInfo.label)}</ds-badge></td>
        <td>
          <div class="ux-case-scenario-cell">
            ${renderScenarioPillHtml(c)}
            <ds-tooltip class="ux-case-scenario-title-tooltip" when-truncated text="${esc(scenarioTitle)}" tabindex="0" aria-label="${esc(scenarioTitle)}">
              <span class="ux-case-scenario-cell__title">${esc(scenarioTitle)}</span>
            </ds-tooltip>
          </div>
        </td>
        <td>
          <div class="ds-ratio-cell">
            ${renderSplitBarHtml({
              cls: 'ds-progress-bar ux-ratio-bar--sm ux-ratio-bar--neutral',
              role: 'progressbar',
              ariaLabel: `Base ratio ${c.baseRatio}`,
              valuenow: c.baseInsuredPct,
            })}
            <span class="ds-ratio-cell__value">${esc(c.baseRatio)}</span>
          </div>
        </td>
        <td class="ds-table__col-actions">${restoreBtnHtml(c.id)}${deleteButton(c.id)}</td>
      `;
      tr.querySelector('.ux-ratio-bar')?.style.setProperty('--ratio-a', String(clampRatioUnit(c.baseInsuredPct)));
      tbodyEl.insertBefore(tr, emptyRowEl || null);

      gridCardsHtml.push(ctx.fn.renderCaseGridCardHtml({
        c,
        thumbSrc,
        stageInfo,
        actionBtnHtml: cardRestoreBtnHtml(c.id) + deleteButton(c.id, true),
        cardAttr: 'data-arch-card',
        includeFilters: false,
      }));
    });

    gridEl.innerHTML = gridCardsHtml.join('');
    gridEl.querySelectorAll('.ux-ratio-bar').forEach((barEl) => {
      barEl.style.setProperty('--ratio-a', String(clampRatioUnit(barEl.getAttribute('aria-valuenow'))));
    });

    const emptyLabel = allArchived.length === 0 ? 'No archived cases' : 'No matching archived cases';
    if (emptyRowEl) {
      const emptyCell = emptyRowEl.querySelector('.ds-table__empty-cell');
      if (emptyCell) emptyCell.textContent = emptyLabel;
      emptyRowEl.hidden = isGrid || filtered.length > 0;
    }
    if (gridEmptyEl) {
      gridEmptyEl.textContent = emptyLabel;
      gridEmptyEl.hidden = !isGrid || filtered.length > 0;
    }

    sec.querySelectorAll('[data-ux-delete-case]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const video = videoCases.get(btn.dataset.uxDeleteCase);
        if (video) return video.remove();
        ctx.fn.requestCaseAction(getCase(btn.dataset.uxDeleteCase), 'delete');
      });
    });

    sec.querySelectorAll('[data-ux-restore]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const video = videoCases.get(btn.dataset.uxRestore);
        if (video) return video.restore();
        const c = getCase(btn.dataset.uxRestore);
        if (!c) return;
        c.archived = false;
        logActivity(c.id, 'OTHER', 'Restored case from Archive', 'Adjuster');
        ctx.fn.renderCaseQueueRows();
        renderArchivedView();
      });
    });

    sec.querySelectorAll('tr[data-arch-row], [data-arch-card]').forEach((el) => {
      const video = videoCases.get(el.dataset.caseId);
      el.addEventListener('click', (e) => {
        if (e.target.closest('button, ds-button, ds-badge, ds-tooltip, a, input, select, textarea, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, label, [role="tooltip"], .ux-case-knia-pill')) return;
        if (video) return video.open();
        if (el.dataset.caseId) ctx.fn.openCaseWorkbench(el.dataset.caseId, true);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target.closest('button, ds-button, ds-badge, ds-tooltip, a, input, select, textarea, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, label, [role="tooltip"], .ux-case-knia-pill')) return;
        e.preventDefault();
        if (video) return video.open();
        if (el.dataset.caseId) ctx.fn.openCaseWorkbench(el.dataset.caseId, true);
      });
    });
    bridge.syncAgentTriggers?.();
  };

  ctx.fn.renderGlobalHistoryView = renderGlobalHistoryView;
  ctx.fn.renderArchivedView = renderArchivedView;
}
