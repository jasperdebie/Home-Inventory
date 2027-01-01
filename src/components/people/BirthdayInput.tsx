'use client';

import { useState } from 'react';
import { buildBirthday, splitBirthday } from '@/lib/people/shared';

const MONTHS = [
  'januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december',
];

interface Props {
  birthday: string | null;
  hasYear: boolean;
  onSave: (patch: { birthday: string | null; birthday_has_year: boolean }) => void;
  /** Meldt of de huidige invoer volledig en geldig is (leeg telt als geldig). */
  onValidityChange?: (valid: boolean) => void;
}

const fieldClass =
  'rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-rose-500';

/** Verjaardag als dag + maand + optioneel jaar, zodat een datum zonder jaar bewaard blijft. */
export function BirthdayInput({ birthday, hasYear, onSave, onValidityChange }: Props) {
  const initial = splitBirthday(birthday, hasYear);
  const [day, setDay] = useState(initial ? String(initial.day) : '');
  const [month, setMonth] = useState(initial ? String(initial.month) : '');
  const [year, setYear] = useState(initial?.year ? String(initial.year) : '');
  const [error, setError] = useState<string | null>(null);

  const save = (d: string, m: string, y: string) => {
    if (!d && !m && !y) {
      setError(null);
      onValidityChange?.(true);
      if (birthday) onSave({ birthday: null, birthday_has_year: true });
      return;
    }
    // Pas opslaan als dag en maand allebei gekozen zijn.
    if (!d || !m) {
      setError(null);
      onValidityChange?.(false);
      return;
    }
    const built = buildBirthday({ day: Number(d), month: Number(m), year: y.trim() ? Number(y) : null });
    if (!built) {
      setError(y.trim() && !/^\d{4}$/.test(y.trim()) ? 'Geef het jaar in met 4 cijfers.' : 'Deze datum bestaat niet.');
      onValidityChange?.(false);
      return;
    }
    setError(null);
    onValidityChange?.(true);
    if (built.birthday !== birthday || built.birthday_has_year !== hasYear) onSave(built);
  };

  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-gray-700">Verjaardag</span>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Dag"
          value={day}
          onChange={(e) => {
            setDay(e.target.value);
            save(e.target.value, month, year);
          }}
          className={fieldClass}
        >
          <option value="">Dag</option>
          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          aria-label="Maand"
          value={month}
          onChange={(e) => {
            setMonth(e.target.value);
            save(day, e.target.value, year);
          }}
          className={fieldClass}
        >
          <option value="">Maand</option>
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
        <input
          aria-label="Jaar (optioneel)"
          inputMode="numeric"
          placeholder="Jaar (optioneel)"
          value={year}
          maxLength={4}
          onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
          onBlur={() => save(day, month, year)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              save(day, month, year);
            }
          }}
          className={`${fieldClass} w-40`}
        />
        {(day || month || year) && (
          <button
            type="button"
            onClick={() => {
              setDay('');
              setMonth('');
              setYear('');
              save('', '', '');
            }}
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            Wissen
          </button>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      {!error && (day || year) && !month && <p className="mt-1 text-xs text-gray-500">Kies ook een maand.</p>}
      {!error && (month || year) && !day && <p className="mt-1 text-xs text-gray-500">Kies ook een dag.</p>}
      {!error && day && month && !year && (
        <p className="mt-1 text-xs text-gray-400">Jaar onbekend — de verjaardag wordt wel bewaard.</p>
      )}
    </div>
  );
}
