import { LitElement } from 'lit';

/**
 * Base Custom Element class for all <ds-*> components.
 * Manages an AbortController per connection and auto-disconnects ResizeObservers
 * to guarantee zero memory leaks in SPA mount/unmount cycles.
 */
export class DsElement extends LitElement {
  protected abortController = new AbortController();
  private readonly observers = new Set<ResizeObserver>();

  override connectedCallback(): void {
    this.abortController = new AbortController();
    super.connectedCallback();
  }

  override disconnectedCallback(): void {
    this.abortController.abort();
    for (const observer of this.observers) {
      observer.disconnect();
    }
    this.observers.clear();
    super.disconnectedCallback();
  }

  /** Attach an event listener automatically tied to disconnectedCallback cleanup. */
  protected listen<K extends keyof DocumentEventMap>(
    target: Document,
    type: K,
    handler: (event: DocumentEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void;
  protected listen<K extends keyof WindowEventMap>(
    target: Window,
    type: K,
    handler: (event: WindowEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void;
  protected listen(
    target: EventTarget,
    type: string,
    handler: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions,
  ): void;
  protected listen(
    target: EventTarget,
    type: string,
    handler: EventListenerOrEventListenerObject,
    options: AddEventListenerOptions = {},
  ): void {
    target.addEventListener(type, handler, {
      ...options,
      signal: this.abortController.signal,
    });
  }

  /** Track a ResizeObserver and automatically disconnect it on unmount. */
  protected observeResize(target: Element, callback: ResizeObserverCallback): ResizeObserver | null {
    if (typeof ResizeObserver === 'undefined') return null;
    const observer = new ResizeObserver(callback);
    observer.observe(target);
    this.observers.add(observer);
    return observer;
  }

  /** Dispatch a standard composed CustomEvent across Shadow DOM boundaries. */
  protected emit<T = unknown>(name: string, detail?: T, init: CustomEventInit<T> = {}): boolean {
    return this.dispatchEvent(
      new CustomEvent<T>(name, {
        detail,
        bubbles: true,
        composed: true,
        ...init,
      }),
    );
  }
}
