import { css, html } from 'lit';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

export type DsButtonVariant =
  | 'primary'
  | 'accent'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'danger-solid'
  | 'ultra';

/** Token-backed button element with native <form> submit/reset participation. */
export class DsButton extends DsElement {
  static formAssociated = true;

  static override properties = {
    variant: { type: String, reflect: true },
    size: { type: String, reflect: true },
    type: { type: String, reflect: true },
    pill: { type: Boolean, reflect: true },
    iconOnly: { type: Boolean, attribute: 'icon-only', reflect: true },
    block: { type: Boolean, reflect: true },
    loading: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-block;
      }

      :host([block]) {
        display: block;
        width: 100%;
      }

      ::slotted(svg) {
        flex-shrink: 0;
        display: block;
      }

      button {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-2);
        width: 100%;
        height: 32px;
        padding: 0 var(--space-3);
        border: 0;
        border-radius: var(--radius-lg);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-medium);
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
        user-select: none;
        background: var(--color-semantic-text-primary);
        color: var(--color-semantic-background-canvas);
        transition:
          background-color var(--motion-duration-basic) ease,
          color var(--motion-duration-basic) ease,
          transform var(--motion-duration-basic) var(--motion-easing-enter),
          box-shadow var(--motion-duration-basic) ease,
          opacity var(--motion-duration-basic) ease,
          filter var(--motion-duration-basic) ease;
      }

      button:focus-visible {
        outline: 2px solid var(--color-semantic-ring-focus);
        outline-offset: 2px;
      }

      button:active:not(:disabled) {
        transform: scale(0.98);
      }

      button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }

      :host([size='xs']) button {
        height: 24px;
        padding: 0 var(--space-2);
        border-radius: var(--radius-md);
        font-size: var(--font-size-xs);
        gap: var(--space-1);
      }

      :host([size='sm']) button {
        height: 28px;
        padding: 0 var(--space-2);
        border-radius: var(--radius-md);
        font-size: var(--font-size-xs);
      }

      :host([size='lg']) button {
        height: 36px;
        padding: 0 var(--space-4);
        font-size: var(--font-size-sm);
      }

      :host([pill]) button {
        border-radius: var(--radius-full);
      }

      :host([icon-only]) button {
        width: 32px;
        padding: 0;
        border-radius: var(--radius-full);
      }

      :host([icon-only][variant='danger-solid']) button {
        border-radius: var(--radius-lg);
      }

      :host([icon-only][size='xs']) button {
        width: 24px;
      }

      :host([icon-only][size='sm']) button {
        width: 28px;
      }

      :host([icon-only][size='lg']) button {
        width: 36px;
      }

      :host([variant='primary']) button:hover:not(:disabled) {
        background: var(--color-primitive-gray-800);
      }

      :host([variant='accent']) button {
        background: var(--color-semantic-button-ultra-background);
        color: var(--color-semantic-button-ultra-text);
      }
      :host([variant='accent']) button:hover:not(:disabled) {
        background: var(--color-semantic-button-ultra-background-hover);
      }

      :host([variant='secondary']) button {
        background: var(--color-semantic-button-secondary-background);
        color: var(--color-semantic-text-primary);
        font-weight: var(--font-weight-normal);
      }
      :host([variant='secondary']) button:hover:not(:disabled) {
        background: var(--color-semantic-button-secondary-background-hover);
      }

      :host([variant='outline']) button {
        background: transparent;
        color: var(--color-semantic-text-primary);
        box-shadow: 0 0 0 1px var(--color-semantic-border-default) inset;
      }
      :host([variant='outline']) button:hover:not(:disabled) {
        background: var(--color-semantic-background-surface-secondary);
        box-shadow: 0 0 0 1px var(--color-semantic-border-strong) inset;
      }

      :host([variant='ghost']) button {
        background: transparent;
        color: var(--color-semantic-text-secondary);
      }
      :host([variant='ghost']) button:hover:not(:disabled) {
        background: color-mix(in srgb, currentColor 10%, transparent);
        color: var(--color-semantic-text-primary);
      }

      :host([variant='danger']) button {
        background: transparent;
        color: var(--color-semantic-text-danger);
      }
      :host([variant='danger']) button:hover:not(:disabled) {
        background: var(--color-semantic-button-danger-soft-hover-background);
      }

      :host([variant='danger-solid']) button {
        background: var(--color-semantic-button-danger-solid-background);
        color: var(--color-semantic-button-danger-solid-text);
      }
      :host([variant='danger-solid']) button:hover:not(:disabled) {
        background: var(--color-semantic-button-danger-solid-background-hover);
      }

      :host([variant='ultra']) button {
        background: linear-gradient(
          135deg,
          var(--color-semantic-button-ultra-background) 0%,
          var(--color-semantic-button-ultra-background-hover) 100%
        );
        color: var(--color-semantic-button-ultra-text);
      }
      :host([variant='ultra']) button:hover:not(:disabled) {
        filter: brightness(0.85);
      }

      .spinner {
        width: 14px;
        height: 14px;
        border-radius: var(--radius-full);
        border: 1.5px solid color-mix(in srgb, currentColor 25%, transparent);
        border-top-color: currentColor;
        animation: ds-spin 0.7s linear infinite;
      }

      @keyframes ds-spin {
        to {
          transform: rotate(360deg);
        }
      }
    `,
  ];

  declare variant: DsButtonVariant;
  declare size: 'xs' | 'sm' | 'md' | 'lg';
  declare type: 'button' | 'submit' | 'reset';
  declare pill: boolean;
  declare iconOnly: boolean;
  declare block: boolean;
  declare loading: boolean;
  declare disabled: boolean;

  private readonly internals: ElementInternals;

  constructor() {
    super();
    this.variant = 'primary';
    this.size = 'md';
    this.type = 'button';
    this.pill = false;
    this.iconOnly = false;
    this.block = false;
    this.loading = false;
    this.disabled = false;
    this.internals = this.attachInternals();
  }

  override focus(options?: FocusOptions): void {
    this.shadowRoot?.querySelector('button')?.focus(options);
  }

  private onClick(event: MouseEvent): void {
    if (this.disabled || this.loading) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const formId = this.getAttribute('form');
    const targetForm =
      this.internals.form ??
      (formId ? (document.getElementById(formId) as HTMLFormElement | null) : null);
    if (this.type === 'submit') {
      targetForm?.requestSubmit();
    } else if (this.type === 'reset') {
      targetForm?.reset();
    }
  }

  override render() {
    const inactive = this.disabled || this.loading;
    return html`
      <button
        part="base"
        type="button"
        ?disabled=${inactive}
        aria-busy=${this.loading ? 'true' : 'false'}
        @click=${this.onClick}
      >
        ${this.loading ? html`<span part="spinner" class="spinner" aria-hidden="true"></span>` : null}
        <slot name="prefix"></slot>
        <slot></slot>
        <slot name="suffix"></slot>
      </button>
    `;
  }
}

defineElement('ds-button', DsButton);

declare global {
  interface HTMLElementTagNameMap {
    'ds-button': DsButton;
  }
}
