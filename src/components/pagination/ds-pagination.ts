import { css, html } from 'lit';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';
import '../select/ds-select.js';
import type { SelectOption } from '../select/ds-select.js';

/**
 * Pagination bar using Top-Layer <ds-select> for rows-per-page (no overflow clipping
 * and zero leaked document listeners).
 */
export class DsPagination extends DsElement {
  static override properties = {
    page: { type: Number, reflect: true },
    totalPages: { type: Number, attribute: 'total-pages' },
    pageSize: { type: Number, attribute: 'page-size', reflect: true },
    totalItems: { type: Number, attribute: 'total-items' },
    pageSizes: { type: Array },
    inline: { type: Boolean, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
      }

      .bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        padding: 0;
        background: transparent;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
      }

      .left {
        display: inline-flex;
        align-items: center;
        gap: var(--space-3);
      }

      .size-select {
        width: 78px;
      }

      .size-select::part(trigger) {
        background: var(--color-semantic-button-secondary-background);
      }

      .size-select::part(trigger):hover:not(:disabled),
      .size-select::part(trigger):focus-visible {
        background: var(--color-semantic-button-secondary-background-hover);
      }

      .right {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
      }

      .page-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 28px;
        height: 28px;
        padding: 0 var(--space-2);
        border: 0;
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        font-family: inherit;
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        cursor: pointer;
        transition:
          background-color var(--motion-duration-basic) ease,
          color var(--motion-duration-basic) ease;
      }

      .page-btn:hover:not(:disabled) {
        background: var(--color-semantic-background-surface-secondary);
        color: var(--color-semantic-text-primary);
      }

      .page-btn[aria-current='page'] {
        background: transparent;
        color: var(--color-semantic-text-primary);
        font-weight: var(--font-weight-medium);
        cursor: default;
      }

      .page-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
    `,
  ];

  declare page: number;
  declare totalPages: number;
  declare pageSize: number;
  declare totalItems: number;
  declare pageSizes: number[];
  declare inline: boolean;

  constructor() {
    super();
    this.page = 1;
    this.totalPages = 1;
    this.pageSize = 10;
    this.totalItems = 0;
    this.pageSizes = [10, 20, 50, 100];
    this.inline = false;
  }

  private getEffectiveTotalPages(): number {
    if (this.totalItems > 0 && this.pageSize > 0) {
      return Math.max(1, Math.ceil(this.totalItems / this.pageSize));
    }
    return Math.max(1, this.totalPages);
  }

  private goTo(nextPage: number): void {
    const maxPage = this.getEffectiveTotalPages();
    const clamped = Math.min(maxPage, Math.max(1, nextPage));
    if (clamped === this.page) return;
    this.page = clamped;
    this.emit('ds-page-change', { page: this.page });
  }

  private onSizeChange(event: CustomEvent<{ value: string }>): void {
    event.stopPropagation();
    const nextSize = Number(event.detail.value);
    if (!Number.isFinite(nextSize) || nextSize <= 0) return;
    this.pageSize = nextSize;
    this.page = 1;
    this.emit('ds-page-size-change', { pageSize: this.pageSize });
  }

  private getVisiblePages(maxPage: number): number[] {
    const pages: number[] = [];
    const start = Math.max(1, this.page - 2);
    const end = Math.min(maxPage, start + 4);
    for (let p = Math.max(1, end - 4); p <= end; p += 1) {
      pages.push(p);
    }
    return pages;
  }

  override render() {
    const maxPage = this.getEffectiveTotalPages();
    const sizeOpts: SelectOption[] = this.pageSizes.map((n) => ({
      value: String(n),
      label: String(n),
    }));
    const pages = this.getVisiblePages(maxPage);

    return html`
      <nav part="base" class="bar" aria-label="Pagination">
        <div class="left">
          <span>Page ${this.page} of ${maxPage}</span>
          ${!this.inline
            ? html`
                <span>Rows per page</span>
                <ds-select
                  part="size-select"
                  class="size-select"
                  size="sm"
                  aria-label="Rows per page"
                  .options=${sizeOpts}
                  .value=${String(this.pageSize)}
                  @ds-change=${this.onSizeChange}
                ></ds-select>
              `
            : null}
        </div>
        <div class="right">
          ${!this.inline
            ? html`
                <button
                  type="button"
                  class="page-btn"
                  aria-label="First page"
                  ?disabled=${this.page <= 1}
                  @click=${() => this.goTo(1)}
                >
                  <ds-icon name="chevrons-left" size="14"></ds-icon>
                </button>
              `
            : null}
          <button
            type="button"
            class="page-btn"
            aria-label="Previous page"
            ?disabled=${this.page <= 1}
            @click=${() => this.goTo(this.page - 1)}
          >
            <ds-icon name="chevron-left" size="14"></ds-icon>
          </button>
          ${!this.inline
            ? pages.map(
                (p) => html`
                  <button
                    type="button"
                    class="page-btn"
                    aria-label="Page ${p}"
                    aria-current=${p === this.page ? 'page' : 'false'}
                    @click=${() => this.goTo(p)}
                  >
                    ${p}
                  </button>
                `,
              )
            : null}
          <button
            type="button"
            class="page-btn"
            aria-label="Next page"
            ?disabled=${this.page >= maxPage}
            @click=${() => this.goTo(this.page + 1)}
          >
            <ds-icon name="chevron-right" size="14"></ds-icon>
          </button>
          ${!this.inline
            ? html`
                <button
                  type="button"
                  class="page-btn"
                  aria-label="Last page"
                  ?disabled=${this.page >= maxPage}
                  @click=${() => this.goTo(maxPage)}
                >
                  <ds-icon name="chevrons-right" size="14"></ds-icon>
                </button>
              `
            : null}
        </div>
      </nav>
    `;
  }
}

defineElement('ds-pagination', DsPagination);

declare global {
  interface HTMLElementTagNameMap {
    'ds-pagination': DsPagination;
  }
}
