import { css, html } from 'lit';
import { DsElement, defineElement, getNextIndex } from '../core/index.js';
import { dsSharedStyles } from '../styles/shared.js';
import '../icons/ds-icon.js';
import '../components/badge/ds-badge.js';
import type { DsBadgeTone } from '../components/badge/ds-badge.js';

export interface ListboxOption {
  value: string;
  label: string;
  description?: string;
  badge?: { label: string; tone: DsBadgeTone };
  meta?: string;
  disabled?: boolean;
}

/**
 * Shared accessible listbox primitive with roving keyboard navigation,
 * single/multi-select support, and optional inline filtering.
 */
export class DsListbox extends DsElement {
  static override properties = {
    options: { type: Array },
    value: { type: String },
    values: { type: Array },
    multiple: { type: Boolean, reflect: true },
    searchable: { type: Boolean, reflect: true },
    bare: { type: Boolean, reflect: true },
    searchPlaceholder: { type: String, attribute: 'search-placeholder' },
    label: { type: String },
    query: { state: true },
    activeIndex: { state: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
      }

      .listbox-wrap {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
        padding: 6px;
        border-radius: var(--radius-2xl);
        border: 0;
        background: var(--color-semantic-background-menu);
        box-shadow: var(--shadow-menu);
        min-width: 180px;
      }

      :host([bare]) .listbox-wrap {
        border: 0;
        border-radius: 0;
        background: transparent;
        box-shadow: none;
        padding: var(--space-2);
      }

      .search-box {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        height: 30px;
        padding: 0 var(--space-2);
        border-radius: var(--radius-md);
        background: var(--color-semantic-background-surface-secondary);
        color: var(--color-semantic-text-secondary);
      }

      .search-input {
        width: 100%;
        border: 0;
        outline: 0;
        background: transparent;
        color: var(--color-semantic-text-primary);
        font-family: inherit;
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
      }

      .search-input::placeholder {
        color: var(--color-semantic-text-tertiary);
      }

      .list {
        display: flex;
        flex-direction: column;
        gap: 2px;
        max-height: 240px;
        overflow-y: auto;
      }

      .option {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        width: 100%;
        min-height: 32px;
        padding: 6px var(--space-2);
        border: 0;
        border-radius: var(--radius-lg);
        background: transparent;
        color: var(--color-semantic-text-primary);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        text-align: left;
        cursor: pointer;
        transition: background-color var(--motion-duration-basic) ease;
      }

      .option:hover:not(:disabled),
      .option[data-focused='true']:not(:disabled) {
        background: var(--color-semantic-background-menu-hover);
      }

      .option:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }

      .option-text {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }

