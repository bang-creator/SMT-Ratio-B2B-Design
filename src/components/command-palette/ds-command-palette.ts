import { css, html } from 'lit';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';
import '../dialog/ds-dialog.js';
import '../../primitives/ds-listbox.js';
import type { DsListbox, ListboxOption } from '../../primitives/ds-listbox.js';

/**
 * Top-Layer Command Palette composing bare <ds-dialog> + compact search header + bare <ds-listbox>
 * with AbortController-managed Cmd/Ctrl+K shortcut.
 */
export class DsCommandPalette extends DsElement {
  static override properties = {
    open: { type: Boolean, reflect: true },
    items: { type: Array },
    placeholder: { type: String },
    groupLabel: { type: String, attribute: 'group-label' },
    hotkey: { type: Boolean },
    query: { state: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: contents;
      }

      ds-dialog::part(dialog) {
        width: min(600px, calc(100vw - var(--space-8)));
        margin: clamp(56px, 14vh, 136px) auto auto;
        border-radius: var(--radius-3xl);
        background: var(--color-semantic-background-menu);
        box-shadow: var(--ds-command-palette-shadow, var(--shadow-lg));
      }

      .cmd-header {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        min-height: 52px;
        padding: var(--space-3) var(--space-4);
        border-bottom: 1px solid var(--color-semantic-border-subtle);
        color: var(--color-semantic-text-tertiary);
        box-sizing: border-box;
      }

      .cmd-input {
        flex: 1;
        min-width: 0;
        border: 0;
        outline: 0;
        padding: 0;
        background: transparent;
        color: var(--color-semantic-text-primary);
        font: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        line-height: var(--font-line-height-normal);
      }

      .cmd-input::placeholder {
        color: var(--color-semantic-text-tertiary);
      }

      .cmd-input:focus,
      .cmd-input:focus-visible {
        outline: 0;
      }

      .esc-key {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 22px;
        border: 0;
        border-radius: var(--radius-md);
        padding: 0 var(--space-2);
        background: var(--ds-command-palette-key-bg, var(--color-semantic-background-surface-secondary));
        color: var(--color-semantic-text-secondary);
        font-family: var(--font-family-mono);
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        line-height: 1;
        cursor: pointer;
      }

      .esc-key:hover {
        color: var(--color-semantic-text-primary);
        background: var(--ds-command-palette-key-hover-bg, var(--color-semantic-background-menu-hover));
      }

      .cmd-group {
        padding: var(--space-2) var(--space-4) var(--space-1);
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-tertiary);
        user-select: none;
      }

      ds-listbox {
        display: block;
        width: 100%;
        min-width: 0;
      }

      ds-listbox::part(base),
      ds-listbox::part(list) {
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
      }

      ds-listbox::part(list) {
        max-height: min(360px, 52vh);
        padding: var(--space-1) var(--space-2) var(--space-2);
      }

      ds-listbox::part(option) {
        box-sizing: border-box;
      }
    `,
  ];

  declare open: boolean;
  declare items: ListboxOption[];
  declare placeholder: string;
  declare groupLabel: string;
  declare hotkey: boolean;
  declare query: string;

  constructor() {
    super();
    this.open = false;
    this.items = [];
    this.placeholder = 'Search for anything...';
    this.groupLabel = '';
    this.hotkey = true;
    this.query = '';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.listen(window, 'keydown', (event: KeyboardEvent) => {
      if (!this.hotkey) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        this.open = !this.open;
      }
    });
  }

  show(): void {
    this.open = true;
  }

  close(): void {
    this.open = false;
  }

  private getFilteredItems(): ListboxOption[] {
    const q = this.query.trim().toLowerCase();
    if (!q) return this.items;
    return this.items.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        Boolean(opt.description && opt.description.toLowerCase().includes(q)),
    );
  }

  private onDialogOpen(): void {
    this.open = true;
    this.query = '';
    void this.updateComplete.then(() => {
      const listbox = this.shadowRoot?.querySelector<DsListbox>('ds-listbox');
      if (listbox) listbox.activeIndex = this.items.length > 0 ? 0 : -1;
      this.shadowRoot?.querySelector<HTMLInputElement>('.cmd-input')?.focus({ preventScroll: true });
    });
    this.emit('ds-open');
  }

  private onDialogClose(): void {
    this.open = false;
    this.query = '';
    this.emit('ds-close');
  }

  private onQueryInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.query = target.value;
    const listbox = this.shadowRoot?.querySelector<DsListbox>('ds-listbox');
    if (listbox) {
      listbox.activeIndex = this.getFilteredItems().length > 0 ? 0 : -1;
    }
  }

  private onInputKeyDown(event: KeyboardEvent): void {
    const listbox = this.shadowRoot?.querySelector<DsListbox>('ds-listbox');
    if (listbox?.handleExternalKey(event.key)) {
      event.preventDefault();
    }
  }

  private onSelect(event: CustomEvent<{ value: string; option: ListboxOption }>): void {
    event.stopPropagation();
    this.open = false;
    this.emit('ds-select', event.detail);
  }

  override render() {
    const filteredItems = this.getFilteredItems();
    return html`
      <ds-dialog
        label="Command palette"
        size="md"
        bare
        .open=${this.open}
        @ds-open=${this.onDialogOpen}
        @ds-close=${this.onDialogClose}
      >
        <div part="header" class="cmd-header">
          <ds-icon name="search" size="16"></ds-icon>
          <input
            part="search"
            class="cmd-input"
            type="text"
            .value=${this.query}
            placeholder=${this.placeholder}
            aria-label="Search commands"
            @input=${this.onQueryInput}
            @keydown=${this.onInputKeyDown}
          />
          <button part="esc" type="button" class="esc-key" @click=${() => this.close()}>esc</button>
        </div>
        ${this.groupLabel && filteredItems.length > 0
          ? html`<div class="cmd-group">${this.groupLabel}</div>`
          : null}
        <ds-listbox
          bare
          .options=${filteredItems}
          label="Command items"
          @ds-select=${this.onSelect}
        ></ds-listbox>
      </ds-dialog>
    `;
  }
}

defineElement('ds-command-palette', DsCommandPalette);

declare global {
  interface HTMLElementTagNameMap {
    'ds-command-palette': DsCommandPalette;
  }
}
