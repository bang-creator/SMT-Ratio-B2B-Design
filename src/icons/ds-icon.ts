import { css, html, svg } from 'lit';
import { DsElement, defineElement } from '../core/index.js';
import { dsSharedStyles } from '../styles/shared.js';

export type DsIconName = 'chevron-down' | 'check' | 'minus' | 'close' | 'search';

const STROKE_PATHS: Record<DsIconName, string> = {
  'chevron-down': 'M4 6l4 4 4-4',
  check: 'M3 8.5l3.5 3.5L13 5',
  minus: 'M3.5 8h9',
  close: 'M4 4l8 8M12 4l-8 8',
  search: 'M7 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm4-1 3.2 3.2',
};

/** Compact tree-shakable vector icon wrapper using currentColor. */
export class DsIcon extends DsElement {
  static override properties = {
    name: { type: String, reflect: true },
    size: { type: Number, reflect: true },
    label: { type: String },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        line-height: 1;
        color: inherit;
      }

      svg {
        display: block;
        width: var(--ds-icon-size, 16px);
        height: var(--ds-icon-size, 16px);
      }

      :host([size='12']) svg {
        --ds-icon-size: 12px;
      }

      :host([size='14']) svg {
        --ds-icon-size: 14px;
      }

      :host([size='20']) svg {
        --ds-icon-size: 20px;
      }
    `,
  ];

  declare name: DsIconName | '';
  declare size: number;
  declare label: string;

  constructor() {
    super();
    this.name = '';
    this.size = 16;
    this.label = '';
  }

  override render() {
    const path = this.name ? STROKE_PATHS[this.name] : '';
    if (!path) {
      return html`<slot></slot>`;
    }
    return html`
      <svg
        part="svg"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden=${this.label ? 'false' : 'true'}
        aria-label=${this.label || ''}
      >
        ${svg`<path d=${path} />`}
      </svg>
    `;
  }
}

defineElement('ds-icon', DsIcon);

declare global {
  interface HTMLElementTagNameMap {
    'ds-icon': DsIcon;
  }
}
