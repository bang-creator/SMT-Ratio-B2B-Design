import { KNIA_CHART_CATALOG, scenarioLabel } from '../../data/knia-catalog.js';
import {
  clampRatioUnit,
  esc,
  formatKniaScenarioPill,
  renderScenarioPillTooltipHtml,
  renderSplitBarHtml,
} from '../../shared/formatters.js';
import { STAGE_META } from '../../data/constants.js';
import { ICON_EDIT_CASE } from '../../data/icons.js';

export function registerCaseQueue(ctx) {
  const { bridge, getCase, logActivity, store } = ctx;

  const tableBody = document.querySelector('#accident-case-table tbody');

  const caseGridEl = document.querySelector('[data-case-grid]');

  const caseStateFilterSelect = document.querySelector('[data-case-state-filter]');

  const caseScenarioFilterSelect = document.querySelector('[data-case-scenario-filter]');

  const caseFaultFilterSelect = document.querySelector('[data-case-fault-filter]');

  const homePaginationEl = document.querySelector('.ds-workspace-pagination ds-pagination, .ds-workspace-pagination [data-ds-pagination]');

  let homePage = 1;

  let homePageSize = 10;

  const getFaultBiasKey = (ourPct, oppPct) => (
    ourPct < oppPct ? 'counterparty' : (ourPct > oppPct ? 'insured' : 'equal')
  );

  const getCaseScenarioTitle = (c) => {
    const ch = c?.selectedChart ? KNIA_CHART_CATALOG.find((x) => x.code === c.selectedChart) : null;
    return ch?.title || c?.summary || '';
  };

  // One clip fills a single inset tile; two or more become a 2x2 mosaic with empty tiles for missing clips.
  const renderCaseGridMediaHtml = (c, thumbSrc) => {
    const clips = (c.videos || []).filter((v) => v.present).sort((a, b) => a.slot - b.slot).slice(0, 4);
    if (clips.length < 2) {
      return `<div class="ux-case-grid-card__mosaic" data-clip-count="1"><span class="ux-case-grid-card__tile"><img class="ux-case-grid-card__img" src="${esc(thumbSrc)}" alt="" decoding="async" /></span></div>`;
    }
    const tiles = Array.from({ length: 4 }, (_, i) => {
      const clip = clips[i];
      return clip
        ? `<span class="ux-case-grid-card__tile"><img class="ux-case-grid-card__img" src="./assets/video-thumbs/cam-0${esc(clip.slot)}.jpg" alt="" decoding="async" /></span>`
        : '<span class="ux-case-grid-card__tile"></span>';
    });
    return `<div class="ux-case-grid-card__mosaic" data-clip-count="${clips.length}">${tiles.join('')}</div>`;
  };

  const renderCaseGridCardHtml = ({ c, thumbSrc, stageInfo, actionBtnHtml, cardAttr = 'data-case-card', includeFilters = true }) => `
    <article class="ux-case-grid-card" tabindex="0" ${cardAttr} data-case-id="${esc(c.id)}"${includeFilters ? ` data-stage="${esc(c.stage)}" data-state="${esc(stageInfo.step)}" data-chart-code="${esc(c.selectedChart || 'pending')}" data-fault-bias="${esc(getFaultBiasKey(c.baseInsuredPct, c.baseOpponentPct))}"` : ''}${c.archived ? ' data-archived="true"' : ''}>
      <div class="ux-case-grid-card__media">
        ${renderCaseGridMediaHtml(c, thumbSrc)}
        ${actionBtnHtml}
      </div>
      <div class="ux-case-grid-card__body">
        <div class="ux-case-grid-card__head">
          <code class="ux-case-grid-card__code">${esc(c.id)}</code>
          <ds-badge pill tone="${stageInfo.badge}">${esc(stageInfo.label)}</ds-badge>
        </div>
        <p class="ux-case-grid-card__summary">${esc(c.summary || getCaseScenarioTitle(c))}</p>
        <div class="ux-case-grid-card__meta">
          <span class="ux-num">${esc(c.plate)}</span>
          <span aria-hidden="true">·</span>
          <span>${esc(formatKniaScenarioPill(c))}</span>
        </div>
        <div class="ux-case-grid-card__foot">
          <div class="ds-ratio-cell">
            ${renderSplitBarHtml({
              cls: 'ds-progress-bar ux-ratio-bar--sm ux-ratio-bar--neutral',
              role: 'progressbar',
              ariaLabel: `Base ratio ${c.baseRatio}`,
              valuenow: c.baseInsuredPct,
            })}
            <span class="ds-ratio-cell__value">${esc(c.baseRatio)}</span>
          </div>
        </div>
      </div>
    </article>
  `;

  const setFilterSelectOptions = (selectEl, items, selectedVal = 'all') => {
    if (!selectEl) return;
    selectEl.options = items.map(([val, label]) => ({
      value: val === 'all' ? '' : String(val),
      label: String(label),
    }));
    selectEl.value = selectedVal === 'all' ? '' : String(selectedVal || '');
  };

  const syncHomePagination = () => {
    bridge.filterCaseTable();
    if (!tableBody) return;
    const emptyRow = tableBody.querySelector('[data-case-empty]');
    if (emptyRow) tableBody.appendChild(emptyRow);

    const allRows = Array.from(tableBody.querySelectorAll('tr[data-case-row]'));
    const allCards = Array.from(caseGridEl?.querySelectorAll('[data-case-card]') || []);
    const matchingRows = allRows.filter((r) => !r.hidden);
    const matchingIds = new Set(matchingRows.map((r) => r.dataset.caseId));
    const totalItems = matchingRows.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / homePageSize));
    homePage = Math.max(1, Math.min(totalPages, homePage));
    const start = (homePage - 1) * homePageSize;
    const end = start + homePageSize;

    const pageIds = new Set(matchingRows.slice(start, end).map((r) => r.dataset.caseId));
    allRows.forEach((row) => {
      row.hidden = !pageIds.has(row.dataset.caseId);
    });
    allCards.forEach((card) => {
      card.hidden = !(matchingIds.has(card.dataset.caseId) && pageIds.has(card.dataset.caseId));
    });

    if (!homePaginationEl) return;
    homePaginationEl.page = homePage;
    homePaginationEl.totalPages = totalPages;
    homePaginationEl.pageSize = homePageSize;
    homePaginationEl.totalItems = totalItems;
  };

  if (homePaginationEl && !homePaginationEl.dataset.uxPagBound) {
    homePaginationEl.dataset.uxPagBound = 'true';
    homePaginationEl.addEventListener('ds-page-change', (e) => {
      const nextPage = Number(e.detail?.page);
      if (Number.isFinite(nextPage) && nextPage >= 1) {
        homePage = nextPage;
        syncHomePagination();
      }
    });

    homePaginationEl.addEventListener('ds-page-size-change', (e) => {
      const nextRows = Number(e.detail?.pageSize);
      if (Number.isFinite(nextRows) && nextRows > 0) {
        homePageSize = nextRows;
        homePage = 1;
        syncHomePagination();
      }
    });
  }

  document.querySelectorAll('#accident-case-table th.ds-table__sortable').forEach((th) => {
    if (th.tabIndex < 0) th.tabIndex = 0;
    th.addEventListener('click', () => {
      if (!tableBody) return;
      const currentSort = th.dataset.sort;
      const newSort = currentSort === 'desc' ? 'asc' : 'desc';
      th.parentNode.querySelectorAll('th.ds-table__sortable').forEach((sibling) => {
        if (sibling !== th) {
          delete sibling.dataset.sort;
          sibling.removeAttribute('aria-sort');
        }
      });
      th.dataset.sort = newSort;
      th.setAttribute('aria-sort', newSort === 'asc' ? 'ascending' : 'descending');

      const colIndex = Array.from(th.parentNode.children).indexOf(th);
      const rows = Array.from(tableBody.querySelectorAll('tr:not(.ds-table__empty-row)'));
      if (rows.length >= 2) {
        rows.sort((a, b) => {
          const cellA = (a.children[colIndex]?.textContent || '').trim();
          const cellB = (b.children[colIndex]?.textContent || '').trim();
          const timeA = Date.parse(cellA);
          const timeB = Date.parse(cellB);
          let cmp = 0;
          if (!isNaN(timeA) && !isNaN(timeB)) cmp = timeA - timeB;
          else if (!isNaN(timeA)) cmp = 1;
          else if (!isNaN(timeB)) cmp = -1;
          else cmp = cellA.localeCompare(cellB, undefined, { numeric: true, sensitivity: 'base' });
          return newSort === 'asc' ? cmp : -cmp;
        });
        rows.forEach((r) => tableBody.appendChild(r));
      }

      const emptyRow = tableBody.querySelector('[data-case-empty]');
      if (emptyRow) tableBody.appendChild(emptyRow);
      const sortedIds = Array.from(tableBody.querySelectorAll('tr[data-case-row]'))
        .map((r) => r.dataset.caseId)
        .filter(Boolean);
      if (caseGridEl && sortedIds.length) {
        const cardsById = new Map(
          Array.from(caseGridEl.querySelectorAll('[data-case-card]')).map((card) => [card.dataset.caseId, card])
        );
        sortedIds.forEach((id) => {
          const card = cardsById.get(id);
          if (card) caseGridEl.appendChild(card);
        });
      }
      syncHomePagination();
    });
    th.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        th.click();
      }
    });
  });

  const syncDetailSwitcherActiveState = () => {
    const switcher = bridge.detailSwitcher;
    if (!switcher) return;
    switcher.querySelectorAll('ds-menu-item').forEach((el) => el.remove());
    const itemsHtml = store.cases
      .filter((c) => !c.archived || c.id === store.activeCaseId)
      .map((c) => {
        const isCurrent = c.id === store.activeCaseId;
        return `<ds-menu-item value="${esc(c.id)}"${isCurrent ? ' checked' : ''}>${esc(c.id)}</ds-menu-item>`;
      })
      .join('');
    switcher.insertAdjacentHTML('beforeend', itemsHtml);
  };

  const renderCaseQueueRows = () => {
    if (!tableBody) return;
    const emptyRow = tableBody.querySelector('[data-case-empty]');
    tableBody.querySelectorAll('tr[data-case-row]').forEach((r) => r.remove());

    const gridCardsHtml = [];

    store.cases.forEach((c, idx) => {
      const stageInfo = STAGE_META[c.stage] || STAGE_META.pending_chart;
      const thumbSrc = c.thumb || `./assets/video-thumbs/cam-0${(idx % 4) + 1}.jpg`;
      const rowPlacement = idx === 0 ? 'bottom-start' : 'top-start';
      const scenarioTitle = getCaseScenarioTitle(c);
      const chartCode = c.selectedChart || 'pending';
      const faultBias = getFaultBiasKey(c.baseInsuredPct, c.baseOpponentPct);
      const rowActionsHtml = `
        <div class="ux-case-row-actions">
          <ds-button variant="ghost" size="sm" icon-only data-action="edit-case" aria-label="Edit ${esc(c.id)}" title="Edit">
            ${ICON_EDIT_CASE}
          </ds-button>
          <ds-button variant="ghost" size="sm" icon-only data-action="archive-case" aria-label="Archive ${esc(c.id)}" title="Archive">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 10V22H2L2.00019 10H22Z"/><path d="M20 10V6H4.00016L4 10"/><path d="M18 6V2H6.00012L6 6"/><path d="M16 14L14.5 16H9.5L8 14"/></svg>
          </ds-button>
        </div>
      `;
      const cardActionsHtml = `
        <div class="ux-case-grid-card__actions">
          <ds-button variant="ghost" size="sm" icon-only class="ux-case-grid-card__action" data-action="edit-case" aria-label="Edit ${esc(c.id)}" title="Edit">
            ${ICON_EDIT_CASE}
          </ds-button>
          <ds-button variant="ghost" size="sm" icon-only class="ux-case-grid-card__action" data-action="archive-case" aria-label="Archive ${esc(c.id)}" title="Archive">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 10V22H2L2.00019 10H22Z"/><path d="M20 10V6H4.00016L4 10"/><path d="M18 6V2H6.00012L6 6"/><path d="M16 14L14.5 16H9.5L8 14"/></svg>
          </ds-button>
        </div>
      `;

      const tr = document.createElement('tr');
      tr.dataset.caseRow = '';
      tr.dataset.caseId = c.id;
      tr.dataset.scenarioKey = c.scenario;
      tr.dataset.stage = c.stage;
      tr.dataset.state = String(stageInfo.step);
      tr.dataset.chartCode = chartCode;
      tr.dataset.faultBias = faultBias;
      tr.tabIndex = 0;
      if (c.archived) tr.dataset.archived = 'true';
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
            ${renderScenarioPillTooltipHtml(c, rowPlacement)}
            <span class="ux-case-scenario-cell__title">${esc(scenarioTitle)}</span>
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
        <td class="ds-table__col-actions">${rowActionsHtml}</td>
      `;
      tr.querySelector('.ux-ratio-bar')?.style.setProperty('--ratio-a', String(clampRatioUnit(c.baseInsuredPct)));
      if (emptyRow) tableBody.insertBefore(tr, emptyRow);
      else tableBody.appendChild(tr);

      gridCardsHtml.push(renderCaseGridCardHtml({
        c,
        thumbSrc,
        stageInfo,
        actionBtnHtml: cardActionsHtml,
      }));
    });

    if (caseGridEl) {
      caseGridEl.innerHTML = gridCardsHtml.join('');
      caseGridEl.querySelectorAll('.ux-ratio-bar').forEach((barEl) => {
        barEl.style.setProperty('--ratio-a', String(clampRatioUnit(barEl.getAttribute('aria-valuenow'))));
      });
    }

    syncDetailSwitcherActiveState();
    syncHomePagination();
  };

  setFilterSelectOptions(caseStateFilterSelect, [
    ['all', 'All stages'],
    ['pending_analysis', 'Queued'],
    ['analyzing', 'Analysing'],
    ['undetermined', 'Needs input'],
    ['pending_chart', 'Select scenario'],
    ['pending_report', 'Validate evidence'],
    ['negotiating', 'Negotiating'],
    ['agreed', 'Settled'],
    ['closed', 'Closed'],
  ]);

  setFilterSelectOptions(caseScenarioFilterSelect, [
    ['all', 'All scenarios'],
    ['pending', 'Pending'],
    ...KNIA_CHART_CATALOG.map((ch) => [ch.code, scenarioLabel(ch)]),
  ]);

  setFilterSelectOptions(caseFaultFilterSelect, [
    ['all', 'All splits'],
    ['counterparty', 'Counterparty majority'],
    ['equal', 'Equal (50 : 50)'],
    ['insured', 'Insured majority'],
  ]);

  document.querySelector('[data-action="edit-current-case"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (store.activeCaseId) ctx.state.openCaseEditModal?.(store.activeCaseId);
  });

  tableBody?.addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-action="edit-case"]');
    if (editBtn) {
      e.stopPropagation();
      const row = editBtn.closest('tr[data-case-row]');
      const caseId = row?.dataset.caseId || row?.querySelector('code')?.textContent?.trim();
      if (caseId) ctx.state.openCaseEditModal?.(caseId);
      return;
    }
    const archBtn = e.target.closest('[data-action="archive-case"]');
    if (archBtn) {
      e.stopPropagation();
      const row = archBtn.closest('tr[data-case-row]');
      const caseId = row?.dataset.caseId || row?.querySelector('code')?.textContent?.trim();
      const c = getCase(caseId);
      if (c) { c.archived = true; logActivity(c.id, 'OTHER', 'Archived case', 'Adjuster'); renderCaseQueueRows(); }
      return;
    }
    if (e.target.closest('button, ds-button, ds-badge, ds-tooltip, a, input, select, textarea, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, label, [role="tooltip"], .ux-case-knia-pill')) return;
    const row = e.target.closest('tr[data-case-row]');
    const caseId = row?.dataset.caseId || row?.querySelector('code')?.textContent?.trim();
    if (caseId) ctx.fn.openCaseWorkbench(caseId, true);
  }, true);

  tableBody?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('button, ds-button, ds-badge, ds-tooltip, a, input, select, textarea, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, label, [role="tooltip"], .ux-case-knia-pill')) return;
    const row = e.target.closest('tr[data-case-row]');
    if (!row) return;
    e.preventDefault();
    const caseId = row.dataset.caseId || row.querySelector('code')?.textContent?.trim();
    if (caseId) ctx.fn.openCaseWorkbench(caseId, true);
  });

  caseGridEl?.addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-action="edit-case"]');
    if (editBtn) {
      e.stopPropagation();
      const card = editBtn.closest('[data-case-card]');
      const caseId = card?.dataset.caseId;
      if (caseId) ctx.state.openCaseEditModal?.(caseId);
      return;
    }
    const archBtn = e.target.closest('[data-action="archive-case"]');
    if (archBtn) {
      e.stopPropagation();
      const card = archBtn.closest('[data-case-card]');
      const caseId = card?.dataset.caseId;
      const c = getCase(caseId);
      if (c) { c.archived = true; logActivity(c.id, 'OTHER', 'Archived case', 'Adjuster'); renderCaseQueueRows(); }
      return;
    }
    if (e.target.closest('button, ds-button, ds-badge, ds-tooltip, a, input, select, textarea, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, label, [role="tooltip"], .ux-case-knia-pill')) return;
    const card = e.target.closest('[data-case-card]');
    const caseId = card?.dataset.caseId;
    if (caseId) ctx.fn.openCaseWorkbench(caseId, true);
  }, true);

  caseGridEl?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('button, ds-button, ds-badge, ds-tooltip, a, input, select, textarea, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, label, [role="tooltip"], .ux-case-knia-pill')) return;
    const card = e.target.closest('[data-case-card]');
    if (!card) return;
    e.preventDefault();
    const caseId = card.dataset.caseId;
    if (caseId) ctx.fn.openCaseWorkbench(caseId, true);
  });

  const caseSearchInputEl = document.querySelector('[data-case-search]');

  const caseStateFilterEl = document.querySelector('[data-case-state-filter]');

  const caseScenarioFilterEl = document.querySelector('[data-case-scenario-filter]');

  const caseFaultFilterEl = document.querySelector('[data-case-fault-filter]');

  const caseFilterResetEl = document.querySelector('[data-view="cases"] [data-ds-filter-reset]');

  const caseViewTabsEl = document.querySelector('[data-case-view-tabs]');

  caseSearchInputEl?.addEventListener('input', () => {
    homePage = 1;
    queueMicrotask(syncHomePagination);
  });

  caseStateFilterEl?.addEventListener('ds-change', () => {
    homePage = 1;
    queueMicrotask(syncHomePagination);
  });

  caseScenarioFilterEl?.addEventListener('ds-change', () => {
    homePage = 1;
    queueMicrotask(syncHomePagination);
  });

  caseFaultFilterEl?.addEventListener('ds-change', () => {
    homePage = 1;
    queueMicrotask(syncHomePagination);
  });

  caseFilterResetEl?.addEventListener('click', () => {
    homePage = 1;
    queueMicrotask(syncHomePagination);
  });

  caseViewTabsEl?.addEventListener('ds-change', () => {
    queueMicrotask(syncHomePagination);
  });

  document.querySelector('[data-action="reload-cases"]')?.addEventListener('click', () => {
    renderCaseQueueRows();
  });

  bridge.detailSwitcher?.addEventListener('ds-select', (e) => {
    const nextId = e.detail?.value;
    if (nextId && nextId !== store.activeCaseId) ctx.fn.openCaseWorkbench(nextId, true);
  });

  ctx.fn.getCaseScenarioTitle = getCaseScenarioTitle;
  ctx.fn.renderCaseGridCardHtml = renderCaseGridCardHtml;
  ctx.fn.setFilterSelectOptions = setFilterSelectOptions;
  ctx.fn.syncDetailSwitcherActiveState = syncDetailSwitcherActiveState;
  ctx.fn.renderCaseQueueRows = renderCaseQueueRows;
}
