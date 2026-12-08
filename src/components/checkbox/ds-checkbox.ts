import { css, html } from 'lit';
import { DsFormControl, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';

/** Form-associated checkbox supporting checked, indeterminate, and FormData reset. */
export class DsCheckbox extends DsFormControl {
  static override properties = {
    ...DsFormControl.properties,
    checked: { type: Boolean, reflect: true },
    defaultChecked: { type: Boolean, attribute: false },
    indeterminate: { type: Boolean, reflect: true },
    value: { type: String },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-flex;
      }

      .wrap {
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
        opacity: 0;
        width: 1px;
        height: 1px;
        margin: 0;
        pointer-events: none;
      }

      .control {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 16px;
        height: 16px;
        flex-shrink: 0;
        border-radius: var(--radius-xs);
        border: 1px solid var(--color-semantic-border-strong);
        background: transparent;
        color: var(--color-semantic-background-canvas);
        transition:
          background-color var(--motion-duration-basic) ease,
          border-color var(--motion-duration-basic) ease,
          transform var(--motion-duration-basic) var(--motion-easing-enter);
      }

      .wrap:active:not([data-disabled='true']) .control {
        transform: scale(0.95);
      }

      input:focus-visible + .control {
        outline: 2px solid var(--color-semantic-ring-focus);
        outline-offset: 2px;
      }

      :host([checked]) .control,
      :host([indeterminate]) .control {
        border-color: var(--color-semantic-text-primary);
        background: var(--color-semantic-text-primary);
      }

      ds-icon {
        opacity: 0;
        transform: scale(0.75);
        transition:
          opacity var(--motion-duration-basic) ease,
          transform var(--motion-duration-basic) var(--motion-easing-enter);
      }

      :host([checked]) ds-icon,
      :host([indeterminate]) ds-icon {
        opacity: 1;
        transform: scale(1);
      }
    `,
  ];

  declare checked: boolean;
  declare defaultChecked: boolean;
  declare indeterminate: boolean;
  declare value: string;

  private defaultCaptured = false;

  constructor() {
    super();
    this.checked = false;
    this.defaultChecked = false;
    this.indeterminate = false;
    this.value = 'on';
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

  private onChange(event: Event): void {
    if (this.disabled) return;
    const input = event.target as HTMLInputElement;
    this.indeterminate = false;
    this.checked = input.checked;
    this.syncFormState();
    this.emit('ds-change', { checked: this.checked, value: this.value });
  }

  override focus(options?: FocusOptions): void {
    this.shadowRoot?.querySelector('input')?.focus(options);
  }

  override render() {
    const iconName = this.indeterminate ? 'minus' : 'check';
    return html`
      <label part="base" class="wrap" data-disabled=${this.disabled ? 'true' : 'false'}>
        <input
          type="checkbox"
          .checked=${this.checked}
          ?disabled=${this.disabled}
          ?required=${this.required}
          aria-checked=${this.indeterminate ? 'mixed' : String(this.checked)}
          @change=${this.onChange}
        />
        <span part="control" class="control" aria-hidden="true">
          <ds-icon name=${iconName} size="12"></ds-icon>
        </span>
        <span part="label"><slot>${this.label}</slot></span>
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
