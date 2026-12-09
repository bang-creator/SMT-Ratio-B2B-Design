import { css, html } from 'lit';
import { DsFormControl, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

/** Form-associated toggle switch using transform-only thumb motion. */
export class DsSwitch extends DsFormControl {
  static override properties = {
    ...DsFormControl.properties,
    checked: { type: Boolean, reflect: true },
    defaultChecked: { type: Boolean, attribute: false },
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
        gap: var(--space-3);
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

      .track {
        position: relative;
        display: inline-flex;
        align-items: center;
        width: 34px;
        height: 20px;
        padding: 2px;
        border: 0;
        border-radius: var(--radius-full);
        background: var(--color-primitive-gray-250);
        cursor: inherit;
        transition: background-color var(--motion-duration-basic) ease;
      }

      .track:focus-visible {
        outline: 2px solid var(--color-semantic-ring-focus);
        outline-offset: 2px;
      }

      :host([checked]) .track {
        background: var(--color-semantic-text-primary);
      }

      .thumb {
        width: 16px;
        height: 16px;
        border-radius: var(--radius-full);
        background: var(--color-semantic-background-canvas);
        box-shadow: var(--shadow-thumb);
        transform: translateX(0);
        transition: transform var(--motion-duration-basic) var(--motion-easing-enter);
      }

      :host([checked]) .thumb {
        transform: translateX(14px);
      }
    `,
  ];

  declare checked: boolean;
  declare defaultChecked: boolean;
  declare value: string;

  private defaultCaptured = false;

  constructor() {
    super();
    this.checked = false;
    this.defaultChecked = false;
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
    const btn = this.shadowRoot?.querySelector('button');
    if (this.required && !this.checked) {
      this.internals.setValidity({ valueMissing: true }, 'Please turn on this switch.', btn ?? undefined);
      return;
    }
    this.internals.setValidity({});
  }

  override formResetCallback(): void {
    this.checked = this.defaultChecked;
    this.syncFormState();
  }

  override updated(): void {
    this.syncFormState();
  }

  private toggleChecked(): void {
    if (this.disabled || this.readonly) return;
    this.checked = !this.checked;
    this.syncFormState();
    this.emit('ds-change', { checked: this.checked, value: this.value });
  }

  override focus(options?: FocusOptions): void {
    this.shadowRoot?.querySelector('button')?.focus(options);
  }

  override render() {
    return html`
      <label part="base" class="wrap" @click=${(e: Event) => { e.preventDefault(); this.toggleChecked(); }}>
        <button
          part="control"
          type="button"
          class="track"
          role="switch"
          aria-checked=${this.checked ? 'true' : 'false'}
          ?disabled=${this.disabled}
        >
          <span part="thumb" class="thumb"></span>
        </button>
        <span part="label"><slot>${this.label}</slot></span>
      </label>
    `;
  }
}

defineElement('ds-switch', DsSwitch);

declare global {
  interface HTMLElementTagNameMap {
    'ds-switch': DsSwitch;
  }
}
