import { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateDe, parseDeDateToIso } from '../lib/dates';

interface DateInputDeProps {
  /** ISO YYYY-MM-DD string or empty string */
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  className?: string;
}

/**
 * Always renders and accepts European DD.MM.YYYY regardless of browser/OS locale,
 * with a subtle calendar icon to invoke the native picker when desired.
 */
export function DateInputDe({
  value,
  onChange,
  placeholder = 'TT.MM.JJJJ',
  className = '',
}: DateInputDeProps) {
  const [text, setText] = useState(value ? formatDateDe(value) : '');
  const hiddenPickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setText(value ? formatDateDe(value) : '');
  }, [value]);

  function commit(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) {
      onChange('');
      setText('');
      return;
    }
    const iso = parseDeDateToIso(trimmed);
    if (iso) {
      onChange(iso);
      setText(formatDateDe(iso));
    } else {
      // Revert to last valid value
      setText(value ? formatDateDe(value) : '');
    }
  }

  return (
    <div className="relative">
      <input
        type="text"
        inputMode="numeric"
        value={text}
        onChange={(e) => {
          const val = e.target.value;
          setText(val);
          const parsed = parseDeDateToIso(val);
          if (parsed) onChange(parsed);
        }}
        onBlur={() => commit(text)}
        placeholder={placeholder}
        className={`w-full pr-7 tabular-nums ${className}`}
      />
      <button
        type="button"
        onClick={() => {
          const el = hiddenPickerRef.current;
          if (!el) return;
          if (typeof el.showPicker === 'function') el.showPicker();
          else el.click();
        }}
        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition"
        tabIndex={-1}
        aria-label="Kalender öffnen"
      >
        <Calendar className="w-3.5 h-3.5" />
      </button>
      <input
        ref={hiddenPickerRef}
        type="date"
        min="2020-01-01"
        max="2040-12-31"
        value={parseDeDateToIso(value) ?? ''}
        onChange={(e) => {
          const valid = parseDeDateToIso(e.target.value);
          if (valid) {
            onChange(valid);
            setText(formatDateDe(valid));
          }
        }}
        className="sr-only"
        tabIndex={-1}
      />
    </div>
  );
}
