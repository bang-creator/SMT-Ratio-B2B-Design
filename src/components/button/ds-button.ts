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
  | 'ultra'
  | 'ai';

if (typeof CSS !== 'undefined' && typeof CSS.registerProperty === 'function') {
  try {
    CSS.registerProperty({
      name: '--ds-ai-angle',
      syntax: '<angle>',
      inherits: false,
      initialValue: '0deg',
    });
  } catch {
    // Already registered
  }
}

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

      .ai-halo {
        display: contents;
      }

      :host([variant='ai']) .ai-halo {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        box-sizing: border-box;
        padding: 4px;
        border-radius: var(--radius-full);
        background: linear-gradient(
          90deg,
          var(--color-semantic-button-ai-halo-start) 0%,
          var(--color-semantic-button-ai-halo-end) 100%
        );
      }

      :host([variant='ai'][size='sm']) .ai-halo {
        padding: 3px;
      }

      :host([variant='ai'][size='xs']) .ai-halo {
        padding: 2px;
      }

      :host([variant='ai']) button {
        position: relative;
        isolation: isolate;
        overflow: hidden;
        border-radius: var(--radius-full);
        background: transparent;
        color: var(--color-semantic-button-ai-text);
        font-weight: var(--font-weight-medium);
        gap: 6px;
        padding: 0 14px 0 12px;
      }

      :host([variant='ai']) button::before {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
        z-index: -2;
        pointer-events: none;
        background: conic-gradient(
          from var(--ds-ai-angle),
          transparent 25%,
          var(--color-semantic-button-ai-ring-teal),
          var(--color-semantic-button-ai-ring-primary),
          var(--color-semantic-button-ai-ring-primary),
          var(--color-semantic-button-ai-ring-teal),
          transparent
        );
        animation: ds-ai-spin 3s linear infinite;
        animation-play-state: var(--ds-ai-animation-play-state, running);
      }

      :host([variant='ai']) button::after {
        content: '';
        position: absolute;
        inset: 2px;
        border-radius: inherit;
        z-index: -1;
        pointer-events: none;
        background: var(--color-semantic-button-ai-background);
        transition: background-color var(--motion-duration-basic) ease;
      }

      :host([variant='ai']) button:hover:not(:disabled) {
        color: var(--color-semantic-button-ai-text-hover);
      }

      :host([variant='ai']) button:hover:not(:disabled)::after {
        background: var(--color-semantic-button-ai-background-hover);
      }

      :host([variant='ai']) button:active:not(:disabled)::before,
      :host([variant='ai'][data-active='true']) button::before {
        background:
          radial-gradient(
            436.45% 146.99% at 19.79% -48.61%,
            var(--color-semantic-button-ai-mint) 0%,
            transparent 65.49%
          ),
          linear-gradient(
            275deg,
            var(--color-semantic-button-ai-ring-teal) -26.6%,
            var(--color-semantic-button-ai-grad-mid) 31.52%,
            var(--color-semantic-button-ai-grad-end) 110.8%
          );
        animation: none;
      }

      :host([variant='ai'][data-active='true']) button::after {
        background: var(--color-semantic-button-ai-background-hover);
      }

      :host([variant='ai']) button:focus-visible {
        outline: 2px solid var(--color-semantic-ring-focus);
        outline-offset: 4px;
      }

      :host([variant='ai']) button:disabled::before {
        background: var(--color-semantic-border-default);
        animation: none;
      }

      .ai-sparkle {
        flex-shrink: 0;
        display: block;
        width: 16px;
        height: 16px;
      }

      @keyframes ds-ai-spin {
        from {
          --ds-ai-angle: 0deg;
        }
        to {
          --ds-ai-angle: 360deg;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        :host([variant='ai']) button::before {
          animation: none;
        }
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
      (formId ? (document.getElementById(formId) as HTMLFormElement | null) : null) ??
      this.closest('form');
    if (this.type === 'submit') {
      targetForm?.requestSubmit();
    } else if (this.type === 'reset') {
      targetForm?.reset();
    }
  }

  override render() {
    const inactive = this.disabled || this.loading;
    const showAiSparkle = this.variant === 'ai' && !this.loading && !this.iconOnly;
    return html`
      <span class="ai-halo" part="halo">
        <button
          part="base"
          type="button"
          ?disabled=${inactive}
          aria-busy=${this.loading ? 'true' : 'false'}
          @click=${this.onClick}
        >
          ${this.loading ? html`<span part="spinner" class="spinner" aria-hidden="true"></span>` : null}
          ${showAiSparkle
            ? html`<svg class="ai-sparkle" part="sparkle" width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M8.766 4.552C8.932 4.146 9.506 4.146 9.672 4.552L10.568 6.751C11.065 7.968 12.032 8.935 13.250 9.430L15.448 10.328C15.853 10.494 15.853 11.069 15.448 11.236L13.250 12.131C12.032 12.628 11.065 13.595 10.568 14.813L9.672 17.011C9.506 17.417 8.932 17.417 8.766 17.011L7.875 14.813C7.377 13.595 6.403 12.628 5.190 12.131L2.990 11.236C2.583 11.069 2.583 10.494 2.990 10.328L5.190 9.430C6.403 8.935 7.377 7.968 7.875 6.751L8.766 4.552Z" fill="currentColor" />
                <path d="M14.414 3.226C14.506 3.000 14.826 3.000 14.918 3.226L15.312 4.189C15.404 4.416 15.583 4.596 15.809 4.688L16.773 5.081C16.999 5.173 16.999 5.493 16.773 5.585L15.809 5.979C15.583 6.072 15.404 6.250 15.312 6.478L14.918 7.440C14.826 7.666 14.506 7.666 14.414 7.440L14.020 6.478C13.928 6.250 13.749 6.072 13.523 5.979L12.559 5.585C12.333 5.493 12.333 5.173 12.559 5.081L13.523 4.688C13.749 4.596 13.928 4.416 14.020 4.189L14.414 3.226Z" fill="currentColor" />
              </svg>`
            : null}
          <slot name="prefix"></slot>
          <slot></slot>
          <slot name="suffix"></slot>
        </button>
      </span>
    `;
  }
}

defineElement('ds-button', DsButton);

declare global {
  interface HTMLElementTagNameMap {
    'ds-button': DsButton;
  }
}
