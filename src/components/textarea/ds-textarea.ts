import { css, html } from 'lit';
import { DsFormControl, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

/** Form-associated multiline textarea control using tonal elevation and zero-border styling. */
export class DsTextarea extends DsFormControl {
  static override properties = {
    ...DsFormControl.properties,
    value: { type: String },
    defaultValue: { type: String, attribute: false },
    placeholder: { type: String },
    rows: { type: Number },
    resize: { type: String, reflect: true },
    autogrow: { type: Boolean, reflect: true },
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

      textarea {
        width: 100%;
        min-height: 72px;
        padding: var(--space-2) var(--space-3);
        border: 0;
        outline: 0;
        border-radius: var(--radius-xl);
        background: var(--color-semantic-background-surface-secondary);
        color: var(--color-semantic-text-primary);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        line-height: var(--font-line-height-body);
        resize: none;
        transition: background-color var(--motion-duration-basic) ease;
      }

      :host([resize='vertical']) textarea {
        resize: vertical;
      }

      :host([autogrow]) textarea {
        min-height: 36px;
        padding-bottom: var(--space-3);
        field-sizing: content;
        overflow-x: hidden;
        overflow-y: auto;
      }

      textarea::placeholder {
        color: var(--color-semantic-text-tertiary);
      }

      textarea:hover:not(:disabled),
      textarea:focus,
      textarea:focus-visible {
        background: var(--_ds-tonal-hover);
        outline: 0;
      }

      :host([invalid]) textarea {
        background: var(--_ds-tonal-danger);
      }

      textarea:disabled {
        opacity: 0.5;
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

  declare value: string;
  declare defaultValue: string;
  declare placeholder: string;
  declare rows: number;
  declare resize: 'none' | 'vertical';
  declare autogrow: boolean;

  private defaultCaptured = false;

  constructor() {
    super();
    this.value = '';
    this.defaultValue = '';
    this.placeholder = '';
    this.rows = 3;
    this.resize = 'none';
    this.autogrow = false;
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
    const el = this.shadowRoot?.querySelector('textarea');
    if (this.error) {
      this.internals.setValidity({ customError: true }, this.error, el ?? undefined);
      this.invalid = true;
      return;
    }
    if (this.required && !this.value.trim()) {
      this.internals.setValidity({ valueMissing: true }, 'This field is required.', el ?? undefined);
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
    const target = event.target as HTMLTextAreaElement;
    this.value = target.value;
    this.syncFormState();
    this.emit('ds-input', { value: this.value });
  }

  private onNativeChange(): void {
    this.invalid = !this.checkValidity();
    this.emit('ds-change', { value: this.value });
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  select(): void {
    this.shadowRoot?.querySelector('textarea')?.select();
  }

  override focus(options?: FocusOptions): void {
    this.shadowRoot?.querySelector('textarea')?.focus(options);
  }

  override render() {
    return html`
      <div part="base" class="field">
        ${this.label ? html`<label part="label" class="label" for="control">${this.label}</label>` : null}
        <textarea
          part="control"
          class="ds-scroll"
          id="control"
          rows=${this.rows}
          .value=${this.value}
          placeholder=${this.placeholder}
          ?disabled=${this.disabled}
          ?readonly=${this.readonly}
          ?required=${this.required}
          aria-invalid=${this.invalid || Boolean(this.error) ? 'true' : 'false'}
          @input=${this.onNativeInput}
          @change=${this.onNativeChange}
        ></textarea>
        ${this.error
          ? html`<div part="error" class="error">${this.error}</div>`
          : this.hint
            ? html`<div part="hint" class="hint">${this.hint}</div>`
            : null}
      </div>
    `;
  }
}

defineElement('ds-textarea', DsTextarea);

declare global {
  interface HTMLElementTagNameMap {
    'ds-textarea': DsTextarea;
  }
}
