import { css, html } from 'lit';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';

export type DsCalloutTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

/** Consolidated inline notification banner (Alert + Callout + State Banner). */
export class DsCallout extends DsElement {
  static override properties = {
    tone: { type: String, reflect: true },
    title: { type: String },
    dismissible: { type: Boolean, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
        --_bg: var(--color-semantic-background-surface-secondary);
        --_fg: var(--color-semantic-text-primary);
      }

      :host([tone='info']) {
        --_bg: var(--color-semantic-badge-info-background);
        --_fg: var(--color-semantic-text-info);
      }

      :host([tone='success']) {
        --_bg: var(--color-semantic-badge-success-background);
        --_fg: var(--color-semantic-text-success);
      }

      :host([tone='warning']) {
        --_bg: var(--color-semantic-badge-warning-background);
        --_fg: var(--color-semantic-text-warning);
      }

      :host([tone='danger']) {
        --_bg: var(--color-semantic-badge-danger-background);
        --_fg: var(--color-semantic-text-danger);
      }

      .callout {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--space-3);
        padding: var(--space-3) var(--space-4);
        border-radius: var(--radius-lg);
        background: var(--_bg);
        color: var(--_fg);
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        line-height: var(--font-line-height-normal);
      }

      .main {
        display: flex;
        align-items: flex-start;
        gap: var(--space-2);
        min-width: 0;
        flex: 1 1 auto;
      }

      .content {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }

      .title {
        font-weight: var(--font-weight-medium);
      }

      .actions {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        flex-shrink: 0;
      }

      .close-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        padding: 0;
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: inherit;
        cursor: pointer;
        opacity: 0.75;
      }

      .close-btn:hover {
        opacity: 1;
        background: color-mix(in srgb, currentColor 10%, transparent);
      }
    `,
  ];

  declare tone: DsCalloutTone;
  declare title: string;
  declare dismissible: boolean;

  constructor() {
    super();
    this.tone = 'neutral';
    this.title = '';
    this.dismissible = false;
  }

  private onDismiss(): void {
    this.hidden = true;
    this.emit('ds-dismiss');
  }

  override render() {
    return html`
      <div part="base" class="callout" role=${this.tone === 'danger' ? 'alert' : 'status'}>
        <div class="main">
          <slot name="icon"></slot>
          <div class="content">
            ${this.title ? html`<div part="title" class="title">${this.title}</div>` : null}
            <div part="body"><slot></slot></div>
          </div>
        </div>
        <div class="actions">
          <slot name="action"></slot>
          ${this.dismissible
            ? html`
                <button
                  part="close"
                  type="button"
                  class="close-btn"
                  aria-label="Dismiss"
                  @click=${this.onDismiss}
                >
                  <ds-icon name="close" size="14"></ds-icon>
                </button>
              `
            : null}
        </div>
      </div>
    `;
  }
}

defineElement('ds-callout', DsCallout);

declare global {
  interface HTMLElementTagNameMap {
    'ds-callout': DsCallout;
  }
}
