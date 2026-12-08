import { css, html } from 'lit';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

export type DsBadgeTone =
  | 'default'
  | 'green'
  | 'red'
  | 'blue'
  | 'purple'
  | 'yellow'
  | 'orange'
  | 'cyan'
  | 'success'
  | 'danger'
  | 'warning'
  | 'info';

/** Borderless token-backed semantic status badge. */
export class DsBadge extends DsElement {
  static override properties = {
    tone: { type: String, reflect: true },
    size: { type: String, reflect: true },
    pill: { type: Boolean, reflect: true },
    dot: { type: Boolean, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-flex;
        --_bg: var(--color-semantic-badge-default-background);
        --_fg: var(--color-semantic-badge-default-text);
        --_dot: var(--color-semantic-badge-default-dot);
      }

      :host([tone='green']) {
        --_bg: var(--color-semantic-badge-green-background);
        --_fg: var(--color-semantic-badge-green-text);
        --_dot: var(--color-semantic-badge-green-dot);
      }
      :host([tone='red']) {
        --_bg: var(--color-semantic-badge-red-background);
        --_fg: var(--color-semantic-badge-red-text);
        --_dot: var(--color-semantic-badge-red-dot);
      }
      :host([tone='blue']) {
        --_bg: var(--color-semantic-badge-blue-background);
        --_fg: var(--color-semantic-badge-blue-text);
        --_dot: var(--color-semantic-badge-blue-dot);
      }
      :host([tone='purple']) {
        --_bg: var(--color-semantic-badge-purple-background);
        --_fg: var(--color-semantic-badge-purple-text);
        --_dot: var(--color-semantic-badge-purple-dot);
      }
      :host([tone='yellow']) {
        --_bg: var(--color-semantic-badge-yellow-background);
        --_fg: var(--color-semantic-badge-yellow-text);
        --_dot: var(--color-semantic-badge-yellow-dot);
      }
      :host([tone='orange']) {
        --_bg: var(--color-semantic-badge-orange-background);
        --_fg: var(--color-semantic-badge-orange-text);
        --_dot: var(--color-semantic-badge-orange-dot);
      }
      :host([tone='cyan']) {
        --_bg: var(--color-semantic-badge-cyan-background);
        --_fg: var(--color-semantic-badge-cyan-text);
        --_dot: var(--color-semantic-badge-cyan-dot);
      }
      :host([tone='success']) {
        --_bg: var(--color-semantic-badge-success-background);
        --_fg: var(--color-semantic-badge-success-text);
        --_dot: var(--color-semantic-badge-success-dot);
      }
      :host([tone='danger']) {
        --_bg: var(--color-semantic-badge-danger-background);
        --_fg: var(--color-semantic-badge-danger-text);
        --_dot: var(--color-semantic-badge-danger-dot);
      }
      :host([tone='warning']) {
        --_bg: var(--color-semantic-badge-warning-background);
        --_fg: var(--color-semantic-badge-warning-text);
        --_dot: var(--color-semantic-badge-warning-dot);
      }
      :host([tone='info']) {
        --_bg: var(--color-semantic-badge-info-background);
        --_fg: var(--color-semantic-badge-info-text);
        --_dot: var(--color-semantic-badge-info-dot);
      }

      .badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 22px;
        padding: 0 var(--space-2);
        border: 0;
        border-radius: var(--radius-sm);
        background: var(--_bg);
        color: var(--_fg);
        font-family: inherit;
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        line-height: 1;
        white-space: nowrap;
      }

      :host([size='sm']) .badge {
        height: 18px;
        padding: 0 6px;
        border-radius: var(--radius-xs);
        font-size: var(--font-size-2xs);
      }

      :host([pill]) .badge {
        border-radius: var(--radius-full);
        padding: 0 10px;
      }

      :host([size='sm'][pill]) .badge {
        padding: 0 8px;
      }

      .dot {
        width: 6px;
        height: 6px;
        margin: 0 2px;
        border-radius: var(--radius-full);
        background: var(--_dot);
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--_dot) 22%, transparent);
        flex-shrink: 0;
      }
    `,
  ];

  declare tone: DsBadgeTone;
  declare size: 'md' | 'sm';
  declare pill: boolean;
  declare dot: boolean;

  constructor() {
    super();
    this.tone = 'default';
    this.size = 'md';
    this.pill = false;
    this.dot = false;
  }

  override render() {
    return html`
      <span part="base" class="badge">
        ${this.dot ? html`<span part="dot" class="dot" aria-hidden="true"></span>` : null}
        <slot></slot>
      </span>
    `;
  }
}

defineElement('ds-badge', DsBadge);

declare global {
  interface HTMLElementTagNameMap {
    'ds-badge': DsBadge;
  }
}
