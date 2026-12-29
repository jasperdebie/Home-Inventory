'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  DEFAULT_CUISINE_SUGGESTIONS,
  PRICE_RANGE_OPTIONS,
  type PriceRange,
  type Restaurant,
  type RestaurantStatus,
} from '@/lib/restaurants/shared';
import type { RestaurantInput } from '@/lib/restaurants/validate';
import type { RestaurantNames } from '@/lib/restaurants/client';

interface Props {
  initial?: Restaurant;
  cuisineSuggestions?: string[];
  names: RestaurantNames;
  onClose: () => void;
  onSave: (input: RestaurantInput) => Promise<string | null>;
}

export function RestaurantFormDialog({ initial, cuisineSuggestions = [], names, onClose, onSave }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [status, setStatus] = useState<RestaurantStatus>(initial?.status ?? 'wishlist');
  const [city, setCity] = useState(initial?.city ?? '');
  const [cuisine, setCuisine] = useState(initial?.cuisine ?? '');
  const [priceRange, setPriceRange] = useState<PriceRange | null>(initial?.price_range ?? null);
  const [website, setWebsite] = useState(initial?.website ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [score1, setScore1] = useState<string>(initial?.score_person_1 != null ? String(initial.score_person_1) : '');
  const [score2, setScore2] = useState<string>(initial?.score_person_2 != null ? String(initial.score_person_2) : '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const allCuisines = Array.from(new Set([...cuisineSuggestions, ...DEFAULT_CUISINE_SUGGESTIONS]));

  const parseScoreInput = (raw: string): number | null | 'invalid' => {
    const trimmed = raw.trim().replace(',', '.');
    if (!trimmed) return null;
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n < 0 || n > 10) return 'invalid';
    return Math.round(n * 10) / 10;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Vul de naam van het restaurant in');
      return;
    }
    const s1 = parseScoreInput(score1);
    if (s1 === 'invalid') {
      setError(`Score van ${names.person1} moet tussen 0 en 10 liggen`);
      return;
    }
    const s2 = parseScoreInput(score2);
    if (s2 === 'invalid') {
      setError(`Score van ${names.person2} moet tussen 0 en 10 liggen`);
      return;
    }

    setError(null);
    setSaving(true);
    const err = await onSave({
      name: name.trim(),
      status,
      city: city.trim() || null,
      cuisine: cuisine.trim() || null,
      price_range: priceRange,
      website: website.trim() || null,
      notes: notes.trim() || null,
      score_person_1: s1,
      score_person_2: s2,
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
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-gray-200 my-auto max-h-[92vh] overflow-y-auto">
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">
              {initial ? 'Restaurant bewerken' : 'Nieuw restaurant'}
            </h2>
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

          {/* Status toggle */}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: 'wishlist', label: '✨ Wil bezoeken' },
                { value: 'visited', label: '✅ Bezocht' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatus(opt.value)}
                className={`rounded-xl border py-2 text-sm font-semibold transition-colors ${
                  status === opt.value
                    ? 'border-pink-500 bg-pink-50 text-pink-900'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Naam *</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="bv. Osteria Nuova"
              autoFocus
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Stad / locatie</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="bv. Gent, Kortrijk…"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Keukentype</span>
              <input
                type="text"
                list="restaurant-cuisines"
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                placeholder="bv. Italiaans, Aziatisch…"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
              />
              <datalist id="restaurant-cuisines">
                {allCuisines.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
          </div>

          {/* Prijsklasse */}
          <div className="space-y-1">
            <span className="text-xs font-semibold text-gray-700">Prijsklasse (per persoon)</span>
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => setPriceRange(null)}
                title="Geen prijsklasse"
                className={`rounded-lg border py-1.5 text-xs font-medium flex flex-col items-center justify-center ${
                  priceRange === null
                    ? 'border-pink-500 bg-pink-50 text-pink-900'
                    : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              >
                <span>–</span>
                <span className="text-[10px] font-normal text-gray-400">Geen</span>
              </button>
              {PRICE_RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPriceRange(opt.value)}
                  title={opt.hint}
                  className={`group relative rounded-lg border py-1.5 px-1 text-xs font-semibold flex flex-col items-center justify-center ${
                    priceRange === opt.value
                      ? 'border-pink-500 bg-pink-50 text-pink-900'
                      : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className="text-[10px] font-normal text-gray-500 leading-tight">{opt.shortHint}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Scores op 10 */}
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Score {names.person1} (/10)</span>
              <input
                type="number"
                min="0"
                max="10"
                step="0.5"
                value={score1}
                onChange={(e) => setScore1(e.target.value)}
                placeholder="bv. 8.5"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Score {names.person2} (/10)</span>
              <input
                type="number"
                min="0"
                max="10"
                step="0.5"
                value={score2}
                onChange={(e) => setScore2(e.target.value)}
                placeholder="bv. 9"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Website / reservatielink</span>
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="bv. https://restaurant.be"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Notitie / tips</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="bv. Vooraf reserveren, gezellig terras achteraan…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              Annuleren
            </Button>
            <Button type="submit" loading={saving} className="bg-pink-600 hover:bg-pink-700 active:bg-pink-800">
              Opslaan
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