      .option-label:has(ds-badge) {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--space-2);
        overflow-wrap: anywhere;
      }

      .option-meta {
        margin-inline-start: auto;
        max-width: 35%;
        overflow-wrap: anywhere;
        text-align: end;
        font-size: var(--font-size-xs);
        color: var(--color-semantic-text-tertiary);
      }

      .option-desc {
        font-size: var(--font-size-xs);
        color: var(--color-semantic-text-secondary);
      }

      .check {
        width: 14px;
        height: 14px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--color-semantic-text-primary);
        opacity: 0;
      }

      .option[aria-selected='true'] .check {
        opacity: 1;
      }

      .empty {
        padding: var(--space-3) var(--space-2);
        font-size: var(--font-size-xs);
        color: var(--color-semantic-text-tertiary);
        text-align: center;
      }
    `,
  ];

  declare options: ListboxOption[];
  declare value: string;
  declare values: string[];
  declare multiple: boolean;
  declare searchable: boolean;
  declare bare: boolean;
  declare searchPlaceholder: string;
  declare label: string;
  declare query: string;
  declare activeIndex: number;

  constructor() {
    super();
    this.options = [];
    this.value = '';
    this.values = [];
    this.multiple = false;
    this.searchable = false;
    this.bare = false;
    this.searchPlaceholder = 'Filter options...';
    this.label = 'Options';
    this.query = '';
    this.activeIndex = -1;
  }

  private getFilteredOptions(): ListboxOption[] {
    const q = this.query.trim().toLowerCase();
    if (!q) return this.options;
    return this.options.filter((opt) => opt.label.toLowerCase().includes(q));
  }

  private isSelected(opt: ListboxOption): boolean {
    if (this.multiple) {
      return this.values.includes(opt.value);
    }
    return this.value === opt.value;
  }

  focusSelectedOrFirst(): void {
    const opts = this.getFilteredOptions();
    if (this.searchable) {
      const input = this.shadowRoot?.querySelector<HTMLInputElement>('.search-input');
      if (input) {
        input.focus({ preventScroll: true });
        return;
      }
    }
    const enabledIndices = opts
      .map((opt, idx) => (opt.disabled ? -1 : idx))
      .filter((idx) => idx >= 0);
    if (!enabledIndices.length) return;
    const selectedIdx = enabledIndices.find((idx) => this.isSelected(opts[idx]));
    const targetIdx = selectedIdx ?? enabledIndices[0];
    this.activeIndex = targetIdx;
    void this.updateComplete.then(() => {
      const btn = this.shadowRoot?.querySelector<HTMLButtonElement>(`[data-opt-index="${targetIdx}"]`);
      btn?.focus({ preventScroll: true });
    });
  }

  private selectOption(opt: ListboxOption): void {
    if (opt.disabled) return;
    if (this.multiple) {
      const next = this.values.includes(opt.value)
        ? this.values.filter((v) => v !== opt.value)
        : [...this.values, opt.value];
      this.values = next;
      this.emit('ds-select', { value: opt.value, values: next, option: opt });
    } else {
      this.value = opt.value;
      this.emit('ds-select', { value: opt.value, option: opt });
    }
  }

  private navigateKey(key: string, focusButton: boolean): boolean {
    const opts = this.getFilteredOptions();
    const enabled = opts.filter((o) => !o.disabled);
    if (!enabled.length) return false;

    const currentEnabledIdx = enabled.findIndex((o) => opts.indexOf(o) === this.activeIndex);
    const nextEnabledIdx = getNextIndex(currentEnabledIdx, enabled.length, key, 'vertical');

    if (nextEnabledIdx >= 0) {
      const targetOpt = enabled[nextEnabledIdx];
      const realIdx = opts.indexOf(targetOpt);
      this.activeIndex = realIdx;
      void this.updateComplete.then(() => {
        const btn = this.shadowRoot?.querySelector<HTMLButtonElement>(`[data-opt-index="${realIdx}"]`);
        if (focusButton) {
          btn?.focus({ preventScroll: true });
        } else {
          btn?.scrollIntoView({ block: 'nearest' });
        }
      });
      return true;
    }

    if (key === 'Enter' || (focusButton && key === ' ')) {
      const focused = opts[this.activeIndex];
      const target = focused && !focused.disabled ? focused : !focusButton ? enabled[0] : null;
      if (target && (!focusButton || !this.searchable)) {
        this.selectOption(target);
        return true;
      }
    }
    return false;
  }

  handleExternalKey(key: string): boolean {
    return this.navigateKey(key, false);
  }

  private onListKeyDown(event: KeyboardEvent): void {
    if (this.navigateKey(event.key, true)) {
      event.preventDefault();
    }
  }

  private onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.query = target.value;
    this.activeIndex = 0;
  }

  override render() {
    const filtered = this.getFilteredOptions();
    return html`
      <div part="base" class="listbox-wrap" @keydown=${this.onListKeyDown}>
        ${this.searchable
          ? html`
              <div part="search" class="search-box">
                <ds-icon name="search" size="14"></ds-icon>
                <input
                  class="search-input"
                  type="text"
                  .value=${this.query}
                  placeholder=${this.searchPlaceholder}
                  aria-label=${this.searchPlaceholder}
                  @input=${this.onSearchInput}
                />
              </div>
            `
          : null}
        <div
          part="list"
          class="list ds-scroll"
          role="listbox"
          aria-label=${this.label}
          aria-multiselectable=${this.multiple ? 'true' : 'false'}
        >
          ${filtered.length === 0
            ? html`<div class="empty">No matches</div>`
            : filtered.map((opt, idx) => {
                const selected = this.isSelected(opt);
                return html`
                  <button
                    part="option"
                    type="button"
                    class="option"
                    role="option"
                    data-opt-index=${idx}
                    data-focused=${this.activeIndex === idx ? 'true' : 'false'}
                    aria-selected=${selected ? 'true' : 'false'}
                    ?disabled=${Boolean(opt.disabled)}
                    tabindex=${this.activeIndex === idx || (this.activeIndex < 0 && idx === 0) ? '0' : '-1'}
                    @click=${() => this.selectOption(opt)}
                  >
                    <span class="option-text">
                      <span class="option-label">${opt.label}${opt.badge
                        ? html`<ds-badge pill .tone=${opt.badge.tone}>${opt.badge.label}</ds-badge>`
                        : null}</span>
                      ${opt.description ? html`<span class="option-desc">${opt.description}</span>` : null}
                    </span>
                    ${opt.meta ? html`<span class="option-meta">${opt.meta}</span>` : null}
                    ${!opt.meta || selected ? html`<span class="check" aria-hidden="true">
                      <ds-icon name="check" size="14"></ds-icon>
                    </span>` : null}
                  </button>
                `;
              })}
        </div>
      </div>
    `;
  }
}

defineElement('ds-listbox', DsListbox);

declare global {
  interface HTMLElementTagNameMap {
    'ds-listbox': DsListbox;
  }
}
