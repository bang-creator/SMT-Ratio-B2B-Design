import { css, html } from 'lit';
import { DsFormControl, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';
import '../../primitives/ds-popover.js';
import '../../primitives/ds-listbox.js';
import type { DsPopover } from '../../primitives/ds-popover.js';
import type { DsListbox, ListboxOption } from '../../primitives/ds-listbox.js';

export type SelectOption = ListboxOption;

/**
 * Form-associated select control rendering its menu in the Native Top Layer
 * via <ds-popover> + <ds-listbox> so it never clips inside overflow:hidden containers.
 */
export class DsSelect extends DsFormControl {
  static override properties = {
    ...DsFormControl.properties,
    options: { type: Array },
    value: { type: String, reflect: true },
    values: { type: Array },
    defaultValue: { type: String, attribute: false },
    multiple: { type: Boolean, reflect: true },
    searchable: { type: Boolean, reflect: true },
    searchPlaceholder: { type: String, attribute: 'search-placeholder' },
    placeholder: { type: String },
    size: { type: String, reflect: true },
    variant: { type: String, reflect: true },
    clearable: { type: Boolean, reflect: true },
    open: { type: Boolean, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
        width: 100%;
      }

      .field {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
      }

      .label {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
      }

      ds-popover {
        display: block;
        width: 100%;
      }

      .trigger {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        width: 100%;
        height: 32px;
        padding: 0 var(--space-3);
        border: 0;
        outline: 0;
        border-radius: var(--radius-lg);
        background: var(--color-semantic-background-surface-secondary);
        color: var(--color-semantic-text-primary);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        text-align: left;
        cursor: pointer;
        transition: background-color var(--motion-duration-basic) ease;
      }

      :host([size='sm']) .trigger {
        height: 28px;
        padding: 0 var(--space-2);
        border-radius: var(--radius-md);
        font-size: var(--font-size-xs);
      }

      .trigger:hover:not(:disabled),
      .trigger:focus-visible {
        background: var(--_ds-tonal-hover);
        outline: 0;
      }

      .trigger:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }

      :host([invalid]) .trigger {
        background: var(--_ds-tonal-danger);
      }

      .value-text {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .value-text[data-placeholder='true'] {
        color: var(--color-semantic-text-tertiary);
      }

      .chevron {
        color: var(--color-semantic-text-secondary);
        transition: transform var(--motion-duration-basic) var(--motion-easing-enter);
      }

      :host([variant='filter']) {
        display: inline-block;
        width: auto;
      }

      :host([variant='filter']) ds-popover {
        display: inline-block;
        width: auto;
      }

      :host([variant='filter']) .trigger {
        width: auto;
        border-radius: var(--radius-full);
        background: var(--color-semantic-background-surface-secondary);
        color: var(--color-semantic-text-secondary);
      }

      :host([variant='filter']) .trigger:hover:not(:disabled),
      :host([variant='filter']) .trigger:focus-visible {
        background: var(--_ds-tonal-hover);
        color: var(--color-semantic-text-primary);
      }

      :host([variant='filter']) .trigger[data-active='true'] {
        background: color-mix(in srgb, var(--color-semantic-accent-control) 14%, var(--color-semantic-background-surface-secondary));
        color: var(--color-semantic-text-primary);
      }

      .clear-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        padding: 0;
        border: 0;
        border-radius: var(--radius-full);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        cursor: pointer;
      }

      .clear-btn:hover {
        color: var(--color-semantic-text-primary);
        background: color-mix(in srgb, currentColor 10%, transparent);
      }

      :host([open]) .chevron {
        transform: rotate(180deg);
      }

      .slotted-source {
        display: none;
      }

      .error {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-danger);
      }

      .hint {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
      }
    `,
  ];

  declare options: SelectOption[];
  declare value: string;
  declare values: string[];
  declare defaultValue: string;
  declare multiple: boolean;
  declare searchable: boolean;
  declare searchPlaceholder: string;
  declare placeholder: string;
  declare size: 'md' | 'sm';
  declare variant: 'default' | 'filter';
  declare clearable: boolean;
  declare open: boolean;

  private slottedOptions: SelectOption[] = [];
  private defaultCaptured = false;

  constructor() {
    super();
    this.options = [];
    this.value = '';
    this.values = [];
    this.defaultValue = '';
    this.multiple = false;
    this.searchable = false;
    this.searchPlaceholder = 'Filter options...';
    this.placeholder = 'Select...';
    this.size = 'md';
    this.variant = 'default';
    this.clearable = false;
    this.open = false;
  }

  override connectedCallback(): void {
    if (!this.defaultCaptured) {
      this.defaultValue = this.getAttribute('value') ?? this.value;
      this.defaultCaptured = true;
    }
    super.connectedCallback();
  }

  private getResolvedOptions(): SelectOption[] {
    return this.options.length > 0 ? this.options : this.slottedOptions;
  }

  private readSlottedOptions(): void {
    const els = Array.from(this.querySelectorAll('option'));
    this.slottedOptions = els.map((opt) => ({
      value: opt.value ?? opt.textContent?.trim() ?? '',
      label: opt.textContent?.trim() ?? '',
      disabled: opt.disabled,
    }));
    if (!this.value && !this.multiple) {
      const selected = els.find((opt) => opt.hasAttribute('selected'));
      if (selected) {
        this.value = selected.value ?? selected.textContent?.trim() ?? '';
        if (!this.defaultValue) this.defaultValue = this.value;
      }
    }
    this.requestUpdate();
  }

  protected override getFormValue(): string | FormData | null {
    if (this.multiple) {
      if (!this.values.length) return null;
      const fd = new FormData();
      for (const val of this.values) {
        fd.append(this.name || 'value', val);
      }
      return fd;
    }
    return this.value || null;
  }

  protected override syncValidity(): void {
    const trigger = this.shadowRoot?.querySelector<HTMLElement>('.trigger');
    if (this.error) {
      this.internals.setValidity({ customError: true }, this.error, trigger ?? undefined);
      this.invalid = true;
      return;
    }
    const empty = this.multiple ? this.values.length === 0 : !this.value;
    if (this.required && empty) {
      this.internals.setValidity({ valueMissing: true }, 'Please select an option.', trigger ?? undefined);
      return;
    }
    this.internals.setValidity({});
  }

  override formResetCallback(): void {
    this.value = this.defaultValue;
    this.values = [];
    this.invalid = false;
    this.open = false;
    this.syncFormState();
  }

  override updated(): void {
    this.syncFormState();
  }

  private getDisplayLabel(): string {
    const resolved = this.getResolvedOptions();
    if (this.multiple) {
      if (!this.values.length) return this.placeholder;
      if (this.values.length === 1) {
        return resolved.find((o) => o.value === this.values[0])?.label ?? this.values[0];
      }
      return `${this.values.length} selected`;
    }
    if (!this.value) return this.placeholder;
    return resolved.find((o) => o.value === this.value)?.label ?? this.value;
  }

  private toggleOpen(): void {
    if (this.disabled || this.readonly) return;
    this.open = !this.open;
    if (this.open) {
      void this.updateComplete.then(() => {
        this.shadowRoot?.querySelector<DsListbox>('ds-listbox')?.focusSelectedOrFirst();
      });
    }
  }

  private onTriggerKeyDown(event: KeyboardEvent): void {
    if (this.disabled || this.readonly) return;
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!this.open) {
        this.toggleOpen();
      }
    }
  }

  private onListboxSelect(event: CustomEvent<{ value: string; values?: string[] }>): void {
    if (this.multiple) {
      this.values = event.detail.values ?? [];
      this.syncFormState();
      this.emit('ds-change', { values: this.values });
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    } else {
      this.value = event.detail.value;
      this.invalid = false;
      this.syncFormState();
      this.shadowRoot?.querySelector<DsPopover>('ds-popover')?.hide(true);
      this.emit('ds-change', { value: this.value });
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }
  }

  private onClearSelection(event: Event): void {
    event.stopPropagation();
    if (this.disabled || this.readonly) return;
    this.value = '';
    this.values = [];
    this.syncFormState();
    this.emit('ds-change', this.multiple ? { values: [] } : { value: '' });
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  override focus(options?: FocusOptions): void {
    this.shadowRoot?.querySelector<HTMLButtonElement>('.trigger')?.focus(options);
  }

  override render() {
    const resolved = this.getResolvedOptions();
    const isEmpty = this.multiple ? this.values.length === 0 : !this.value;
    const showClear = this.clearable && !isEmpty && !this.disabled && !this.readonly;
    return html`
      <div part="base" class="field">
        ${this.label ? html`<span part="label" class="label">${this.label}</span>` : null}
        <div class="slotted-source">
          <slot @slotchange=${this.readSlottedOptions}></slot>
        </div>
        <ds-popover
          ?match-width=${this.variant !== 'filter'}
          .open=${this.open}
          @ds-open=${() => { this.open = true; }}
          @ds-close=${() => { this.open = false; }}
        >
          <button
            slot="trigger"
            part="trigger"
            type="button"
            class="trigger"
            role="combobox"
            data-active=${isEmpty ? 'false' : 'true'}
            aria-haspopup="listbox"
            aria-expanded=${this.open ? 'true' : 'false'}
            aria-label=${this.label || this.getAttribute('aria-label') || this.placeholder}
            ?disabled=${this.disabled}
            @click=${this.toggleOpen}
            @keydown=${this.onTriggerKeyDown}
          >
            <span part="value" class="value-text" data-placeholder=${isEmpty ? 'true' : 'false'}>
              ${this.getDisplayLabel()}
            </span>
            ${showClear
              ? html`
                  <span
                    part="clear"
                    class="clear-btn"
                    role="button"
                    tabindex="-1"
                    aria-label="Clear selection"
                    @click=${this.onClearSelection}
                  >
                    <ds-icon name="close" size="12"></ds-icon>
                  </span>
                `
              : null}
            <ds-icon class="chevron" name="chevron-down" size="14"></ds-icon>
          </button>

          <ds-listbox
            part="panel"
            .options=${resolved}
            .value=${this.value}
            .values=${this.values}
            ?multiple=${this.multiple}
            ?searchable=${this.searchable}
            .searchPlaceholder=${this.searchPlaceholder}
            .label=${this.label || this.getAttribute('aria-label') || 'Options'}
            @ds-select=${this.onListboxSelect}
          ></ds-listbox>
        </ds-popover>
        ${this.error
          ? html`<div part="error" class="error">${this.error}</div>`
          : this.hint
            ? html`<div part="hint" class="hint">${this.hint}</div>`
            : null}
      </div>
    `;
  }
}

defineElement('ds-select', DsSelect);

declare global {
  interface HTMLElementTagNameMap {
    'ds-select': DsSelect;
  }
}
