import { Directive, effect, ElementRef, forwardRef, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { LanguageService } from '../services/language.service';

/**
 * Whole-number amount input that shows thousands separators while typing.
 * The form control keeps a plain number (null when empty).
 * Use on a text input: `<input type="text" inputmode="numeric" appThousandsInput formControlName="...">`
 */
@Directive({
  selector: 'input[appThousandsInput]',
  standalone: true,
  host: { '(input)': 'onInput()', '(blur)': 'onTouched()' },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ThousandsInputDirective), multi: true }],
})
export class ThousandsInputDirective implements ControlValueAccessor {
  private readonly input = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private readonly language = inject(LanguageService);
  private value: number | null = null;

  private onChange: (value: number | null) => void = () => {};
  onTouched: () => void = () => {};

  constructor() {
    // Re-render with the new separator when the language changes
    effect(() => {
      this.language.current();
      this.input.value = this.format(this.value);
    });
  }

  onInput(): void {
    const caret = this.input.selectionStart ?? this.input.value.length;
    const digitsBeforeCaret = this.input.value.slice(0, caret).replace(/\D/g, '').length;
    const digits = this.input.value.replace(/\D/g, '').slice(0, 15);

    this.value = digits ? Number(digits) : null;
    this.input.value = this.format(this.value);

    // Keep the caret after the same digit it was on before formatting
    let position = 0;
    for (let seen = 0; position < this.input.value.length && seen < digitsBeforeCaret; position++) {
      if (/\d/.test(this.input.value[position])) seen++;
    }
    this.input.setSelectionRange(position, position);
    this.onChange(this.value);
  }

  writeValue(value: number | null): void {
    this.value = value;
    this.input.value = this.format(value);
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.input.disabled = isDisabled;
  }

  private format(value: number | null): string {
    if (value == null) return '';
    const separator = this.language.current() === 'en' ? ',' : '.';
    return String(value).replace(/\B(?=(\d{3})+$)/g, separator);
  }
}
