import { esc } from './formatters.js';

export const renderTableCountBadgeHtml = ({
  attr = '',
  label = 'Matching items',
} = {}) => `<ds-badge pill tone="default" size="sm" class="ux-table-count-badge ux-num" ${attr} aria-label="${esc(label)}">0</ds-badge>`;

export const syncTableCountBadge = (
  badgeEl,
  {
    filteredCount = 0,
    totalCount = filteredCount,
    singular = 'item',
    plural = `${singular}s`,
    isFiltered = false,
  } = {},
) => {
  if (!badgeEl) return;
  const filtered = Math.max(0, Number(filteredCount) || 0);
  const total = Math.max(0, Number(totalCount) || 0);
  const showRatio = Boolean(isFiltered) || filtered !== total;
  const unit = (showRatio ? total : filtered) === 1 ? singular : plural;
  badgeEl.textContent = showRatio ? `${filtered} / ${total} ${unit}` : `${filtered} ${unit}`;
  badgeEl.tone = !showRatio ? 'default' : (filtered === 0 ? 'warning' : 'blue');
};

export const renderWorkspacePaginationHtml = ({
  attr = 'data-ds-pagination',
  label = 'Table pagination',
  pageSize = 10,
} = {}) => `
  <div class="ds-workspace-pagination">
    <ds-pagination ${attr} page="1" total-pages="1" page-size="${Number(pageSize) || 10}" aria-label="${esc(label)}"></ds-pagination>
  </div>
`;

export function createTablePagination({ defaultPageSize = 10, onChange } = {}) {
  let page = 1;
  let pageSize = Math.max(1, Number(defaultPageSize) || 10);

  const bind = (paginationEl, scrollEl = null) => {
    if (!paginationEl || paginationEl.dataset.uxPagBound === 'true') return;
    paginationEl.dataset.uxPagBound = 'true';

    paginationEl.addEventListener('ds-page-change', (e) => {
      const nextPage = Number(e.detail?.page);
      if (!Number.isFinite(nextPage) || nextPage < 1) return;
      page = nextPage;
      if (scrollEl) scrollEl.scrollTop = 0;
      onChange?.();
    });

    paginationEl.addEventListener('ds-page-size-change', (e) => {
      const nextSize = Number(e.detail?.pageSize);
      if (!Number.isFinite(nextSize) || nextSize <= 0) return;
      pageSize = nextSize;
      page = 1;
      if (scrollEl) scrollEl.scrollTop = 0;
      onChange?.();
    });
  };

  const resetPage = () => {
    page = 1;
  };

  const paginate = (items, paginationEl = null) => {
    const list = Array.isArray(items) ? items : [];
    const totalItems = list.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    page = Math.max(1, Math.min(totalPages, page));
    const start = (page - 1) * pageSize;
    const end = start + pageSize;

    if (paginationEl) {
      paginationEl.page = page;
      paginationEl.totalPages = totalPages;
      paginationEl.pageSize = pageSize;
      paginationEl.totalItems = totalItems;
    }

    return {
      pageItems: list.slice(start, end),
      page,
      pageSize,
      totalItems,
      totalPages,
      start,
      end,
    };
  };

  return {
    bind,
    resetPage,
    paginate,
    getPage: () => page,
    getPageSize: () => pageSize,
  };
}
