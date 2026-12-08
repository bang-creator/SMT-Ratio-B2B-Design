import { css, html, type PropertyValues } from 'lit';
import { DsElement, defineElement, restoreFocus } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';

/**
 * Top-Layer dialog & drawer built on native <dialog>.showModal().
 * Provides browser-managed backdrop, Escape dismissal, background inerting,
 * and automatic focus restoration to the opener on close.
 */
export class DsDialog extends DsElement {
  static override properties = {
    open: { type: Boolean, reflect: true },
    variant: { type: String, reflect: true },
    size: { type: String, reflect: true },
    bare: { type: Boolean, reflect: true },
    label: { type: String },
    description: { type: String },
    closeOnBackdrop: { type: Boolean, attribute: 'close-on-backdrop' },
    hideClose: { type: Boolean, attribute: 'hide-close', reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      dialog {
        margin: auto;
        padding: 0;
        border: 1px solid var(--color-semantic-border-subtle);
        border-radius: var(--radius-xl);
        background: var(--color-semantic-background-surface-elevated);
        color: var(--color-semantic-text-primary);
        box-shadow: var(--shadow-lg);
        width: min(460px, calc(100vw - var(--space-6)));
        max-height: calc(100dvh - var(--space-8));
        overflow: hidden;
        opacity: 0;
        transform: scale(0.97) translateY(4px);
        transition:
          opacity var(--motion-duration-moderate) var(--motion-easing-enter),
          transform var(--motion-duration-moderate) var(--motion-easing-enter);
      }

      dialog:not([open]) {
        display: none;
      }

      dialog[open] {
        display: flex;
        flex-direction: column;
        opacity: 1;
        transform: scale(1) translateY(0);
      }

      dialog::backdrop {
        background: color-mix(in srgb, var(--color-semantic-background-canvas) 72%, transparent);
        backdrop-filter: blur(4px);
      }

      :host([size='sm']) dialog {
        width: min(380px, calc(100vw - var(--space-6)));
      }

      :host([size='lg']) dialog {
        width: min(680px, calc(100vw - var(--space-6)));
      }

      :host([size='xl']) dialog {
        width: min(920px, calc(100vw - var(--space-6)));
      }

      :host([bare]) .surface {
        padding: 0;
        gap: 0;
      }

      :host([variant='drawer']) dialog {
        margin: 0 0 0 auto;
        height: 100dvh;
        max-height: 100dvh;
        width: min(420px, 100vw);
        border-radius: 0;
        border-top: 0;
        border-right: 0;
        border-bottom: 0;
        transform: translateX(16px);
      }

      :host([variant='drawer']) dialog[open] {
        transform: translateX(0);
      }

      .surface {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        padding: var(--space-5);
        max-height: inherit;
        overflow-y: auto;
      }

      .header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--space-3);
      }

      .titles {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
        min-width: 0;
      }

      .title {
        margin: 0;
        font-size: var(--font-size-md);
        font-weight: var(--font-weight-semibold);
        line-height: var(--font-line-height-tight);
        color: var(--color-semantic-text-primary);
      }

      .description {
        margin: 0;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
      }

      .close-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        flex-shrink: 0;
        padding: 0;
        border: 0;
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        cursor: pointer;
        transition:
          background-color var(--motion-duration-basic) ease,
          color var(--motion-duration-basic) ease;
      }

      .close-btn:hover {
        background: var(--color-semantic-background-surface-secondary);
        color: var(--color-semantic-text-primary);
      }

      .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        font-size: var(--font-size-sm);
        line-height: var(--font-line-height-body);
      }

      .footer {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: var(--space-2);
      }
    `,
  ];

  declare open: boolean;
  declare variant: 'modal' | 'drawer';
  declare size: 'sm' | 'md' | 'lg' | 'xl';
  declare bare: boolean;
  declare label: string;
  declare description: string;
  declare closeOnBackdrop: boolean;
  declare hideClose: boolean;

  private opener: HTMLElement | null = null;

  constructor() {
    super();
    this.open = false;
    this.variant = 'modal';
    this.size = 'md';
    this.bare = false;
    this.label = '';
    this.description = '';
    this.closeOnBackdrop = true;
    this.hideClose = false;
  }

  private getNativeDialog(): HTMLDialogElement | null {
    return this.shadowRoot?.querySelector('dialog') ?? null;
  }

  showModal(): void {
    this.open = true;
  }

  close(): void {
    this.open = false;
  }

  override disconnectedCallback(): void {
    const dialog = this.getNativeDialog();
    if (dialog?.open) {
      dialog.close();
    }
    this.opener = null;
    super.disconnectedCallback();
  }

  override updated(changed: PropertyValues<this>): void {
    if (!changed.has('open')) return;
    const dialog = this.getNativeDialog();
    if (!dialog) return;

    if (this.open && !dialog.open) {
      this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      this.emit('ds-open');
    } else if (!this.open && dialog.open) {
      dialog.close();
    }
  }

  private onDialogClose(): void {
    const wasOpen = this.open;
    this.open = false;
    const prevOpener = this.opener;
    this.opener = null;
    if (prevOpener) {
      restoreFocus(prevOpener);
    }
    if (wasOpen) {
      this.emit('ds-close');
    }
  }

  private onDialogClick(event: MouseEvent): void {
    if (!this.closeOnBackdrop) return;
    const dialog = this.getNativeDialog();
    if (dialog && event.target === dialog) {
      this.close();
    }
  }

  override render() {
    return html`
      <dialog
        part="dialog"
        aria-labelledby=${!this.bare && this.label ? 'dialog-title' : ''}
        aria-label=${this.bare || !this.label ? this.label || 'Dialog' : ''}
        @close=${this.onDialogClose}
        @click=${this.onDialogClick}
      >
        <div class="surface">
          ${this.bare
            ? null
            : html`
                <div part="header" class="header">
                  <div class="titles">
                    <slot name="header">
                      ${this.label ? html`<h2 id="dialog-title" part="title" class="title">${this.label}</h2>` : null}
                      ${this.description ? html`<p class="description">${this.description}</p>` : null}
                    </slot>
                  </div>
                  ${!this.hideClose
                    ? html`<button part="close" type="button" class="close-btn" aria-label="Close dialog" @click=${() => this.close()}><ds-icon name="close" size="14"></ds-icon></button>`
                    : null}
                </div>
              `}
          <div part="body" class="body"><slot></slot></div>
          ${this.bare ? null : html`<div part="footer" class="footer"><slot name="footer"></slot></div>`}
        </div>
      </dialog>
    `;
  }
}

defineElement('ds-dialog', DsDialog);

declare global {
  interface HTMLElementTagNameMap {
    'ds-dialog': DsDialog;
  }
}
