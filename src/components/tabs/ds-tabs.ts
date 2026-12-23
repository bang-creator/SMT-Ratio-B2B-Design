import { css, html } from 'lit';
import { DsElement, defineElement, getNextIndex } from '../../core/index.js';
import { dsSharedStyles } from '../../styles/shared.js';

/** Individual tab button inside <ds-tabs>. */
export class DsTab extends DsElement {
  static override properties = {
    value: { type: String, reflect: true },
    active: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: inline-flex;
      }

      button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-2);
        height: 34px;
        min-height: 34px;
        padding: 0 0 var(--space-2);
        border: 0;
        background: transparent;
        color: var(--color-semantic-text-secondary);
        font-family: inherit;
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-normal);
        white-space: nowrap;
        cursor: pointer;
        transition: color var(--motion-duration-basic) ease;
      }

      button:hover:not(:disabled) {
        color: var(--color-semantic-text-primary);
      }

      :host([active]) button {
        color: var(--color-semantic-text-primary);
      }

      button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
    `,
  ];

  declare value: string;
  declare active: boolean;
  declare disabled: boolean;

  constructor() {
    super();
    this.value = '';
    this.active = false;
    this.disabled = false;
  }

  override focus(options?: FocusOptions): void {
    this.shadowRoot?.querySelector('button')?.focus(options);
  }

  private onClick(): void {
    if (this.disabled) return;
    this.emit('ds-tab-pick', { value: this.value });
  }

  override render() {
    return html`
      <button
        part="button"
        type="button"
        role="tab"
        aria-selected=${this.active ? 'true' : 'false'}
        ?disabled=${this.disabled}
        tabindex=${this.active ? '0' : '-1'}
        @click=${this.onClick}
      >
        <slot></slot>
      </button>
    `;
  }
}

/** Tab content panel linked by `value` inside <ds-tabs>. */
export class DsTabPanel extends DsElement {
  static override properties = {
    value: { type: String, reflect: true },
    active: { type: Boolean, reflect: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
      }

      :host(:not([active])) {
        display: none;
      }
    `,
  ];

  declare value: string;
  declare active: boolean;

  constructor() {
    super();
    this.value = '';
    this.active = false;
  }

  override render() {
    return html`<div role="tabpanel"><slot></slot></div>`;
  }
}

/**
 * Tab group with roving keyboard navigation and ResizeObserver-backed active indicator.
 * Automatically disconnects ResizeObserver on unmount.
 */
export class DsTabs extends DsElement {
  static override properties = {
    value: { type: String, reflect: true },
    label: { type: String },
    hasPanels: { state: true },
  };

  static override styles = [
    dsSharedStyles,
    css`
      :host {
        display: block;
      }

      .tablist {
        position: relative;
        display: flex;
        align-items: center;
        gap: var(--space-4);
        border-bottom: 0;
      }

      .tablist:not([data-ready='true']) .indicator {
        transition: none;
      }

      .indicator {
        position: absolute;
        bottom: 0;
        left: 0;
        height: 2px;
        border-radius: var(--radius-full);
        width: var(--ds-ind-w, 0px);
        transform: translateX(var(--ds-ind-x, 0px));
        background: var(--color-semantic-text-primary);
        pointer-events: none;
        transition:
          transform var(--motion-duration-moderate) var(--motion-easing-move),
          width var(--motion-duration-moderate) var(--motion-easing-move);
      }

      .panels {
        padding-top: var(--space-3);
      }

      .panels[data-empty='true'] {
        padding-top: 0;
      }
    `,
  ];

  declare value: string;
  declare label: string;
  declare hasPanels: boolean;
  private indicatorReady = false;
  private readyRaf = 0;

  constructor() {
    super();
    this.value = '';
    this.label = 'Tabs';
    this.hasPanels = false;
  }

  private getTabs(): DsTab[] {
    return Array.from(this.querySelectorAll('ds-tab'));
  }

  private getPanels(): DsTabPanel[] {
    return Array.from(this.querySelectorAll('ds-tab-panel'));
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.observeResize(this, () => this.updateIndicator());
  }

  override disconnectedCallback(): void {
    if (this.readyRaf) {
      cancelAnimationFrame(this.readyRaf);
      this.readyRaf = 0;
    }
    super.disconnectedCallback();
  }

  private syncState(): void {
    const tabs = this.getTabs();
    const panels = this.getPanels();
    this.hasPanels = panels.length > 0;
    if (!this.value && tabs.length > 0) {
      const firstEnabled = tabs.find((t) => !t.disabled) ?? tabs[0];
      this.value = firstEnabled.value;
    }

    for (const tab of tabs) {
      tab.active = tab.value === this.value;
    }
    for (const panel of panels) {
      panel.active = panel.value === this.value;
    }
    void this.updateComplete.then(() => this.updateIndicator());
  }

  private updateIndicator(): void {
    if (!this.isConnected) return;
    const tablist = this.shadowRoot?.querySelector<HTMLElement>('.tablist');
    const activeTab = this.getTabs().find((t) => t.value === this.value);
    if (!tablist || !activeTab) return;
    const listRect = tablist.getBoundingClientRect();
    const tabRect = activeTab.getBoundingClientRect();
    if (tabRect.width === 0) return;
    tablist.style.setProperty('--ds-ind-x', `${Math.round(tabRect.left - listRect.left)}px`);
    tablist.style.setProperty('--ds-ind-w', `${Math.round(tabRect.width)}px`);
    if (!this.indicatorReady) {
      this.indicatorReady = true;
      if (this.readyRaf) cancelAnimationFrame(this.readyRaf);
      this.readyRaf = requestAnimationFrame(() => {
        this.readyRaf = 0;
        if (this.isConnected) tablist.setAttribute('data-ready', 'true');
      });
    }
  }

  private selectTab(nextValue: string): void {
    if (!nextValue || nextValue === this.value) return;
    this.value = nextValue;
    this.syncState();
    this.emit('ds-change', { value: this.value });
  }

  private onTabPick(event: CustomEvent<{ value: string }>): void {
    event.stopPropagation();
    this.selectTab(event.detail.value);
  }

  private onKeyDown(event: KeyboardEvent): void {
    const enabled = this.getTabs().filter((t) => !t.disabled);
    if (!enabled.length) return;
    const currentIdx = enabled.findIndex((t) => t.value === this.value);
    const nextIdx = getNextIndex(currentIdx, enabled.length, event.key, 'horizontal');
    if (nextIdx >= 0) {
      event.preventDefault();
      const target = enabled[nextIdx];
      this.selectTab(target.value);
      target.focus();
    }
  }

  override updated(): void {
    this.syncState();
  }

  override render() {
    return html`
      <div part="base">
        <div
          part="tablist"
          class="tablist"
          role="tablist"
          aria-label=${this.label}
          @ds-tab-pick=${this.onTabPick}
          @keydown=${this.onKeyDown}
        >
          <slot name="tab" @slotchange=${() => this.syncState()}></slot>
          <div part="indicator" class="indicator" aria-hidden="true"></div>
        </div>
        <div part="panels" class="panels" data-empty=${this.hasPanels ? 'false' : 'true'}>
          <slot @slotchange=${() => this.syncState()}></slot>
        </div>
      </div>
    `;
  }
}

defineElement('ds-tab', DsTab);
defineElement('ds-tab-panel', DsTabPanel);
defineElement('ds-tabs', DsTabs);

declare global {
  interface HTMLElementTagNameMap {
    'ds-tab': DsTab;
    'ds-tab-panel': DsTabPanel;
    'ds-tabs': DsTabs;
  }
}
