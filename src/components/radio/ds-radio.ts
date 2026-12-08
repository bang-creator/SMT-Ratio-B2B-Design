import { css, html } from 'lit';
import { DsElement, DsFormControl, defineElement, getNextIndex } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

/** Individual radio item controlled by an ancestor <ds-radio-group>. */
export class DsRadio extends DsElement {
  static override properties = {
    value: { type: String, reflect: true },
    checked: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    focusable: { type: Boolean, attribute: 'focusable', reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-flex;
      }

      .item {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        cursor: pointer;
        user-select: none;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-primary);
        outline: none;
        border-radius: var(--radius-xs);
      }

      :host([disabled]) .item {
        opacity: 0.5;
        cursor: not-allowed;
      }

      .control {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 16px;
        height: 16px;
        flex-shrink: 0;
        border-radius: var(--radius-full);
        border: 1px solid var(--color-semantic-border-strong);
        background: transparent;
        transition: border-color var(--motion-duration-basic) ease;
      }

      :host([checked]) .control {
        border-color: var(--color-semantic-text-primary);
      }

      .dot {
        width: 8px;
        height: 8px;
        border-radius: var(--radius-full);
        background: var(--color-semantic-text-primary);
        transform: scale(0);
        transition: transform var(--motion-duration-basic) var(--motion-easing-enter);
      }

      :host([checked]) .dot {
        transform: scale(1);
      }
    `,
  ];

  declare value: string;
  declare checked: boolean;
  declare disabled: boolean;
  declare focusable: boolean;

  constructor() {
    super();
    this.value = '';
    this.checked = false;
    this.disabled = false;
    this.focusable = false;
  }

  override focus(options?: FocusOptions): void {
    this.shadowRoot?.querySelector<HTMLElement>('.item')?.focus(options);
  }

  private onClick(): void {
    if (this.disabled) return;
    this.emit('ds-radio-pick', { value: this.value });
  }

  override render() {
    return html`
      <div
        part="base"
        class="item"
        role="radio"
        aria-checked=${this.checked ? 'true' : 'false'}
        aria-disabled=${this.disabled ? 'true' : 'false'}
        tabindex=${this.disabled ? '-1' : this.focusable ? '0' : '-1'}
        @click=${this.onClick}
      >
        <span part="control" class="control" aria-hidden="true">
          <span part="dot" class="dot"></span>
        </span>
        <span part="label"><slot></slot></span>
      </div>
    `;
  }
}

/** Form-associated radio group with roving tabindex and arrow-key navigation. */
export class DsRadioGroup extends DsFormControl {
  static override properties = {
    ...DsFormControl.properties,
    value: { type: String, reflect: true },
    defaultValue: { type: String, attribute: false },
    orientation: { type: String, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
      }

      .group-wrap {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }

      .label {
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
      }

      .items {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }

      :host([orientation='horizontal']) .items {
        flex-direction: row;
        flex-wrap: wrap;
        gap: var(--space-4);
      }
    `,
  ];

  declare value: string;
  declare defaultValue: string;
  declare orientation: 'vertical' | 'horizontal';

  private defaultCaptured = false;

  constructor() {
    super();
    this.value = '';
    this.defaultValue = '';
    this.orientation = 'vertical';
  }

  override connectedCallback(): void {
    if (!this.defaultCaptured) {
      this.defaultValue = this.getAttribute('value') ?? this.value;
      this.defaultCaptured = true;
    }
    super.connectedCallback();
  }

  private getItems(): DsRadio[] {
    return Array.from(this.querySelectorAll('ds-radio'));
  }

  private syncChildren(): void {
    const items = this.getItems();
    const enabled = items.filter((item) => !this.disabled && !item.disabled);
    const hasSelectedEnabled = enabled.some((item) => item.value === this.value);

    for (const item of items) {
      if (this.disabled) {
        item.disabled = true;
      }
      item.checked = Boolean(this.value) && item.value === this.value;
      if (hasSelectedEnabled) {
        item.focusable = item.value === this.value;
      } else {
        item.focusable = enabled[0] === item;
      }
    }
  }

  protected override getFormValue(): string | null {
    return this.value || null;
  }

  protected override syncValidity(): void {
    if (this.required && !this.value) {
      this.internals.setValidity({ valueMissing: true }, 'Please select an option.');
      return;
    }
    this.internals.setValidity({});
  }

  override formResetCallback(): void {
    this.value = this.defaultValue;
    this.syncChildren();
    this.syncFormState();
  }

  override updated(): void {
    this.syncChildren();
    this.syncFormState();
  }

  private onRadioPick(event: CustomEvent<{ value: string }>): void {
    event.stopPropagation();
    if (this.disabled) return;
    this.value = event.detail.value;
    this.syncChildren();
    this.syncFormState();
    this.emit('ds-change', { value: this.value });
  }

  private onKeyDown(event: KeyboardEvent): void {
    const enabled = this.getItems().filter((item) => !this.disabled && !item.disabled);
    if (!enabled.length) return;

    const currentIdx = enabled.findIndex((item) => item.value === this.value || item.focusable);
    const nextIdx = getNextIndex(currentIdx, enabled.length, event.key, 'both');
    if (nextIdx >= 0) {
      event.preventDefault();
      const nextItem = enabled[nextIdx];
      this.value = nextItem.value;
      this.syncChildren();
      this.syncFormState();
      nextItem.focus();
      this.emit('ds-change', { value: this.value });
    } else if (event.key === ' ' && currentIdx >= 0) {
      event.preventDefault();
      this.value = enabled[currentIdx].value;
      this.syncChildren();
      this.syncFormState();
      this.emit('ds-change', { value: this.value });
    }
  }

  override render() {
    return html`
      <div part="base" class="group-wrap">
        ${this.label ? html`<span class="label">${this.label}</span>` : null}
        <div
          part="group"
          class="items"
          role="radiogroup"
          aria-label=${this.label || 'Options'}
          @ds-radio-pick=${this.onRadioPick}
          @keydown=${this.onKeyDown}
        >
          <slot @slotchange=${() => this.syncChildren()}></slot>
        </div>
      </div>
    `;
  }
}

defineElement('ds-radio', DsRadio);
defineElement('ds-radio-group', DsRadioGroup);

declare global {
  interface HTMLElementTagNameMap {
    'ds-radio': DsRadio;
    'ds-radio-group': DsRadioGroup;
  }
}
