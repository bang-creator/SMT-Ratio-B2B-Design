import { DsElement } from './element.js';

/**
 * Abstract base class for form-associated Custom Elements using ElementInternals.
 * Supports <form> submission (FormData), reset(), disabled fieldset propagation,
 * and Constraint Validation API (checkValidity / reportValidity).
 */
export abstract class DsFormControl extends DsElement {
  static formAssociated = true;

  static override properties = {
    name: { type: String, reflect: true },
    disabled: { type: Boolean, reflect: true },
    required: { type: Boolean, reflect: true },
    readonly: { type: Boolean, reflect: true },
    invalid: { type: Boolean, reflect: true },
    label: { type: String },
    hint: { type: String },
    error: { type: String },
  };

  declare name: string;
  declare disabled: boolean;
  declare required: boolean;
  declare readonly: boolean;
  declare invalid: boolean;
  declare label: string;
  declare hint: string;
  declare error: string;

  protected readonly internals: ElementInternals;

  constructor() {
    super();
    this.name = '';
    this.disabled = false;
    this.required = false;
    this.readonly = false;
    this.invalid = false;
    this.label = '';
    this.hint = '';
    this.error = '';
    this.internals = this.attachInternals();
  }

  get form(): HTMLFormElement | null {
    return this.internals.form;
  }

  get validity(): ValidityState {
    return this.internals.validity;
  }

  get validationMessage(): string {
    return this.internals.validationMessage;
  }

  checkValidity(): boolean {
    this.syncValidity();
    return this.internals.checkValidity();
  }

  reportValidity(): boolean {
    this.syncValidity();
    return this.internals.reportValidity();
  }

  formDisabledCallback(disabled: boolean): void {
    this.disabled = disabled;
  }

  abstract formResetCallback(): void;
  protected abstract getFormValue(): File | string | FormData | null;
  protected abstract syncValidity(): void;

  protected syncFormState(): void {
    if (this.disabled) {
      this.internals.setFormValue(null);
    } else {
      this.internals.setFormValue(this.getFormValue());
    }
    this.syncValidity();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.syncFormState();
  }
}
