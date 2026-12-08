import { css, html } from 'lit';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

/** Individual row item inside <ds-list>. */
export class DsListItem extends DsElement {
  static override properties = {
    label: { type: String },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
      }

      .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        min-height: 40px;
        padding: var(--space-2) var(--space-3);
        border-bottom: 1px solid var(--color-semantic-border-subtle);
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
      }

      :host(:last-child) .row {
        border-bottom: 0;
      }

      .key {
        color: var(--color-semantic-text-secondary);
        flex-shrink: 0;
      }

      .val {
        color: var(--color-semantic-text-primary);
        min-width: 0;
        flex: 1 1 auto;
      }
    `,
  ];

  declare label: string;

  constructor() {
    super();
    this.label = '';
  }

  override render() {
    return html`
      <div part="row" class="row" role="listitem">
        ${this.label ? html`<span part="key" class="key">${this.label}</span>` : null}
        <span part="value" class="val"><slot></slot></span>
        <slot name="action"></slot>
      </div>
    `;
  }
}

/** Consolidated list component (Contained + Structured variants). */
export class DsList extends DsElement {
  static override properties = {
    variant: { type: String, reflect: true },
    title: { type: String },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
      }

      .card {
        border: 1px solid var(--color-semantic-border-subtle);
        border-radius: var(--radius-xl);
        background: var(--color-semantic-background-surface);
        overflow: hidden;
      }

      :host([variant='structured']) .card {
        border: 0;
        border-radius: 0;
        background: transparent;
      }

      .header {
        padding: var(--space-3);
        border-bottom: 1px solid var(--color-semantic-border-subtle);
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
      }
    `,
  ];

  declare variant: 'contained' | 'structured';
  declare title: string;

  constructor() {
    super();
    this.variant = 'contained';
    this.title = '';
  }

  override render() {
    return html`
      <div part="base" class="card">
        ${this.title ? html`<div part="header" class="header">${this.title}</div>` : null}
        <div role="list"><slot></slot></div>
      </div>
    `;
  }
}

defineElement('ds-list-item', DsListItem);
defineElement('ds-list', DsList);

declare global {
  interface HTMLElementTagNameMap {
    'ds-list-item': DsListItem;
    'ds-list': DsList;
  }
}
