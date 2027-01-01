import { useEffect, useState } from 'react';

interface NumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly isValid: (value: number) => boolean;
  readonly hint: string;
  readonly onChange: (value: number) => void;
}

/** Keeps the raw text while typing and only reports valid numbers. */
export function NumberField({ label, value, isValid, hint, onChange }: NumberFieldProps) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const parse = (raw: string) => (raw.trim() === '' ? NaN : Number(raw));
  const valid = isValid(parse(text));

  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input
        value={text}
        inputMode="decimal"
        aria-invalid={!valid}
        onChange={(event) => {
          setText(event.target.value);
          const next = parse(event.target.value);
          if (isValid(next)) onChange(next);
        }}
        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 aria-invalid:border-rose-500"
      />
      {!valid && <span className="mt-1 block text-xs text-rose-700">
          {hint}. Still using {value}.
        </span>}
    </label>
  );
}
