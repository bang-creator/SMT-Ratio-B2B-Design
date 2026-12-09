import { css, html } from 'lit';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

export type DsProgressTone = 'default' | 'success' | 'warning' | 'danger';

/** Consolidated GPU-composited progress indicator (bar + spinner). */
export class DsProgress extends DsElement {
  static override properties = {
    variant: { type: String, reflect: true },
    value: { type: Number },
    max: { type: Number },
    indeterminate: { type: Boolean, reflect: true },
    tone: { type: String, reflect: true },
    label: { type: String },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
        width: 100%;
        --_fill: var(--color-semantic-text-primary);
      }

      :host([variant='spinner']) {
        display: inline-flex;
        width: auto;
      }

      :host([tone='success']) {
        --_fill: var(--color-semantic-text-success);
      }
      :host([tone='warning']) {
        --_fill: var(--color-semantic-text-warning);
      }
      :host([tone='danger']) {
        --_fill: var(--color-semantic-text-danger);
      }

      .track {
        position: relative;
        width: 100%;
        height: 4px;
        border-radius: var(--radius-full);
        background: var(--color-semantic-background-surface-secondary);
        overflow: hidden;
      }

      .fill {
        width: 100%;
        height: 100%;
        border-radius: inherit;
        background: var(--_fill);
        transform-origin: left center;
        transform: scaleX(var(--ds-progress-scale, 0));
        transition: transform var(--motion-duration-moderate) var(--motion-easing-move);
      }

      :host([indeterminate]) .fill {
        width: 40%;
        animation: ds-bar-indeterminate 1.2s ease-in-out infinite;
      }

      .spinner {
        width: 16px;
        height: 16px;
        border-radius: var(--radius-full);
        border: 2px solid color-mix(in srgb, var(--_fill) 22%, transparent);
        border-top-color: var(--_fill);
        animation: ds-spinner-rot 0.7s linear infinite;
      }

      @keyframes ds-spinner-rot {
        to {
          transform: rotate(360deg);
        }
      }

      @keyframes ds-bar-indeterminate {
        0% {
          transform: translateX(-100%);
        }
        100% {
          transform: translateX(250%);
        }
      }
    `,
  ];

  declare variant: 'bar' | 'spinner';
  declare value: number;
  declare max: number;
  declare indeterminate: boolean;
  declare tone: DsProgressTone;
  declare label: string;

  constructor() {
    super();
    this.variant = 'bar';
    this.value = 0;
    this.max = 100;
    this.indeterminate = false;
    this.tone = 'default';
    this.label = 'Progress';
  }

  override updated(): void {
    const ratio = this.max > 0 ? Math.min(1, Math.max(0, this.value / this.max)) : 0;
    const fill = this.shadowRoot?.querySelector<HTMLElement>('.fill');
    fill?.style.setProperty('--ds-progress-scale', String(ratio));
  }

  override render() {
    if (this.variant === 'spinner') {
      return html`
        <span
          part="spinner"
          class="spinner"
          role="progressbar"
          aria-label=${this.label}
        ></span>
      `;
    }
    return html`
      <div
        part="track"
        class="track"
        role="progressbar"
        aria-label=${this.label}
        aria-valuemin="0"
        aria-valuemax=${this.max}
        aria-valuenow=${this.indeterminate ? '' : this.value}
      >
        <div part="fill" class="fill"></div>
      </div>
    `;
  }
}

defineElement('ds-progress', DsProgress);

declare global {
  interface HTMLElementTagNameMap {
    'ds-progress': DsProgress;
  }
}
