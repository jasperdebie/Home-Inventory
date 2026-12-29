'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  todayKey,
  type EatenBy,
  type RestaurantDish,
  type RestaurantVisit,
} from '@/lib/restaurants/shared';
import type { VisitInput } from '@/lib/restaurants/validate';
import { uploadRestaurantPhoto, type RestaurantNames } from '@/lib/restaurants/client';

interface DraftDish {
  localId: string;
  name: string;
  eaten_by: EatenBy | null;
  photo_url: string | null;
  notes: string;
  price_eur: string;
  uploading: boolean;
}

interface Props {
  initial?: RestaurantVisit;
  names: RestaurantNames;
  onClose: () => void;
  onSave: (input: VisitInput) => Promise<string | null>;
}

function makeEmptyDish(seed: number): DraftDish {
  return {
    localId: `dish-${Date.now()}-${seed}`,
    name: '',
    eaten_by: null,
    photo_url: null,
    notes: '',
    price_eur: '',
    uploading: false,
  };
}

export function VisitFormDialog({ initial, names, onClose, onSave }: Props) {
  const [visitDate, setVisitDate] = useState(initial?.visit_date ?? todayKey());
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [dishes, setDishes] = useState<DraftDish[]>(() => {
    if (initial && initial.dishes.length > 0) {
      return initial.dishes.map((d, i) => ({
        localId: d.id ?? `init-${i}`,
        name: d.name,
        eaten_by: d.eaten_by,
        photo_url: d.photo_url,
        notes: d.notes ?? '',
        price_eur: d.price_eur != null ? String(d.price_eur) : '',
        uploading: false,
      }));
    }
    return [makeEmptyDish(0)];
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const anyUploading = dishes.some((d) => d.uploading);

  const updateDish = (localId: string, patch: Partial<DraftDish>) => {
    setDishes((prev) => prev.map((d) => (d.localId === localId ? { ...d, ...patch } : d)));
  };

  const removeDish = (localId: string) => {
    setDishes((prev) => prev.filter((d) => d.localId !== localId));
  };

  const handlePhotoChange = async (localId: string, file: File | undefined) => {
    if (!file) return;
    setError(null);
    updateDish(localId, { uploading: true });
    const res = await uploadRestaurantPhoto(file);
    if (res.error) {
      setError(res.error);
      updateDish(localId, { uploading: false });
      return;
    }
    updateDish(localId, { photo_url: res.url ?? null, uploading: false });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (anyUploading) return;

    const filledDishes: RestaurantDish[] = [];
    for (const d of dishes) {
      const trimmed = d.name.trim();
      const priceText = d.price_eur.trim().replace(',', '.');
      if (!trimmed) {
        // Sla volledig lege rijen over, maar waarschuw als er wel een foto, prijs of notitie staat zonder naam.
        if (d.photo_url || d.notes.trim() || priceText) {
          setError('Geef elk gerecht met een foto, prijs of notitie ook een naam');
          return;
        }
        continue;
      }
      let priceNum: number | null = null;
      if (priceText) {
        const n = Number(priceText);
        if (!Number.isFinite(n) || n < 0 || n > 9999.99) {
          setError(`Ongeldige prijs bij "${trimmed}"`);
          return;
        }
        priceNum = Math.round(n * 100) / 100;
      }
      filledDishes.push({
        name: trimmed,
        eaten_by: d.eaten_by,
        photo_url: d.photo_url,
        notes: d.notes.trim() || null,
        price_eur: priceNum,
      });
    }

    setError(null);
    setSaving(true);
    const err = await onSave({
      visit_date: visitDate,
      notes: notes.trim() || null,
      dishes: filledDishes,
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
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-xl border border-gray-200 my-auto max-h-[92vh] overflow-y-auto">
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">
              {initial ? 'Bezoek bewerken' : 'Bezoek & gerechten toevoegen'}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Datum bezoek *</span>
              <input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Opmerking bij bezoek</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="bv. Verjaardag, snelle lunch…"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
              />
            </label>
          </div>

          {/* Gerechten */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-gray-500">
                Wat hebben we gegeten?
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setDishes((prev) => [...prev, makeEmptyDish(prev.length)])}
              >
                + Gerecht
              </Button>
            </div>

            {dishes.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-3 border border-dashed border-gray-200 rounded-xl">
                Nog geen gerechten toegevoegd — klik op &quot;+ Gerecht&quot; om gerechten en foto&apos;s toe te voegen.
              </p>
            ) : (
              <div className="space-y-3">
                {dishes.map((dish, idx) => (
                  <div
                    key={dish.localId}
                    className="rounded-xl border border-gray-200 bg-gray-50/60 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-gray-500">Gerecht {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => removeDish(dish.localId)}
                        className="text-xs text-gray-400 hover:text-red-600"
                      >
                        Verwijder
                      </button>
                    </div>

                    <div className="grid grid-cols-[1fr_110px] gap-2">
                      <input
                        type="text"
                        value={dish.name}
                        onChange={(e) => updateDish(dish.localId, { name: e.target.value })}
                        placeholder="Naam van het gerecht (bv. Pasta vongole…)"
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
                      />
                      <div className="relative">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                          €
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="9999.99"
                          step="0.01"
                          value={dish.price_eur}
                          onChange={(e) => updateDish(dish.localId, { price_eur: e.target.value })}
                          placeholder="Prijs"
                          aria-label="Prijs in euro"
                          className="w-full rounded-lg border border-gray-300 bg-white pl-6 pr-2 py-2 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Wie at dit? */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-gray-500 mr-1">Gegeten door:</span>
                      {(
                        [
                          { value: 'person_1', label: names.person1 },
                          { value: 'person_2', label: names.person2 },
                          { value: 'shared', label: '🤝 Gedeeld' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            updateDish(dish.localId, {
                              eaten_by: dish.eaten_by === opt.value ? null : opt.value,
                            })
                          }
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium border transition-colors ${
                            dish.eaten_by === opt.value
                              ? 'border-pink-500 bg-pink-100 text-pink-900'
                              : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={dish.notes}
                      onChange={(e) => updateDish(dish.localId, { notes: e.target.value })}
                      placeholder="Korte notitie (optioneel, bv. 'aanrader!', 'iets te zout')"
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 focus:border-pink-500 focus:outline-none"
                    />

                    {/* Foto upload naar Google Drive */}
                    <div className="flex items-center gap-3 pt-1">
                      {dish.photo_url ? (
                        <div className="relative h-16 w-16 rounded-lg overflow-hidden border border-gray-200 shrink-0 bg-white">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={dish.photo_url}
                            alt={dish.name || 'Gerechtfoto'}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100">
                          <span>{dish.uploading ? '⏳ Uploaden…' : dish.photo_url ? '📷 Andere foto' : '📷 Foto toevoegen'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={dish.uploading}
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              void handlePhotoChange(dish.localId, file);
                            }}
                          />
                        </label>
                        {dish.photo_url && !dish.uploading && (
                          <button
                            type="button"
                            onClick={() => updateDish(dish.localId, { photo_url: null })}
                            className="text-xs text-red-600 hover:underline"
                          >
                            Foto wissen
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving || anyUploading}>
              Annuleren
            </Button>
            <Button
              type="submit"
              loading={saving}
              disabled={anyUploading}
              className="bg-pink-600 hover:bg-pink-700 active:bg-pink-800"
            >
              Bezoek opslaan
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
