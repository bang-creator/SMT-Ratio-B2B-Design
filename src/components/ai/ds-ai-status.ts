import { css, html, type PropertyValues } from 'lit';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

export type DsAiStatusVariant = 'thinking' | 'typing' | 'generating';

/**
 * Consolidated AI activity status indicator (Thinking / Typing / Generating)
 * with strictly managed interval cleanup on unmount.
 */
export class DsAiStatus extends DsElement {
  static override properties = {
    variant: { type: String, reflect: true },
    label: { type: String },
    showElapsed: { type: Boolean, attribute: 'show-elapsed', reflect: true },
    elapsed: { state: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-flex;
      }

      .status {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        color: var(--color-semantic-text-secondary);
      }

      .dot {
        width: 8px;
        height: 8px;
        border-radius: var(--radius-full);
        background: var(--color-semantic-text-primary);
        animation: ds-ai-pulse 1.4s ease-in-out infinite;
      }

      .dots {
        display: inline-flex;
        align-items: center;
        gap: 3px;
      }

      .dots span {
        width: 5px;
        height: 5px;
        border-radius: var(--radius-full);
        background: var(--color-semantic-text-secondary);
        animation: ds-ai-bounce 1.2s ease-in-out infinite;
      }

      .dots span:nth-child(2) {
        animation-delay: 0.15s;
      }

      .dots span:nth-child(3) {
        animation-delay: 0.3s;
      }

      .elapsed {
        font-family: var(--font-family-mono);
        font-size: var(--font-size-xs);
        color: var(--color-semantic-text-tertiary);
      }

      @keyframes ds-ai-pulse {
        0%, 100% {
          opacity: 1;
          transform: scale(1);
        }
        50% {
          opacity: 0.4;
          transform: scale(0.85);
        }
      }

      @keyframes ds-ai-bounce {
        0%, 80%, 100% {
          transform: translateY(0);
        }
        40% {
          transform: translateY(-3px);
        }
      }
    `,
  ];

  declare variant: DsAiStatusVariant;
  declare label: string;
  declare showElapsed: boolean;
  declare elapsed: number;

  private timerId: number | null = null;

  constructor() {
    super();
    this.variant = 'thinking';
    this.label = 'Thinking';
    this.showElapsed = false;
    this.elapsed = 0;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.syncTimer();
  }

  override disconnectedCallback(): void {
    this.stopTimer();
    super.disconnectedCallback();
  }

  override updated(changed: PropertyValues<this>): void {
    if (changed.has('showElapsed')) {
      this.syncTimer();
    }
  }

  private syncTimer(): void {
    this.stopTimer();
    if (this.showElapsed) {
      this.elapsed = 0;
      this.timerId = window.setInterval(() => {
        this.elapsed += 1;
      }, 1000);
    }
  }

  private stopTimer(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  override render() {
    return html`
      <div part="base" class="status" role="status" aria-live="polite">
        ${this.variant === 'typing'
          ? html`<span class="dots" aria-hidden="true"><span></span><span></span><span></span></span>`
          : html`<span class="dot" aria-hidden="true"></span>`}
        <span><slot>${this.label}</slot></span>
        ${this.showElapsed ? html`<span class="elapsed">${this.elapsed}s</span>` : null}
      </div>
    `;
  }
}

defineElement('ds-ai-status', DsAiStatus);

declare global {
  interface HTMLElementTagNameMap {
    'ds-ai-status': DsAiStatus;
  }
}
