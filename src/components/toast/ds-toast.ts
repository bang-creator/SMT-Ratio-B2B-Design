import { css, html } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { DsElement, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../icons/ds-icon.js';

export type DsToastTone = 'default' | 'info' | 'success' | 'warning' | 'danger';

export interface DsToastOptions {
  text?: string;
  html?: string;
  tone?: DsToastTone;
  duration?: number;
}

interface ActiveToast {
  id: number;
  text: string;
  html: string;
  tone: DsToastTone;
}

/**
 * Top-Layer toast notification host using popover="manual" so notifications
 * sit above native <dialog> and never get occluded by local stacking contexts.
 */
export class DsToastRegion extends DsElement {
  static override properties = {
    items: { state: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: contents;
      }

      .region {
        position: fixed;
        inset: auto var(--space-4) var(--space-4) auto;
        margin: 0;
        border: 0;
        padding: 0;
        background: transparent;
        color: inherit;
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        pointer-events: none;
        overflow: visible;
      }

      .toast {
        pointer-events: auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        max-width: 380px;
        padding: var(--space-3) var(--space-4);
        border: 1px solid var(--color-semantic-border-subtle);
        border-radius: var(--radius-xl);
        background: var(--color-semantic-background-surface-elevated);
        color: var(--color-semantic-text-primary);
        box-shadow: var(--shadow-lg);
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        line-height: var(--font-line-height-normal);
        animation: ds-toast-in var(--motion-duration-moderate) var(--motion-easing-enter);
      }

      .toast[data-tone='danger'] .dot {
        background: var(--color-semantic-text-danger);
      }
      .toast[data-tone='success'] .dot {
        background: var(--color-semantic-text-success);
      }
      .toast[data-tone='warning'] .dot {
        background: var(--color-semantic-text-warning);
      }
      .toast[data-tone='info'] .dot,
      .toast[data-tone='default'] .dot {
        background: var(--color-semantic-text-info);
      }

      .dot {
        width: 8px;
        height: 8px;
        border-radius: var(--radius-full);
        flex-shrink: 0;
      }

      .content {
        flex: 1 1 auto;
        min-width: 0;
      }

      .close-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        padding: 0;
        border: 0;
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--color-semantic-text-secondary);
        cursor: pointer;
        flex-shrink: 0;
      }

      .close-btn:hover {
        color: var(--color-semantic-text-primary);
        background: var(--color-semantic-background-surface-secondary);
      }

      @keyframes ds-toast-in {
        from {
          opacity: 0;
          transform: translateY(8px) scale(0.98);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }
    `,
  ];

  declare items: ActiveToast[];

  private nextId = 1;
  private readonly timers = new Map<number, number>();

  constructor() {
    super();
    this.items = [];
  }

  override disconnectedCallback(): void {
    this.clearTimers();
    super.disconnectedCallback();
  }

  private clearTimers(): void {
    for (const timerId of this.timers.values()) {
      window.clearTimeout(timerId);
    }
    this.timers.clear();
  }

  show(options: DsToastOptions): number {
    const id = this.nextId++;
    const item: ActiveToast = {
      id,
      text: options.text ?? '',
      html: options.html ?? '',
      tone: options.tone ?? 'default',
    };
    this.clearTimers();
    this.items = [item];

    const duration = options.duration ?? 4200;
    if (duration > 0) {
      const timerId = window.setTimeout(() => this.dismiss(id), duration);
      this.timers.set(id, timerId);
    }

    void this.updateComplete.then(() => {
      const region = this.shadowRoot?.querySelector<HTMLElement>('.region');
      if (region && typeof region.showPopover === 'function') {
        try {
          if (!region.matches(':popover-open')) region.showPopover();
        } catch {
          // Ignore if already open
        }
      }
    });

    return id;
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      this.timers.delete(id);
    }
    this.items = this.items.filter((item) => item.id !== id);
    if (this.items.length === 0) {
      this.hideLayer();
    }
  }

  clear(): void {
    this.clearTimers();
    this.items = [];
    this.hideLayer();
  }

  private hideLayer(): void {
    const region = this.shadowRoot?.querySelector<HTMLElement>('.region');
    if (region && typeof region.hidePopover === 'function') {
      try {
        if (region.matches(':popover-open')) region.hidePopover();
      } catch {
        // Ignore if already hidden
      }
    }
  }

  override render() {
    return html`
      <div part="region" class="region" popover="manual" aria-live="polite">
        ${this.items.map(
          (item) => html`
            <div part="toast" class="toast" data-tone=${item.tone} role="status">
              <span class="dot" aria-hidden="true"></span>
              <span part="content" class="content">
                ${item.html ? unsafeHTML(item.html) : item.text}
              </span>
              <button
                part="close"
                type="button"
                class="close-btn"
                aria-label="Dismiss notification"
                @click=${() => this.dismiss(item.id)}
              >
                <ds-icon name="close" size="14"></ds-icon>
              </button>
            </div>
          `,
        )}
      </div>
    `;
  }
}

defineElement('ds-toast-region', DsToastRegion);

declare global {
  interface HTMLElementTagNameMap {
    'ds-toast-region': DsToastRegion;
  }
}
