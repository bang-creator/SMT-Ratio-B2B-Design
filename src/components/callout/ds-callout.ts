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
        width: 100%;
        box-sizing: border-box;
        --_bg: var(--color-semantic-background-surface);
        --_border: var(--color-semantic-border-subtle);
        --_fg: var(--color-semantic-text-primary);
      }

      :host([tone='warning']) {
        --_bg: var(--color-semantic-badge-warning-background);
        --_border: color-mix(in srgb, var(--color-semantic-text-warning) 28%, transparent);
        --_fg: var(--color-semantic-badge-warning-text);
      }

      :host([tone='success']) {
        --_border: var(--color-semantic-border-subtle);
      }

      :host([tone='danger']) {
        --_border: color-mix(in srgb, var(--color-semantic-text-danger) 28%, transparent);
        --_fg: var(--color-semantic-text-danger);
      }

      .callout {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        width: 100%;
        box-sizing: border-box;
        padding: var(--space-3) var(--space-4);
        border: 1px solid var(--_border);
        border-radius: var(--radius-xl);
        background: var(--_bg);
        color: var(--_fg);
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        line-height: var(--font-line-height-normal);
      }

      .callout.has-body {
        align-items: flex-start;
      }

      .main {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        min-width: 0;
        flex: 1 1 auto;
      }

      .callout.has-body .main {
        align-items: flex-start;
      }

      ::slotted([slot='icon']) {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        line-height: 1;
      }

      .content {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }

      .body[hidden] {
        display: none;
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
  private hasBody = false;

  constructor() {
    super();
    this.tone = 'neutral';
    this.title = '';
    this.dismissible = false;
  }

  private syncHasBody(): void {
    const slot = this.shadowRoot?.querySelector<HTMLSlotElement>('slot:not([name])');
    if (!slot) return;
    const next = slot.assignedNodes({ flatten: true }).some(
      (n) => n.nodeType === Node.ELEMENT_NODE || (n.nodeType === Node.TEXT_NODE && Boolean(n.textContent?.trim())),
    );
    if (next !== this.hasBody) {
      this.hasBody = next;
      this.requestUpdate();
    }
  }

  private onBodySlotChange(): void {
    this.syncHasBody();
  }

  override firstUpdated(): void {
    this.syncHasBody();
  }

  private onDismiss(): void {
    this.hidden = true;
    this.emit('ds-dismiss');
  }

  override render() {
    return html`
      <div part="base" class=${this.hasBody ? 'callout has-body' : 'callout'} role=${this.tone === 'danger' ? 'alert' : 'status'}>
        <div class="main">
          <slot name="icon"></slot>
          <div class="content">
            ${this.title ? html`<div part="title" class="title">${this.title}</div>` : null}
            <div part="body" class="body" ?hidden=${!this.hasBody}><slot @slotchange=${this.onBodySlotChange}></slot></div>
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
