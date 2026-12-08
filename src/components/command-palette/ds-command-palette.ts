import { css, html } from 'lit';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../dialog/ds-dialog.js';
import '../../primitives/ds-listbox.js';
import type { DsListbox, ListboxOption } from '../../primitives/ds-listbox.js';

/**
 * Top-Layer Command Palette composing <ds-dialog> + <ds-listbox searchable>
 * with AbortController-managed Cmd/Ctrl+K shortcut.
 */
export class DsCommandPalette extends DsElement {
  static override properties = {
    open: { type: Boolean, reflect: true },
    items: { type: Array },
    placeholder: { type: String },
    hotkey: { type: Boolean },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: contents;
      }
    `,
  ];

  declare open: boolean;
  declare items: ListboxOption[];
  declare placeholder: string;
  declare hotkey: boolean;

  constructor() {
    super();
    this.open = false;
    this.items = [];
    this.placeholder = 'Search for anything...';
    this.hotkey = true;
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

  private onDialogOpen(): void {
    this.open = true;
    void this.updateComplete.then(() => {
      this.shadowRoot?.querySelector<DsListbox>('ds-listbox')?.focusSelectedOrFirst();
    });
    this.emit('ds-open');
  }

  private onDialogClose(): void {
    this.open = false;
    this.emit('ds-close');
  }

  private onSelect(event: CustomEvent<{ value: string; option: ListboxOption }>): void {
    event.stopPropagation();
    this.open = false;
    this.emit('ds-select', event.detail);
  }

  override render() {
    return html`
      <ds-dialog
        label="Command palette"
        hide-close
        .open=${this.open}
        @ds-open=${this.onDialogOpen}
        @ds-close=${this.onDialogClose}
      >
        <ds-listbox
          searchable
          .options=${this.items}
          .searchPlaceholder=${this.placeholder}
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
