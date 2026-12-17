import { css, html } from 'lit';
import { DsFormControl, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';

/** Form-associated single-line input control with tonal elevation and clear support. */
export class DsInput extends DsFormControl {
  static override properties = {
    ...DsFormControl.properties,
    type: { type: String, reflect: true },
    value: { type: String },
    defaultValue: { type: String, attribute: false },
    placeholder: { type: String },
    size: { type: String, reflect: true },
    pill: { type: Boolean, reflect: true },
    clearable: { type: Boolean, reflect: true },
    stepper: { type: Boolean, reflect: true },
    arrows: { type: Boolean, reflect: true },
    min: { type: Number },
    max: { type: Number },
    step: { type: Number },
    autocomplete: { type: String },
    showPassword: { state: true },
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

      .control {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        width: 100%;
        height: 32px;
        padding: 0 var(--space-3);
        border: 0;
        outline: 0;
        border-radius: var(--radius-lg);
        background: var(--color-semantic-background-surface-secondary);
        color: var(--color-semantic-text-primary);
        transition: background-color var(--motion-duration-basic) ease;
      }

      :host([size='sm']) .control {
        height: 28px;
        padding: 0 var(--space-2);
        border-radius: var(--radius-md);
      }

      :host([pill]) .control {
        border-radius: var(--radius-full);
      }

      .control:hover:not(:has(input:disabled)),
      .control:focus-within {
        background: var(--_ds-tonal-hover);
      }

      :host([invalid]) .control {
        background: var(--_ds-tonal-danger);
      }

      :host([disabled]) .control {
        opacity: 0.5;
        cursor: not-allowed;
      }

      input {
        flex: 1 1 auto;
        min-width: 0;
        width: 100%;
        border: 0;
        outline: 0;
        padding: 0;
        margin: 0;
        background: transparent;
        color: inherit;
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
      }

      input:focus,
      input:focus-visible {
        outline: 0;
      }

      input[type='number'] {
        -moz-appearance: textfield;
        appearance: textfield;
      }

      input[type='number']::-webkit-outer-spin-button,
      input[type='number']::-webkit-inner-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }

      input[type='search']::-webkit-search-decoration,
      input[type='search']::-webkit-search-cancel-button {
        -webkit-appearance: none;
        appearance: none;
      }

      :host([stepper]) .control {
        display: inline-flex;
        align-self: flex-start;
        width: auto;
        padding: 2px;
        gap: 0;
      }

      :host([stepper]) input {
        width: 56px;
        text-align: center;
      }

      :host([stepper][arrows]) .control {
        display: flex;
        width: 100%;
        padding: 2px 2px 2px var(--space-3);
        gap: var(--space-1);
      }

      :host([stepper][arrows]) input {
        flex: 1 1 auto;
        min-width: 0;
        width: 100%;
        text-align: left;
        font-variant-numeric: tabular-nums;
      }

      input::placeholder {
        color: var(--color-semantic-text-tertiary);
      }

      input:disabled {
        cursor: not-allowed;
      }

      .clear-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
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

      .search-icon {
        color: var(--color-semantic-text-tertiary);
      }

      .step-arrows {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        gap: 1px;
        margin-left: auto;
      }

      .step-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        cursor: pointer;
      }

      .step-arrows .step-btn {
        width: 22px;
        height: 13px;
        border-radius: var(--radius-xs);
        font-size: var(--font-size-xs);
        line-height: 1;
      }

      .step-arrows .step-btn ds-icon {
        --ds-icon-size: 10px;
      }

      .step-btn:hover:not(:disabled) {
        background: var(--color-semantic-background-surface);
        color: var(--color-semantic-text-primary);
      }

      .step-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }

      .hint {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
      }

      .error {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-danger);
      }
    `,
  ];

  declare type: string;
  declare value: string;
  declare defaultValue: string;
  declare placeholder: string;
  declare size: 'md' | 'sm';
  declare pill: boolean;
  declare clearable: boolean;
  declare stepper: boolean;
  declare arrows: boolean;
  declare min: number | undefined;
  declare max: number | undefined;
  declare step: number;
  declare autocomplete: string;
  declare showPassword: boolean;

  private defaultCaptured = false;

  constructor() {
    super();
    this.type = 'text';
    this.value = '';
    this.defaultValue = '';
    this.placeholder = '';
    this.size = 'md';
    this.pill = false;
    this.clearable = false;
    this.stepper = false;
    this.arrows = false;
    this.min = undefined;
    this.max = undefined;
    this.step = 1;
    this.autocomplete = 'off';
    this.showPassword = false;
  }

  override connectedCallback(): void {
    if (!this.defaultCaptured) {
      this.defaultValue = this.getAttribute('value') ?? this.value;
      this.defaultCaptured = true;
    }
    super.connectedCallback();
  }

  protected override getFormValue(): string {
    return this.value;
  }

  protected override syncValidity(): void {
    const inputEl = this.shadowRoot?.querySelector('input');
    if (this.error) {
      this.internals.setValidity({ customError: true }, this.error, inputEl ?? undefined);
      this.invalid = true;
      return;
    }
    if (this.required && !this.value.trim()) {
      this.internals.setValidity({ valueMissing: true }, 'This field is required.', inputEl ?? undefined);
      return;
    }
    this.internals.setValidity({});
  }

  override formResetCallback(): void {
    this.value = this.defaultValue;
    this.invalid = false;
    this.syncFormState();
  }

  override updated(): void {
    this.syncFormState();
  }

  private onNativeInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    let nextVal = target.value;
    if (this.type === 'number' && typeof this.min === 'number' && this.min >= 0 && nextVal.startsWith('-')) {
      nextVal = String(this.min);
      target.value = nextVal;
    }
    this.value = nextVal;
    this.syncFormState();
    this.emit('ds-input', { value: this.value });
  }

  private onNativeChange(): void {
    if (this.type === 'number' && this.value.trim() !== '') {
      const n = Number(this.value);
      if (Number.isFinite(n)) {
        let clamped = n;
        if (typeof this.min === 'number') clamped = Math.max(this.min, clamped);
        if (typeof this.max === 'number') clamped = Math.min(this.max, clamped);
        if (clamped !== n) this.value = String(clamped);
      }
    }
    this.invalid = !this.checkValidity();
    this.syncFormState();
    this.emit('ds-change', { value: this.value });
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  private onClear(): void {
    if (this.disabled || this.readonly) return;
    this.value = '';
    this.syncFormState();
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.emit('ds-input', { value: '' });
    this.emit('ds-change', { value: '' });
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    this.shadowRoot?.querySelector('input')?.focus();
  }

  private adjustStep(delta: number): void {
    if (this.disabled || this.readonly) return;
    const current = Number(this.value || 0);
    const base = Number.isFinite(current) ? current : 0;
    let next = base + delta * this.step;
    if (typeof this.min === 'number') next = Math.max(this.min, next);
    if (typeof this.max === 'number') next = Math.min(this.max, next);
    this.value = String(next);
    this.syncFormState();
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.emit('ds-input', { value: this.value });
    this.emit('ds-change', { value: this.value });
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  select(): void {
    this.shadowRoot?.querySelector('input')?.select();
  }

  override focus(options?: FocusOptions): void {
    this.shadowRoot?.querySelector('input')?.focus(options);
  }

  override render() {
    const showClear = this.clearable && Boolean(this.value) && !this.disabled && !this.readonly;
    const isPassword = this.type === 'password';
    const inputType = isPassword && this.showPassword ? 'text' : this.type;
    return html`
      <div part="base" class="field">
        ${this.label ? html`<label part="label" class="label" for="control">${this.label}</label>` : null}
        <div part="control" class="control">
          ${this.type === 'search' ? html`<ds-icon class="search-icon" name="search" size="14"></ds-icon>` : null}
          <slot name="prefix"></slot>
          ${this.stepper && !this.arrows
            ? html`
                <button
                  part="step-down"
                  type="button"
                  class="step-btn"
                  aria-label="Decrease"
                  ?disabled=${this.disabled || this.readonly || (typeof this.min === 'number' && Number(this.value || 0) <= this.min)}
                  @click=${() => this.adjustStep(-1)}
                >
                  &minus;
                </button>
              `
            : null}
          <input
            part="input"
            id="control"
            type=${inputType}
            .value=${this.value}
            min=${this.min ?? ''}
            max=${this.max ?? ''}
            step=${this.stepper ? String(this.step) : ''}
            placeholder=${this.placeholder}
            autocomplete=${this.autocomplete}
            ?disabled=${this.disabled}
            ?readonly=${this.readonly}
            ?required=${this.required}
            aria-invalid=${this.invalid || Boolean(this.error) ? 'true' : 'false'}
            @input=${this.onNativeInput}
            @change=${this.onNativeChange}
          />
          ${this.stepper && !this.arrows
            ? html`
                <button
                  part="step-up"
                  type="button"
                  class="step-btn"
                  aria-label="Increase"
                  ?disabled=${this.disabled || this.readonly || (typeof this.max === 'number' && Number(this.value || 0) >= this.max)}
                  @click=${() => this.adjustStep(1)}
                >
                  +
                </button>
              `
            : null}
          ${this.stepper && this.arrows
            ? html`
                <div part="stepper" class="step-arrows">
                  <button
                    part="step-up"
                    type="button"
                    class="step-btn"
                    aria-label="Increase"
                    ?disabled=${this.disabled || this.readonly || (typeof this.max === 'number' && Number(this.value || 0) >= this.max)}
                    @click=${() => this.adjustStep(1)}
                  >
                    <ds-icon name="chevron-up" size="12"></ds-icon>
                  </button>
                  <button
                    part="step-down"
                    type="button"
                    class="step-btn"
                    aria-label="Decrease"
                    ?disabled=${this.disabled || this.readonly || (typeof this.min === 'number' && Number(this.value || 0) <= this.min)}
                    @click=${() => this.adjustStep(-1)}
                  >
                    <ds-icon name="chevron-down" size="12"></ds-icon>
                  </button>
                </div>
              `
            : null}
          ${isPassword && !this.disabled
            ? html`
                <button
                  part="password-toggle"
                  type="button"
                  class="clear-btn"
                  aria-label=${this.showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed=${this.showPassword ? 'true' : 'false'}
                  @click=${() => {
                    this.showPassword = !this.showPassword;
                  }}
                >
                  <ds-icon name=${this.showPassword ? 'eye-off' : 'eye'} size="14"></ds-icon>
                </button>
              `
            : null}
          ${showClear
            ? html`
                <button
                  part="clear"
                  type="button"
                  class="clear-btn"
                  aria-label="Clear input"
                  @click=${this.onClear}
                >
                  <ds-icon name="close" size="12"></ds-icon>
                </button>
              `
            : null}
          <slot name="suffix"></slot>
        </div>
        ${this.error
          ? html`<div part="error" class="error">${this.error}</div>`
          : this.hint
            ? html`<div part="hint" class="hint">${this.hint}</div>`
            : null}
      </div>
    `;
  }
}

defineElement('ds-input', DsInput);

declare global {
  interface HTMLElementTagNameMap {
    'ds-input': DsInput;
  }
}
