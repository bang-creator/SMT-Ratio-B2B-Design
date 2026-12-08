import { css, html } from 'lit';
import type { Placement } from '@floating-ui/dom';
import { DsElement, defineElement, getNextIndex } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';
import '../../primitives/ds-popover.js';
import type { DsPopover } from '../../primitives/ds-popover.js';

/** Interactive menu item inside <ds-menu>. */
export class DsMenuItem extends DsElement {
  static override properties = {
    value: { type: String, reflect: true },
    disabled: { type: Boolean, reflect: true },
    danger: { type: Boolean, reflect: true },
    shortcut: { type: String },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
      }

      button {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        width: 100%;
        min-height: 32px;
        padding: 6px var(--space-2);
        border: 0;
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--color-semantic-text-primary);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        text-align: left;
        cursor: pointer;
        transition: background-color var(--motion-duration-basic) ease;
      }

      button:hover:not(:disabled),
      button:focus-visible:not(:disabled) {
        background: var(--color-semantic-background-menu-hover);
      }

      :host([danger]) button {
        color: var(--color-semantic-text-danger);
      }

      :host([danger]) button:hover:not(:disabled),
      :host([danger]) button:focus-visible:not(:disabled) {
        background: var(--color-semantic-background-menu-danger-hover);
      }

      button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }

      .left {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
      }

      .shortcut {
        font-family: var(--font-family-mono);
        font-size: var(--font-size-xs);
        color: var(--color-semantic-text-secondary);
      }
    `,
  ];

  declare value: string;
  declare disabled: boolean;
  declare danger: boolean;
  declare shortcut: string;

  constructor() {
    super();
    this.value = '';
    this.disabled = false;
    this.danger = false;
    this.shortcut = '';
  }

  override focus(options?: FocusOptions): void {
    this.shadowRoot?.querySelector('button')?.focus(options);
  }

  private onClick(): void {
    if (this.disabled) return;
    this.emit('ds-menu-pick', { value: this.value || this.textContent?.trim() || '' });
  }

  override render() {
    return html`
      <button
        part="item"
        type="button"
        role="menuitem"
        ?disabled=${this.disabled}
        @click=${this.onClick}
      >
        <span class="left">
          <slot name="icon"></slot>
          <slot></slot>
        </span>
        ${this.shortcut ? html`<span class="shortcut">${this.shortcut}</span>` : null}
      </button>
    `;
  }
}

/**
 * Top-Layer dropdown menu composing <ds-popover> with roving keyboard navigation.
 */
export class DsMenu extends DsElement {
  static override properties = {
    open: { type: Boolean, reflect: true },
    placement: { type: String, reflect: true },
    label: { type: String },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-block;
      }

      .menu-surface {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 200px;
        padding: 6px;
        border-radius: var(--radius-xl);
        border: 1px solid var(--color-semantic-border-subtle);
        background: var(--color-semantic-background-menu);
        box-shadow: var(--shadow-menu);
      }
    `,
  ];

  declare open: boolean;
  declare placement: Placement;
  declare label: string;

  constructor() {
    super();
    this.open = false;
    this.placement = 'bottom-start';
    this.label = 'Menu';
  }

  private getItems(): DsMenuItem[] {
    return Array.from(this.querySelectorAll('ds-menu-item')).filter((item) => !item.disabled);
  }

  private onTriggerClick(): void {
    this.open = !this.open;
    if (this.open) {
      void this.updateComplete.then(() => {
        this.getItems()[0]?.focus();
      });
    }
  }

  private onMenuKeyDown(event: KeyboardEvent): void {
    const items = this.getItems();
    if (!items.length) return;
    const activeEl = document.activeElement;
    const currentIdx = items.findIndex((item) => item === activeEl || item.contains(activeEl));
    const nextIdx = getNextIndex(currentIdx, items.length, event.key, 'vertical');
    if (nextIdx >= 0) {
      event.preventDefault();
      items[nextIdx].focus();
    }
  }

  private onMenuPick(event: CustomEvent<{ value: string }>): void {
    event.stopPropagation();
    this.shadowRoot?.querySelector<DsPopover>('ds-popover')?.hide(true);
    this.emit('ds-select', { value: event.detail.value });
  }

  override render() {
    return html`
      <ds-popover
        .open=${this.open}
        .placement=${this.placement}
        @ds-open=${() => { this.open = true; }}
        @ds-close=${() => { this.open = false; }}
      >
        <div
          slot="trigger"
          @click=${this.onTriggerClick}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!this.open) this.onTriggerClick();
            }
          }}
        >
          <slot name="trigger"></slot>
        </div>

        <div
          part="menu"
          class="menu-surface"
          role="menu"
          aria-label=${this.label}
          @keydown=${this.onMenuKeyDown}
          @ds-menu-pick=${this.onMenuPick}
        >
          <slot></slot>
        </div>
      </ds-popover>
    `;
  }
}

defineElement('ds-menu-item', DsMenuItem);
defineElement('ds-menu', DsMenu);

declare global {
  interface HTMLElementTagNameMap {
    'ds-menu-item': DsMenuItem;
    'ds-menu': DsMenu;
  }
}
