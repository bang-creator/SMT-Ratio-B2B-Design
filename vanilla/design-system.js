const closeAll = (scope, except) => scope.querySelectorAll('[data-ds-open="true"]').forEach((root) => {
  if (root !== except) {
    root.dataset.dsOpen = 'false';
    const menu = root.querySelector('.ds-popover__content');
    if (menu) menu.hidden = true;
    const trigger = root.querySelector('[aria-expanded]');
    if (trigger) {
      trigger.setAttribute('aria-expanded', 'false');
      trigger.blur();
    }
  }
});

export function mount(scope = document) {
  scope.querySelectorAll('[data-ds-dialog-open]').forEach((button) => button.addEventListener('click', () => {
    const dialog = scope.querySelector(button.dataset.dsDialogOpen);
    if (dialog) { dialog.hidden = false; dialog.querySelector('button')?.focus(); }
  }));
  scope.querySelectorAll('[data-ds-dialog-close]').forEach((button) => button.addEventListener('click', () => {
    const dialog = button.closest('[role="dialog"]');
    if (dialog) dialog.hidden = true;
  }));
  scope.querySelectorAll('[data-ds-toast-trigger]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.dsToastTrigger;
      const toast = scope.querySelector(targetId);
      if (toast) {
        toast.hidden = false;
        clearTimeout(toast._timeout);
        toast._timeout = setTimeout(() => {
          toast.hidden = true;
        }, 3500);
      }
    });
  });
  scope.querySelectorAll('.ds-toast__close').forEach((btn) => {
    btn.addEventListener('click', () => {
      const toast = btn.closest('.ds-toast');
      if (toast) toast.hidden = true;
    });
  });
  // ── Data Table Interactive Selection & Sorting ──
  scope.querySelectorAll('.ds-table').forEach((table) => {
    const headerCheck = table.querySelector('thead input[type="checkbox"]');
    const rowChecks = Array.from(table.querySelectorAll('tbody input[type="checkbox"]'));
    if (headerCheck) {
      headerCheck.addEventListener('change', () => {
        const isChecked = headerCheck.checked;
        rowChecks.forEach((chk) => {
          chk.checked = isChecked;
          const tr = chk.closest('tr');
          if (tr) tr.dataset.selected = String(isChecked);
        });
      });
    }
    rowChecks.forEach((chk) => {
      chk.addEventListener('change', () => {
        const tr = chk.closest('tr');
        if (tr) tr.dataset.selected = String(chk.checked);
        if (headerCheck) {
          const allChecked = rowChecks.length > 0 && rowChecks.every((c) => c.checked);
          headerCheck.checked = allChecked;
        }
      });
    });
    table.querySelectorAll('th.ds-table__sortable').forEach((th) => {
      th.addEventListener('click', () => {
        const tbody = table.querySelector('tbody');
        if (!tbody) return;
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
        const rows = Array.from(tbody.querySelectorAll('tr:not(.ds-table__empty-row)'));
        if (rows.length < 2) return;

        rows.sort((a, b) => {
          const cellA = (a.children[colIndex]?.textContent || '').trim();
          const cellB = (b.children[colIndex]?.textContent || '').trim();

          const timeA = Date.parse(cellA);
          const timeB = Date.parse(cellB);
          let cmp = 0;
          if (!isNaN(timeA) && !isNaN(timeB)) {
            cmp = timeA - timeB;
          } else if (!isNaN(timeA) && isNaN(timeB)) {
            cmp = 1;
          } else if (isNaN(timeA) && !isNaN(timeB)) {
            cmp = -1;
          } else {
            const numA = parseFloat(cellA.replace(/[^0-9.-]+/g, ''));
            const numB = parseFloat(cellB.replace(/[^0-9.-]+/g, ''));
            if (!isNaN(numA) && !isNaN(numB) && cellA.includes('$')) {
              cmp = numA - numB;
            } else {
              cmp = cellA.localeCompare(cellB, undefined, { numeric: true, sensitivity: 'base' });
            }
          }
          return newSort === 'asc' ? cmp : -cmp;
        });

        rows.forEach((r) => tbody.appendChild(r));
      });
    });
  });

  scope.querySelectorAll('[data-ds-sidebar]').forEach((root) => {
    const collapseBtn = root.querySelector('[data-ds-sidebar-collapse]');
    const navLinks = Array.from(root.querySelectorAll('.ds-nav a'));
    const searchTrigger = root.querySelector('[data-ds-search-trigger]');
    const shell = root.closest('.ds-shell') || root.parentElement || scope;
    const searchDialog = shell.querySelector('[data-ds-search-dialog]');
    const searchInput = searchDialog?.querySelector('[data-slot="command-palette-input"]');
    const emptyState = searchDialog?.querySelector('[data-slot="command-palette-empty"]');
    const paletteItems = searchDialog ? Array.from(searchDialog.querySelectorAll('[data-slot="command-palette-item"]')) : [];

    const setActiveNav = (targetLink) => {
      if (!targetLink) return;
      navLinks.forEach((link) => {
        const isCurrent = link === targetLink;
        link.classList.toggle('is-active', isCurrent);
        if (isCurrent) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    };

    collapseBtn?.addEventListener('click', () => {
      const nextCollapsed = root.dataset.collapsed !== 'true';
      root.dataset.collapsed = String(nextCollapsed);
      collapseBtn.setAttribute('aria-expanded', String(!nextCollapsed));
      collapseBtn.setAttribute('aria-label', nextCollapsed ? 'Expand sidebar' : 'Collapse sidebar');
    });

    navLinks.forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        setActiveNav(link);
      });
    });

    const getVisiblePaletteItems = () => paletteItems.filter((item) => !item.hidden);

    const setActivePaletteItem = (targetItem) => {
      paletteItems.forEach((item) => {
        const isSelected = item === targetItem;
        item.classList.toggle('ds-cmd-palette-item--active', isSelected);
        item.setAttribute('aria-selected', String(isSelected));
      });
    };

    const filterPalette = (rawQuery) => {
      const query = rawQuery.trim().toLowerCase();
      let firstVisible = null;
      let activeStillVisible = false;
      paletteItems.forEach((item) => {
        const labelText = (item.querySelector('.ds-cmd-palette-label')?.textContent || item.textContent).toLowerCase();
        const matches = query.length === 0 || labelText.includes(query);
        item.hidden = !matches;
        if (matches) {
          if (!firstVisible) firstVisible = item;
          if (item.getAttribute('aria-selected') === 'true') activeStillVisible = true;
        }
      });
      if (!activeStillVisible) {
        setActivePaletteItem(firstVisible);
      }
      if (emptyState) emptyState.hidden = firstVisible !== null;
      if (searchInput) searchInput.setAttribute('aria-expanded', String(firstVisible !== null));
    };

    const closeSearch = (restoreFocus = false) => {
      if (!searchDialog) return;
      searchDialog.hidden = true;
      searchTrigger?.setAttribute('aria-expanded', 'false');
      if (restoreFocus) searchTrigger?.focus();
    };

    const openSearch = () => {
      if (!searchDialog) return;
      closeAll(scope);
      searchDialog.hidden = false;
      searchTrigger?.setAttribute('aria-expanded', 'true');
      if (searchInput) {
        searchInput.value = '';
        filterPalette('');
        requestAnimationFrame(() => searchInput.focus());
      }
    };

    const activatePaletteItem = (item) => {
      if (!item) return;
      const targetId = item.dataset.id;
      if (targetId) {
        const matchingNav = navLinks.find((link) => link.dataset.navId === targetId);
        if (matchingNav) setActiveNav(matchingNav);
      }
      closeSearch(false);
    };

    searchTrigger?.addEventListener('click', openSearch);

    searchDialog?.addEventListener('pointerdown', (event) => {
      if (event.target === searchDialog) closeSearch(false);
    });

    searchDialog?.addEventListener('click', (event) => {
      if (event.target === searchDialog || event.target.closest('[data-ds-search-close]')) {
        closeSearch(false);
        return;
      }
      const item = event.target.closest('[data-slot="command-palette-item"]');
      if (item) activatePaletteItem(item);
    });

    searchInput?.addEventListener('input', () => {
      filterPalette(searchInput.value);
    });

    searchInput?.addEventListener('keydown', (event) => {
      const visible = getVisiblePaletteItems();
      if (!visible.length) {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeSearch(true);
        }
        return;
      }
      const currentIdx = visible.findIndex((item) => item.getAttribute('aria-selected') === 'true');
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % visible.length;
        setActivePaletteItem(visible[nextIdx]);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const prevIdx = currentIdx <= 0 ? visible.length - 1 : currentIdx - 1;
        setActivePaletteItem(visible[prevIdx]);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        activatePaletteItem(visible[currentIdx >= 0 ? currentIdx : 0]);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeSearch(true);
      }
    });

    const onDocumentKeyDown = (event) => {
      if (!root.isConnected) {
        document.removeEventListener('keydown', onDocumentKeyDown);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (searchDialog?.hidden) openSearch();
        else closeSearch(true);
      } else if (event.key === 'Escape' && searchDialog && !searchDialog.hidden) {
        event.preventDefault();
        closeSearch(true);
      }
    };
    document.addEventListener('keydown', onDocumentKeyDown);
  });


  scope.addEventListener('click', (event) => {
    const popoutEl = event.target.closest(
      '.ds-menu__trigger, .ds-menu__item, [role="menuitem"], [role="menuitemradio"], ' +
      '.ds-dropdown__trigger, .ds-dropdown__item, .ds-select__trigger, .ds-select__option, [role="option"], ' +
      '.ds-date-picker__trigger, .ds-date-picker__nav-arrow, .ds-date-picker__nav-trigger, .ds-date-picker__day, .ds-date-picker__preset, .ds-date-picker__nav-btn, ' +
      '.ds-search-trigger, .ds-search-input__clear, .ds-filter__trigger, .ds-filter__item, .ds-filter__clear, .ds-filter-reset, .ds-filter-pill, .ds-cmd-palette-item, [data-slot="command-palette-item"], .ds-pagination__menu-item, .ds-popover__trigger, .ds-progress-step'
    );
    if (popoutEl && typeof popoutEl.blur === 'function') {
      popoutEl.blur();
    }
  });

  scope.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('[data-ds-select], [data-ds-menu], [data-ds-date-picker], [data-ds-dropdown], [data-ds-filter], [data-ds-popover]')) closeAll(scope);
    if (event.target.matches('.ds-dialog__backdrop')) event.target.closest('[role="dialog"]')?.setAttribute('hidden', '');
  });
  scope.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { closeAll(scope); scope.querySelectorAll('[role="dialog"]:not([hidden])').forEach((dialog) => { dialog.hidden = true; }); }
  });
}
