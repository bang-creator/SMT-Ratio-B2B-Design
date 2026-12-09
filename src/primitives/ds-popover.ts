import { css, html, type PropertyValues } from 'lit';
import type { Placement } from '@floating-ui/dom';
import { DsElement, attachFloating, defineElement, restoreFocus } from '../core/index.js';
import { dsSharedStyles } from '../styles/shared.js';

/**
 * Top-Layer anchored overlay primitive using the Native Popover API + @floating-ui/dom.
 * Escapes any ancestor `overflow: hidden` without portal hacks or manual z-index wars.
 */
export class DsPopover extends DsElement {
  static override properties = {
    open: { type: Boolean, reflect: true },
    placement: { type: String, reflect: true },
    offset: { type: Number },
    matchWidth: { type: Boolean, attribute: 'match-width', reflect: true },
    manual: { type: Boolean, reflect: true },
    surface: { type: Boolean, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-block;
        position: relative;
      }

      .trigger-wrap {
        display: inline-flex;
        width: 100%;
      }

      .panel {
        position: fixed;
        inset: auto;
        left: 0;
        top: 0;
        margin: 0;
        border: 0;
        padding: 0;
        background: transparent;
        color: inherit;
        overflow: visible;
        transform: translate3d(var(--ds-x, 0px), var(--ds-y, 0px), 0);
        opacity: 0;
        transition: opacity var(--motion-duration-basic) var(--motion-easing-enter);
      }

      .panel:popover-open,
      .panel[data-fallback-open='true'] {
        opacity: 1;
      }

      .panel[data-match-width='true'] {
        width: var(--ds-trigger-width, auto);
        min-width: var(--ds-trigger-width, 160px);
      }

      :host([surface]) .panel {
        padding: var(--space-3);
        border-radius: var(--radius-xl);
        border: 1px solid var(--color-semantic-border-subtle);
        background: var(--color-semantic-background-menu);
        box-shadow: var(--shadow-menu);
      }
    `,
  ];

  declare open: boolean;
  declare placement: Placement;
  declare offset: number;
  declare matchWidth: boolean;
  declare manual: boolean;
  declare surface: boolean;

  private cleanupFloating: (() => void) | null = null;
  private restoreOnClose = false;

  constructor() {
    super();
    this.open = false;
    this.placement = 'bottom-start';
    this.offset = 6;
    this.matchWidth = false;
    this.manual = false;
    this.surface = false;
  }

  private getTriggerEl(): HTMLElement | null {
    const slot = this.shadowRoot?.querySelector('slot[name="trigger"]') as HTMLSlotElement | null;
    const assigned = slot?.assignedElements({ flatten: true }) ?? [];
    return (assigned[0] as HTMLElement | undefined) ?? this.shadowRoot?.querySelector<HTMLElement>('.trigger-wrap') ?? null;
  }

  private getPanelEl(): HTMLElement | null {
    return this.shadowRoot?.querySelector('.panel') ?? null;
  }

  show(): void {
    if (!this.open) {
      this.open = true;
    }
  }

  hide(restoreTriggerFocus = false): void {
    this.restoreOnClose = restoreTriggerFocus;
    if (this.open) {
      this.open = false;
    }
  }

  toggle(): void {
    this.open = !this.open;
  }

  override disconnectedCallback(): void {
    this.stopPositioning();
    super.disconnectedCallback();
  }

  override updated(changed: PropertyValues<this>): void {
    if (changed.has('open')) {
      if (this.open) {
        this.openTopLayer();
      } else {
        this.closeTopLayer();
      }
    } else if (this.open && (changed.has('placement') || changed.has('offset') || changed.has('matchWidth'))) {
      this.startPositioning();
    }
  }

  private startPositioning(): void {
    this.stopPositioning();
    const trigger = this.getTriggerEl();
    const panel = this.getPanelEl();
    if (!trigger || !panel) return;
    this.cleanupFloating = attachFloating(trigger, panel, {
      placement: this.placement,
      offsetPx: this.offset,
      matchWidth: this.matchWidth,
    });
  }

  private stopPositioning(): void {
    if (this.cleanupFloating) {
      this.cleanupFloating();
      this.cleanupFloating = null;
    }
  }

  private openTopLayer(): void {
    const panel = this.getPanelEl();
    if (!panel) return;
    if (typeof panel.showPopover === 'function') {
      try {
        if (!panel.matches(':popover-open')) {
          panel.showPopover();
        }
      } catch {
        panel.dataset.fallbackOpen = 'true';
      }
    } else {
      panel.dataset.fallbackOpen = 'true';
    }
    this.startPositioning();
    this.emit('ds-open');
  }

  private closeTopLayer(): void {
    const panel = this.getPanelEl();
    this.stopPositioning();
    if (panel) {
      delete panel.dataset.fallbackOpen;
      if (typeof panel.hidePopover === 'function') {
        try {
          if (panel.matches(':popover-open')) {
            panel.hidePopover();
          }
        } catch {
          // Ignore if already closed by Top Layer light dismiss
        }
      }
    }
    if (this.restoreOnClose) {
      this.restoreOnClose = false;
      restoreFocus(this.getTriggerEl());
    }
    this.emit('ds-close');
  }

  private onPanelToggle(event: ToggleEvent): void {
    const isNowOpen = event.newState === 'open';
    if (!isNowOpen && this.open) {
      this.open = false;
      this.stopPositioning();
      this.emit('ds-close');
    }
  }

  private onPanelKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.open) {
      event.stopPropagation();
      this.hide(true);
    }
  }

  override render() {
    return html`
      <div part="trigger" class="trigger-wrap">
        <slot name="trigger"></slot>
      </div>
      <div
        part="panel"
        class="panel"
        popover=${this.manual ? 'manual' : 'auto'}
        data-match-width=${this.matchWidth ? 'true' : 'false'}
        @toggle=${this.onPanelToggle}
        @keydown=${this.onPanelKeyDown}
      >
        <slot></slot>
      </div>
    `;
  }
}

defineElement('ds-popover', DsPopover);

declare global {
  interface HTMLElementTagNameMap {
    'ds-popover': DsPopover;
  }
}
