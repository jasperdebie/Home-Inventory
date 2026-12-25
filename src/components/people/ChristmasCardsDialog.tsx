'use client';

import { useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import {
  cardStatus, cardYears, currentCardYear, formatAddress, formatCardList, hasAddress,
  type Household, type HouseholdCard, type PersonSummary,
} from '@/lib/people/shared';

interface Props {
  open: boolean;
  households: Household[];
  cards: HouseholdCard[];
  people: PersonSummary[];
  today: Date;
  onClose: () => void;
  onToggle: (householdId: string, year: number, received: boolean) => Promise<string | null>;
}

export function ChristmasCardsDialog({ open, households, cards, people, today, onClose, onToggle }: Props) {
  const { toast } = useToast();
  const [year, setYear] = useState(currentCardYear(today));
  const [showMissing, setShowMissing] = useState(false);

  const years = useMemo(() => cardYears(cards, today), [cards, today]);
  const { received, missing } = useMemo(() => cardStatus(households, cards, year), [households, cards, year]);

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
    <Dialog open={open} onClose={onClose} title="🎄 Kerstkaartjes">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Jaar"
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <Button size="sm" variant="secondary" onClick={copy} disabled={received.length === 0}>
            Kopieer lijst
          </Button>
        </div>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">
            Ontvangen ({received.length})
          </h3>
          {received.length === 0 ? (
            <p className="text-sm text-gray-500">Nog geen kaartjes ontvangen in {year}.</p>
          ) : (
            <ul className="max-h-[40vh] divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
              {received.map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-3 py-2">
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
            <button
              type="button"
              onClick={() => setShowMissing((v) => !v)}
              aria-expanded={showMissing}
              className="text-sm font-semibold text-gray-500 uppercase tracking-wide hover:text-gray-700"
            >
              {showMissing ? '▾' : '▸'} Nog niet ontvangen ({missing.length})
            </button>
            {showMissing && (
              <ul className="max-h-[30vh] divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
                {missing.map((h) => (
                  <li key={h.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
                      <input
                        type="checkbox"
                        checked={false}
                        onChange={() => toggle(h.id, true)}
                        className="accent-rose-500"
                      />
                      <span className="min-w-0 flex-1 truncate text-gray-900">{h.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Sluiten
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
