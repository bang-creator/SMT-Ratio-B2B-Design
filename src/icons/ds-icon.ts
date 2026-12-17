import { css, html, svg } from 'lit';
import { DsElement, defineElement } from '../core/index.js';
import { dsSharedStyles } from '../styles/shared.js';

export type DsIconName =
  | 'chevron-up'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevrons-left'
  | 'chevrons-right'
  | 'check'
  | 'minus'
  | 'close'
  | 'search'
  | 'eye'
  | 'eye-off'
  | 'calendar'
  | 'list-view'
  | 'grid-view'
  | 'cube'
  | 'image'
  | 'play-square'
  | 'lock';

const STROKE_PATHS: Record<DsIconName, string> = {
  'chevron-up': 'M4 10l4-4 4 4',
  'chevron-down': 'M4 6l4 4 4-4',
  'chevron-left': 'M10 4L6 8l4 4',
  'chevron-right': 'M6 4l4 4-4 4',
  'chevrons-left': 'M8 4l-4 4 4 4M12.5 4l-4 4 4 4',
  'chevrons-right': 'M3.5 4l4 4-4 4M8 4l4 4-4 4',
  check: 'M3 8.5l3.5 3.5L13 5',
  minus: 'M3.5 8h9',
  close: 'M4 4l8 8M12 4l-8 8',
  search: 'M7 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm4-1 3.2 3.2',
  eye: 'M1.5 8c1.5-3 3.7-4.5 6.5-4.5s5 1.5 6.5 4.5c-1.5 3-3.7 4.5-6.5 4.5S3 11 1.5 8Zm6.5 2a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  'eye-off': 'M2 2l12 12M6.7 4A6.7 6.7 0 0 1 14.5 8a9.5 9.5 0 0 1-2.2 2.7M9.6 12A6.6 6.6 0 0 1 1.5 8a9.5 9.5 0 0 1 2.7-3',
  calendar: 'M2.5 4.5h11a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1Zm0 3h12M5.5 2v2.5M10.5 2v2.5',
  'list-view': 'M2.5 4h11M2.5 8h11M2.5 12h11',
  'grid-view': 'M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z',
  cube: 'M8 2L13.5 5v6L8 14l-5.5-3V5L8 2ZM8 8l5.5-3M8 8v6M8 8L2.5 5',
  image: 'M2.5 3h11v10h-11zM5.8 6.8a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM3 12l3.8-3.8 2.4 2.2 1.6-1.4L13 11',
  'play-square': 'M2.5 2.5h11v11h-11zM6.5 5.5l4 2.5-4 2.5z',
  lock: 'M4.5 7.5V5.5a3.5 3.5 0 0 1 7 0v2M3.5 7.5h9a1 1 0 0 1 1 1v4.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1Z',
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
