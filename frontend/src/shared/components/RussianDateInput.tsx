import type { InputHTMLAttributes } from "react";

export type RussianDateInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange" | "name"
> & {
  value: string;
  onChange: (value: string) => void;
};

/** Текстовое поле даты с фиксированным форматом ДД.ММ.ГГГГ.
 * В отличие от type=date, формат не зависит от языка операционной системы.
 */
export function RussianDateInput({
  value,
  onChange,
  placeholder = "ДД.ММ.ГГГГ",
  ...props
}: RussianDateInputProps) {
  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={10}
      placeholder={placeholder}
      pattern="[0-9]{2}[.][0-9]{2}[.][0-9]{4}"
      value={value}
      onChange={(event) => {
        const digits = event.currentTarget.value.replace(/\D/g, "").slice(0, 8);
        const formatted = digits.length <= 2
          ? digits
          : digits.length <= 4
            ? `${digits.slice(0, 2)}.${digits.slice(2)}`
            : `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
        onChange(formatted);
      }}
      title="Введите дату в формате ДД.ММ.ГГГГ"
    />
  );
}
