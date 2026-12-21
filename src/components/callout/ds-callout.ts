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
        --_bg: var(--color-semantic-background-surface-secondary);
        --_fg: var(--color-semantic-text-primary);
      }

      :host([tone='info']) {
        --_bg: var(--color-semantic-badge-info-background);
        --_fg: var(--color-semantic-badge-info-text);
      }

      :host([tone='success']) {
        --_bg: var(--color-semantic-badge-success-background);
        --_fg: var(--color-semantic-badge-success-text);
      }

      :host([tone='warning']) {
        --_bg: var(--color-semantic-badge-warning-background);
        --_fg: var(--color-semantic-badge-warning-text);
      }

      :host([tone='danger']) {
        --_bg: var(--color-semantic-badge-danger-background);
        --_fg: var(--color-semantic-badge-danger-text);
      }

      .callout {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        width: 100%;
        box-sizing: border-box;
        padding: var(--space-3) var(--space-4);
        border: 0;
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
        gap: var(--space-3);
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

      .callout.has-body ::slotted([slot='icon']) {
        margin-top: 2px;
      }

      .content {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        flex: 1 1 auto;
      }

      .body {
        font-weight: var(--font-weight-normal);
        color: color-mix(in srgb, var(--_fg) 86%, var(--color-semantic-text-primary));
      }

      .body[hidden] {
        display: none;
      }

      .title {
        font-weight: var(--font-weight-medium);
      }

      .aside {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        flex-shrink: 0;
      }

      .actions {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
        flex-shrink: 0;
      }

      .actions--stacked {
        margin-top: var(--space-3);
      }

      .actions[hidden] {
        display: none;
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
  private hasAction = false;
  private prevHasBody = false;

  constructor() {
    super();
    this.tone = 'neutral';
    this.title = '';
    this.dismissible = false;
  }

  private syncSlots(): void {
    const bodySlot = this.shadowRoot?.querySelector<HTMLSlotElement>('slot:not([name])');
    const actionSlot = this.shadowRoot?.querySelector<HTMLSlotElement>('slot[name="action"]');
    let changed = false;

    if (bodySlot) {
      const nextBody = bodySlot.assignedNodes({ flatten: true }).some(
        (n) => n.nodeType === Node.ELEMENT_NODE || (n.nodeType === Node.TEXT_NODE && Boolean(n.textContent?.trim())),
      );
      if (nextBody !== this.hasBody) {
        this.hasBody = nextBody;
        changed = true;
      }
    }

    if (actionSlot) {
      const nextAction = actionSlot.assignedNodes({ flatten: true }).some(
        (n) => n.nodeType === Node.ELEMENT_NODE || (n.nodeType === Node.TEXT_NODE && Boolean(n.textContent?.trim())),
      );
      if (nextAction !== this.hasAction) {
        this.hasAction = nextAction;
        changed = true;
      }
    }

    if (changed) this.requestUpdate();
  }

  private onSlotChange(): void {
    this.syncSlots();
  }

  override firstUpdated(): void {
    this.prevHasBody = this.hasBody;
    this.syncSlots();
  }

  override updated(): void {
    if (this.hasBody !== this.prevHasBody) {
      this.prevHasBody = this.hasBody;
      this.syncSlots();
    }
  }

  private onDismiss(): void {
    this.hidden = true;
    this.emit('ds-dismiss');
  }

  override render() {
    const closeBtn = this.dismissible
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
      : null;

    return html`
      <div part="base" class=${this.hasBody ? 'callout has-body' : 'callout'} role=${this.tone === 'danger' ? 'alert' : 'status'}>
        <div class="main">
          <slot name="icon"></slot>
          <div class="content">
            ${this.title ? html`<div part="title" class="title">${this.title}</div>` : null}
            <div part="body" class="body" ?hidden=${!this.hasBody}><slot @slotchange=${this.onSlotChange}></slot></div>
            ${this.hasBody
              ? html`<div class="actions actions--stacked" ?hidden=${!this.hasAction}><slot name="action" @slotchange=${this.onSlotChange}></slot></div>`
              : null}
          </div>
        </div>
        ${this.hasBody
          ? (closeBtn ? html`<div class="aside">${closeBtn}</div>` : null)
          : html`
              <div class="aside">
                <div class="actions" ?hidden=${!this.hasAction}><slot name="action" @slotchange=${this.onSlotChange}></slot></div>
                ${closeBtn}
              </div>
            `}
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
