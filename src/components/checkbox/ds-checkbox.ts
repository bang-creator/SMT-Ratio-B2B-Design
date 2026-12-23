import { css, html } from 'lit';
import { DsFormControl, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

/** Form-associated checkbox supporting checked, indeterminate, and FormData reset. */
export class DsCheckbox extends DsFormControl {
  static override properties = {
    ...DsFormControl.properties,
    checked: { type: Boolean, reflect: true },
    defaultChecked: { type: Boolean, attribute: false },
    indeterminate: { type: Boolean, reflect: true },
    value: { type: String },
    hasSlottedLabel: { state: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-flex;
      }

      .wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        cursor: pointer;
        user-select: none;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-primary);
      }

      :host([disabled]) .wrap {
        opacity: 0.5;
        cursor: not-allowed;
      }

      input {
        position: absolute;
        top: 0;
        left: 0;
        opacity: 0;
        width: 1px;
        height: 1px;
        margin: 0;
        pointer-events: none;
      }

      .control {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        flex-shrink: 0;
        border: 0;
        border-radius: var(--radius-xs);
        box-shadow: 0 0 0 1px var(--color-semantic-border-default) inset;
        background: transparent;
        color: var(--color-semantic-background-canvas);
        transition: box-shadow var(--motion-duration-moderate) cubic-bezier(0.16, 1, 0.3, 1), background-color var(--motion-duration-moderate) cubic-bezier(0.16, 1, 0.3, 1), transform 0.1s ease;
      }
      .wrap:hover:not([data-disabled='true']) .control { box-shadow: 0 0 0 1px var(--color-semantic-border-strong) inset; }
      .wrap:active:not([data-disabled='true']) .control { transform: scale(0.94); }
      input:focus-visible + .control { outline: 2px solid var(--color-semantic-ring-focus); outline-offset: 2px; }
      :host([checked]) .wrap .control, :host([indeterminate]) .wrap .control {
        background: var(--color-semantic-text-primary);
        box-shadow: 0 0 0 1px var(--color-semantic-text-primary) inset;
      }
      .mark { position: absolute; width: 12px; height: 12px; opacity: 0; transition: opacity 240ms ease; }
      .check path { stroke-dasharray: 16; stroke-dashoffset: 16; transition: stroke-dashoffset 480ms cubic-bezier(0.16, 1, 0.3, 1) 80ms; }
      .dash path { stroke-dasharray: 12; stroke-dashoffset: 12; transition: stroke-dashoffset 400ms cubic-bezier(0.16, 1, 0.3, 1) 80ms; }
      :host([checked]:not([indeterminate])) .check, :host([indeterminate]) .dash { opacity: 1; }
      :host([checked]:not([indeterminate])) .check path, :host([indeterminate]) .dash path { stroke-dashoffset: 0; }
      @media (prefers-reduced-motion: reduce) {
        .mark path { transition-delay: 0s; }
      }
    `,
  ];

  declare checked: boolean;
  declare defaultChecked: boolean;
  declare indeterminate: boolean;
  declare value: string;
  declare hasSlottedLabel: boolean;

  private defaultCaptured = false;

  constructor() {
    super();
    this.checked = false;
    this.defaultChecked = false;
    this.indeterminate = false;
    this.value = 'on';
    this.hasSlottedLabel = false;
  }

  override connectedCallback(): void {
    if (!this.defaultCaptured) {
      this.defaultChecked = this.hasAttribute('checked') || this.checked;
      this.defaultCaptured = true;
    }
    super.connectedCallback();
  }

  protected override getFormValue(): string | null {
    return this.checked ? this.value : null;
  }

  protected override syncValidity(): void {
    const input = this.shadowRoot?.querySelector('input');
    if (this.required && !this.checked) {
      this.internals.setValidity({ valueMissing: true }, 'Please check this box to continue.', input ?? undefined);
      return;
    }
    this.internals.setValidity({});
  }

  override formResetCallback(): void {
    this.checked = this.defaultChecked;
    this.indeterminate = false;
    this.syncFormState();
  }

  override updated(): void {
    const input = this.shadowRoot?.querySelector('input');
    if (input) {
      input.indeterminate = this.indeterminate;
    }
    this.syncFormState();
  }

  private onSlotChange(event: Event): void {
    const slot = event.target as HTMLSlotElement;
    this.hasSlottedLabel = slot
      .assignedNodes({ flatten: true })
      .some((node) => node.nodeType === Node.ELEMENT_NODE || Boolean(node.textContent?.trim()));
  }

  private onChange(event: Event): void {
    if (this.disabled) return;
    const input = event.target as HTMLInputElement;
    this.indeterminate = false;
    this.checked = input.checked;
    this.syncFormState();
    this.emit('ds-change', { checked: this.checked, value: this.value });
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  override focus(options?: FocusOptions): void {
    this.shadowRoot?.querySelector('input')?.focus(options);
  }

  override render() {
    const hasLabel = Boolean(this.label) || this.hasSlottedLabel;
    return html`
      <label part="base" class="wrap" data-disabled=${this.disabled ? 'true' : 'false'}>
        <input
          type="checkbox"
          .checked=${this.checked}
          ?disabled=${this.disabled}
          ?required=${this.required}
          aria-label=${this.getAttribute('aria-label') || this.label || 'Checkbox'}
          aria-checked=${this.indeterminate ? 'mixed' : String(this.checked)}
          @change=${this.onChange}
        />
        <span part="control" class="control" aria-hidden="true">
          <svg class="mark check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8l3.2 3.2L13 4.5"></path></svg>
          <svg class="mark dash" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10"></path></svg>
        </span>
        <span part="label" ?hidden=${!hasLabel}><slot @slotchange=${this.onSlotChange}>${this.label}</slot></span>
      </label>
    `;
  }
}

defineElement('ds-checkbox', DsCheckbox);

declare global {
  interface HTMLElementTagNameMap {
    'ds-checkbox': DsCheckbox;
  }
}
