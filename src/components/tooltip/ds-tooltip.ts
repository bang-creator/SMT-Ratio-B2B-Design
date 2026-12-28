import { css, html, type PropertyValues } from 'lit';
import type { Placement } from '@floating-ui/dom';
import { DsElement, attachFloating, defineElement } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

/**
 * Top-Layer tooltip using Native Popover API (popover="manual") + @floating-ui/dom.
 * Never clipped by overflow:hidden ancestors.
 */
export class DsTooltip extends DsElement {
  static override properties = {
    text: { type: String },
    placement: { type: String, reflect: true },
    disabled: { type: Boolean, reflect: true },
    open: { type: Boolean, reflect: true },
    whenTruncated: { type: Boolean, attribute: 'when-truncated' },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-block;
      }

      .trigger {
        display: inline-flex;
      }

      .bubble {
        position: fixed;
        inset: auto;
        left: 0;
        top: 0;
        margin: 0;
        padding: var(--space-1) var(--space-2);
        border: 1px solid var(--color-semantic-border-subtle);
        border-radius: var(--radius-sm);
        background: var(--color-semantic-background-surface-elevated);
        color: var(--color-semantic-text-primary);
        box-shadow: var(--shadow-md);
        font-family: inherit;
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-normal);
        line-height: var(--font-line-height-tight);
        max-width: 240px;
        overflow-wrap: anywhere;
        pointer-events: none;
        transform: translate3d(var(--ds-x, 0px), var(--ds-y, 0px), 0);
        opacity: 0;
        transition: opacity var(--motion-duration-basic) ease;
      }

      .bubble:popover-open,
      .bubble[data-fallback-open='true'] {
        opacity: 1;
      }
    `,
  ];

  declare text: string;
  declare placement: Placement;
  declare disabled: boolean;
  declare open: boolean;
  declare whenTruncated: boolean;

  private cleanupFloating: (() => void) | null = null;

  constructor() {
    super();
    this.text = '';
    this.placement = 'top';
    this.disabled = false;
    this.open = false;
    this.whenTruncated = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.listen(document, 'keydown', (event: KeyboardEvent) => {
      if (event.key === 'Escape' && this.open) {
        this.open = false;
      }
    });
  }

  override disconnectedCallback(): void {
    this.stopPositioning();
    super.disconnectedCallback();
  }

  private stopPositioning(): void {
    if (this.cleanupFloating) {
      this.cleanupFloating();
      this.cleanupFloating = null;
    }
  }

  override updated(changed: PropertyValues<this>): void {
    if (!changed.has('open')) return;
    const trigger = this.shadowRoot?.querySelector<HTMLElement>('.trigger');
    const bubble = this.shadowRoot?.querySelector<HTMLElement>('.bubble');
    if (!trigger || !bubble) return;

    if (this.open && !this.disabled && this.text) {
      if (typeof bubble.showPopover === 'function') {
        try {
          if (!bubble.matches(':popover-open')) bubble.showPopover();
        } catch {
          bubble.dataset.fallbackOpen = 'true';
        }
      } else {
        bubble.dataset.fallbackOpen = 'true';
      }
      this.stopPositioning();
      this.cleanupFloating = attachFloating(trigger, bubble, {
        placement: this.placement,
        offsetPx: 8,
      });
    } else {
      this.stopPositioning();
      delete bubble.dataset.fallbackOpen;
      if (typeof bubble.hidePopover === 'function') {
        try {
          if (bubble.matches(':popover-open')) bubble.hidePopover();
        } catch {
          // Ignore if already hidden
        }
      }
    }
  }

  private show(): void {
    if (!this.disabled && this.text && (!this.whenTruncated || this.isTriggerTruncated())) {
      this.open = true;
    }
  }

  private isTriggerTruncated(): boolean {
    const trigger = this.shadowRoot?.querySelector<HTMLElement>('.trigger');
    const slot = trigger?.querySelector<HTMLSlotElement>('slot');
    const content = slot?.assignedElements({ flatten: true })[0];
    if (!(content instanceof HTMLElement)) return false;
    return content.scrollWidth > content.clientWidth;
  }

  private hide(): void {
    this.open = false;
  }

  override render() {
    return html`
      <div
        part="trigger"
        class="trigger"
        @pointerenter=${this.show}
        @pointerleave=${this.hide}
        @focusin=${this.show}
        @focusout=${this.hide}
      >
        <slot></slot>
      </div>
      <div part="content" class="bubble" role="tooltip" popover="manual">
        <slot name="content">${this.text}</slot>
      </div>
    `;
  }
}

defineElement('ds-tooltip', DsTooltip);

declare global {
  interface HTMLElementTagNameMap {
    'ds-tooltip': DsTooltip;
  }
}
