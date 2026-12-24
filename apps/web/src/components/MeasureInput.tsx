import { useEffect, useState } from 'react';
import { parseQuantity, quantityText, Unit } from '../api/units';

/** Decimal quantity field for goods sold by weight, length or volume. */
export default function MeasureInput({
  value,
  unit,
  onChange,
  min = 1,
  max = 1e9,
  ...rest
}: {
  value: number;
  unit: Unit;
  onChange: (quantity: number) => void;
  min?: number;
  max?: number;
  id?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}) {
  const [text, setText] = useState(() => quantityText(value, unit));
  useEffect(() => {
    setText((typed) => {
      try {
        // Do not rewrite «0,» or «1,50» while it is being typed.
        if (parseQuantity(typed, unit) === value) return typed;
      } catch {
        /* Unfinished text gives way to a value changed elsewhere. */
      }
      return quantityText(value, unit);
    });
  }, [value, unit]);
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      value={text}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const next = e.target.value.replace(/[^\d.,]/g, '');
        setText(next);
        try {
          const quantity = parseQuantity(next, unit);
          if (quantity >= min && quantity <= max) onChange(quantity);
        } catch {
          /* Wait for a complete number. */
        }
      }}
      onBlur={() => setText(quantityText(value, unit))}
    />
  );
}
