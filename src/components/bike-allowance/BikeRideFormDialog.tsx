'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  formatEuro,
  rideAmount,
  todayKey,
  type BikePerson,
  type BikeRide,
} from '@/lib/bike-rides/shared';
import type { BikeRideInput } from '@/lib/bike-rides/validate';
import type { SubscriptionNames } from '@/lib/subscriptions/client';

interface Props {
  initial?: BikeRide;
  names: SubscriptionNames;
  defaultRate: number;
  defaultPerson: BikePerson;
  onClose: () => void;
  onSave: (input: BikeRideInput) => Promise<string | null>;
}

function toNumber(value: string): number {
  return Number(value.trim().replace(',', '.'));
}

export function BikeRideFormDialog({ initial, names, defaultRate, defaultPerson, onClose, onSave }: Props) {
  const [date, setDate] = useState(initial?.ride_date ?? todayKey());
  const [person, setPerson] = useState<BikePerson>(initial?.person ?? defaultPerson);
  const [km, setKm] = useState(initial ? String(initial.distance_km) : '');
  const [rate, setRate] = useState(String(initial?.rate_eur_per_km ?? defaultRate));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const parsedKm = toNumber(km);
  const parsedRate = toNumber(rate);
  const preview =
    km.trim() && Number.isFinite(parsedKm) && parsedKm > 0 && Number.isFinite(parsedRate) && parsedRate >= 0
      ? rideAmount({ distance_km: parsedKm, rate_eur_per_km: parsedRate })
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) {
      setError('Kies een datum');
      return;
    }
    if (!km.trim() || !Number.isFinite(parsedKm) || parsedKm <= 0 || parsedKm > 1000) {
      setError('Vul een aantal kilometer in tussen 0 en 1000');
      return;
    }
    if (!rate.trim() || !Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 5) {
      setError('Vul een vergoeding per kilometer in (bv. 0,36)');
      return;
    }

    setError(null);
    setSaving(true);
    const err = await onSave({
      ride_date: date,
      person,
      distance_km: Math.round(parsedKm * 100) / 100,
      rate_eur_per_km: Math.round(parsedRate * 10000) / 10000,
      notes: notes.trim() || null,
    });
    setSaving(false);
    if (err) {
      setError(err);
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-gray-200 my-auto max-h-[92vh] overflow-y-auto">
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">{initial ? 'Rit bewerken' : 'Nieuwe rit'}</h2>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 text-xl leading-none px-1"
              aria-label="Sluiten"
            >
              ×
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          )}

          <div className="space-y-1">
            <span className="text-xs font-semibold text-gray-700">Wie fietste er?</span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'person_1', label: names.person1 },
                  { value: 'person_2', label: names.person2 },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPerson(opt.value)}
                  className={`rounded-xl border py-2 text-sm font-semibold transition-colors ${
                    person === opt.value
                      ? 'border-green-600 bg-green-50 text-green-900'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Datum *</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-green-600 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Kilometer *</span>
              <input
                type="text"
                inputMode="decimal"
                value={km}
                onChange={(e) => setKm(e.target.value)}
                placeholder="bv. 12,5"
                autoFocus
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-green-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Vergoeding per km (€) *</span>
              <input
                type="text"
                inputMode="decimal"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder="bv. 0,36"
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-green-600 focus:outline-none"
              />
            </label>
          </div>

          <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">
            Vergoeding voor deze rit:{' '}
            <strong className="tabular-nums">{preview === null ? '—' : formatEuro(preview)}</strong>
          </p>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Notitie</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="bv. Woon-werk, naar het station…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-green-600 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              Annuleren
            </Button>
            <Button type="submit" loading={saving} className="bg-green-600 hover:bg-green-700 active:bg-green-800">
              Opslaan
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
