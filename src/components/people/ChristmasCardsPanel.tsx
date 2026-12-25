'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import {
  cardStatus, cardYears, currentCardYear, formatAddress, formatCardList, hasAddress,
  type Household, type HouseholdCard, type PersonSummary,
} from '@/lib/people/shared';

interface Props {
  households: Household[];
  cards: HouseholdCard[];
  people: PersonSummary[];
  today: Date;
  onToggle: (householdId: string, year: number, received: boolean) => Promise<string | null>;
}

export function ChristmasCardsPanel({ households, cards, people, today, onToggle }: Props) {
  const { toast } = useToast();
  const [year, setYear] = useState(currentCardYear(today));

  const years = useMemo(() => cardYears(cards, today), [cards, today]);
  const { received, missing } = useMemo(() => cardStatus(households, cards, year), [households, cards, year]);
  const total = households.length;
  const percent = total === 0 ? 0 : Math.round((received.length / total) * 100);

  const membersOf = (householdId: string) =>
    people.filter((p) => p.household_id === householdId).map((p) => p.name).join(', ');

  const toggle = async (id: string, value: boolean) => {
    const error = await onToggle(id, year, value);
    if (error) toast(error, 'error');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formatCardList(received, year));
      toast('Lijst gekopieerd');
    } catch {
      toast('Kopiëren mislukt', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Feestelijke kop met voortgang */}
      <section className="overflow-hidden rounded-2xl border border-red-100 bg-gradient-to-br from-red-50 via-white to-green-50 p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-red-800">🎄 Kerstkaartjes {year}</h2>
            <p className="mt-0.5 text-sm text-gray-600">
              {total === 0
                ? 'Voeg eerst huishoudens toe.'
                : `${received.length} van ${total} huishoudens hebben een kaartje gestuurd`}
            </p>
          </div>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Jaar"
            className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm text-gray-900"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-white/80 ring-1 ring-red-100"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Aandeel huishoudens met kaartje"
        >
          <div className="h-full rounded-full bg-green-600 transition-all" style={{ width: `${percent}%` }} />
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-green-800">
            Ontvangen ({received.length})
          </h3>
          <Button size="sm" variant="secondary" onClick={copy} disabled={received.length === 0}>
            📋 Kopieer lijst
          </Button>
        </div>
        {received.length === 0 ? (
          <p className="rounded-xl border border-dashed border-green-200 bg-white py-6 text-center text-sm text-gray-500">
            Nog geen kaartjes ontvangen in {year}.
          </p>
        ) : (
          <ul className="divide-y divide-green-100 overflow-hidden rounded-xl border border-green-200 bg-white shadow-sm">
            {received.map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-4 py-2.5">
                <span aria-hidden className="text-green-600">✓</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-gray-900">{h.name}</p>
                  <p className="truncate text-xs text-gray-500">
                    {[hasAddress(h) ? formatAddress(h) : null, membersOf(h.id)].filter(Boolean).join(' · ') ||
                      'Geen adres of bewoners'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(h.id, false)}
                  aria-label={`${h.name} uit de lijst halen`}
                  className="rounded-full px-2 text-lg text-gray-400 hover:text-red-600"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {missing.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
            Nog niet ontvangen ({missing.length})
          </h3>
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            {missing.map((h) => (
              <li key={h.id}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-green-50/50">
                  <input
                    type="checkbox"
                    checked={false}
                    onChange={() => toggle(h.id, true)}
                    className="accent-green-600"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-gray-900">{h.name}</span>
                    <span className="block truncate text-xs text-gray-500">{membersOf(h.id) || 'Geen bewoners'}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <p className="text-xs text-gray-400">Vink een huishouden aan zodra het kaartje binnen is.</p>
        </section>
      )}
    </div>
  );
}
