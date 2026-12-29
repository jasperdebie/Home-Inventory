'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useRestaurant } from '@/lib/hooks/useRestaurant';
import { RestaurantFormDialog } from '@/components/restaurants/RestaurantFormDialog';
import { VisitFormDialog } from '@/components/restaurants/VisitFormDialog';
import { readRestaurantNames, type RestaurantNames } from '@/lib/restaurants/client';
import {
  averageScore,
  formatDishPrice,
  formatLongDate,
  formatScore,
  googleMapsUrl,
  priceRangeHint,
  priceRangeLabel,
  visitTotalPrice,
  type EatenBy,
  type RestaurantVisit,
} from '@/lib/restaurants/shared';

function eatenByLabel(eatenBy: EatenBy | null, names: RestaurantNames): string | null {
  if (eatenBy === 'person_1') return names.person1;
  if (eatenBy === 'person_2') return names.person2;
  if (eatenBy === 'shared') return '🤝 Gedeeld';
  return null;
}

export default function RestaurantDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { toast } = useToast();
  const {
    restaurant,
    loading,
    notFound,
    updateRestaurant,
    deleteRestaurant,
    addVisit,
    updateVisit,
    deleteVisit,
  } = useRestaurant(id);

  const [names] = useState<RestaurantNames>(readRestaurantNames);
  const [editOpen, setEditOpen] = useState(false);
  const [visitDialog, setVisitDialog] = useState<{ mode: 'create' } | { mode: 'edit'; visit: RestaurantVisit } | null>(
    null,
  );
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  if (notFound || !restaurant) {
    return (
      <div className="min-h-screen bg-pink-50/40 px-4 py-6">
        <div className="mx-auto w-full max-w-[780px] space-y-4">
          <Link href="/restaurants" className="text-pink-700 hover:underline">
            ← Terug naar restaurants
          </Link>
          <Card>
            <p className="text-gray-600">Restaurant niet gevonden.</p>
          </Card>
        </div>
      </div>
    );
  }

  const avg = averageScore(restaurant.score_person_1, restaurant.score_person_2);
  const price = priceRangeLabel(restaurant.price_range);
  const priceTip = priceRangeHint(restaurant.price_range);
  const mapsHref = googleMapsUrl(restaurant.name, restaurant.city);

  const toggleStatus = async () => {
    setBusy(true);
    const next = restaurant.status === 'visited' ? 'wishlist' : 'visited';
    const err = await updateRestaurant({ status: next });
    setBusy(false);
    if (err) toast(err, 'error');
    else toast(next === 'visited' ? 'Gemarkeerd als bezocht' : 'Terug op verlanglijst gezet');
  };

  const quickScore = async (field: 'score_person_1' | 'score_person_2', raw: string) => {
    const val = raw === '' ? null : Number(raw);
    if (val !== null && (!Number.isFinite(val) || val < 0 || val > 10)) return;
    setBusy(true);
    const err = await updateRestaurant({ [field]: val });
    setBusy(false);
    if (err) toast(err, 'error');
    else toast('Score opgeslagen');
  };

  const handleDeleteRestaurant = async () => {
    if (!window.confirm(`"${restaurant.name}" en alle bezoeken en foto's verwijderen?`)) return;
    setBusy(true);
    const err = await deleteRestaurant();
    setBusy(false);
    if (err) {
      toast(err, 'error');
      return;
    }
    toast('Restaurant verwijderd');
    router.push('/restaurants');
  };

  const handleDeleteVisit = async (visit: RestaurantVisit) => {
    if (!window.confirm(`Bezoek van ${formatLongDate(visit.visit_date)} en bijhorende gerechtfoto's verwijderen?`)) {
      return;
    }
    setBusy(true);
    const err = await deleteVisit(visit.id);
    setBusy(false);
    if (err) toast(err, 'error');
    else toast('Bezoek verwijderd');
  };

  const scoreChoices: number[] = [];
  for (let s = 10; s >= 1; s -= 0.5) scoreChoices.push(s);

  return (
    <div className="min-h-screen bg-pink-50/40 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-5">
        {/* Header */}
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/restaurants" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pink-100 text-xl">
              🍷
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold text-pink-950">{restaurant.name}</h1>
              <p className="text-xs text-gray-500 truncate">
                {[restaurant.city, restaurant.cuisine].filter(Boolean).join(' · ')}
                {price && (
                  <>
                    {restaurant.city || restaurant.cuisine ? ' · ' : ''}
                    <span
                      title={priceTip ?? undefined}
                      className="cursor-help underline decoration-dotted decoration-gray-400 underline-offset-2"
                    >
                      {price}
                    </span>
                    {priceTip ? <span className="text-gray-400"> ({priceTip})</span> : null}
                  </>
                )}
                {!restaurant.city && !restaurant.cuisine && !price ? 'Restaurant' : null}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={toggleStatus}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
              restaurant.status === 'visited'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
            title="Klik om status te wisselen"
          >
            {restaurant.status === 'visited' ? '✅ Bezocht' : '✨ Wil bezoeken'}
          </button>
        </header>

        {/* Score kaart */}
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Jullie score</p>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-3xl font-extrabold text-pink-700 tabular-nums">
                  {avg !== null ? `★ ${formatScore(avg)}` : 'Nog geen score'}
                </span>
                {avg !== null && <span className="text-sm text-gray-400">/ 10</span>}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {(
                [
                  { field: 'score_person_1' as const, label: names.person1, value: restaurant.score_person_1 },
                  { field: 'score_person_2' as const, label: names.person2, value: restaurant.score_person_2 },
                ]
              ).map((item) => (
                <label key={item.field} className="flex flex-col gap-1 text-xs text-gray-600">
                  <span className="font-semibold">{item.label}</span>
                  <select
                    disabled={busy}
                    value={item.value !== null ? String(item.value) : ''}
                    onChange={(e) => void quickScore(item.field, e.target.value)}
                    className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-gray-900"
                  >
                    <option value="">– / 10</option>
                    {scoreChoices.map((s) => (
                      <option key={s} value={String(s)}>
                        {formatScore(s)} / 10
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>

          {restaurant.notes && (
            <div className="rounded-xl bg-pink-50/70 border border-pink-100 px-3 py-2 text-sm text-gray-800 whitespace-pre-wrap">
              💡 {restaurant.notes}
            </div>
          )}

          {/* Actieknoppen */}
          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200 transition-colors"
            >
              🗺️ Google Maps
            </a>
            {restaurant.website && (
              <a
                href={restaurant.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200 transition-colors"
              >
                🌐 Website
              </a>
            )}
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => setEditOpen(true)}>
              ✏️ Bewerken
            </Button>
            <Button variant="danger" size="sm" disabled={busy} onClick={handleDeleteRestaurant}>
              🗑 Verwijderen
            </Button>
          </div>
        </Card>

        {/* Bezoeken & gegeten gerechten */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                🍽️ Bezoeken &amp; gerechten ({restaurant.visits.length})
              </h2>
              <p className="text-xs text-gray-500">Foto&apos;s worden bewaard in je Google Drive-map voor restaurants</p>
            </div>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => setVisitDialog({ mode: 'create' })}
              className="bg-pink-600 hover:bg-pink-700 active:bg-pink-800"
            >
              + Bezoek
            </Button>
          </div>

          {restaurant.visits.length === 0 ? (
            <Card className="py-8 text-center space-y-2">
              <p className="text-sm text-gray-500">Nog geen bezoeken gelogd voor {restaurant.name}.</p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setVisitDialog({ mode: 'create' })}
              >
                + Eerste bezoek &amp; gerechten toevoegen
              </Button>
            </Card>
          ) : (
            <div className="space-y-4">
              {restaurant.visits.map((visit) => {
                const visitTotal = visitTotalPrice(visit.dishes);
                return (
                <Card key={visit.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-gray-900">
                        📅 {formatLongDate(visit.visit_date)}
                        {visitTotal !== null && (
                          <span className="ml-2 text-xs font-semibold text-pink-700 tabular-nums">
                            · {formatDishPrice(visitTotal)}
                          </span>
                        )}
                      </p>
                      {visit.notes && <p className="text-sm text-gray-600 mt-0.5">{visit.notes}</p>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => setVisitDialog({ mode: 'edit', visit })}
                      >
                        ✏️
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleDeleteVisit(visit)}
                        className="text-red-600 hover:bg-red-50"
                      >
                        🗑
                      </Button>
                    </div>
                  </div>

                  {visit.dishes.length === 0 ? (
                    <p className="text-xs text-gray-400">Geen gerechten genoteerd bij dit bezoek.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {visit.dishes.map((dish, idx) => {
                        const who = eatenByLabel(dish.eaten_by, names);
                        const dishPrice = formatDishPrice(dish.price_eur);
                        return (
                          <div
                            key={dish.id ?? `${visit.id}-${idx}`}
                            className="rounded-xl border border-gray-200 overflow-hidden bg-gray-50/60 flex flex-col"
                          >
                            {dish.photo_url && (
                              <button
                                type="button"
                                onClick={() => setLightbox({ url: dish.photo_url!, title: dish.name })}
                                className="block w-full aspect-[4/3] overflow-hidden bg-gray-100 cursor-zoom-in"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={dish.photo_url}
                                  alt={dish.name}
                                  className="h-full w-full object-cover hover:scale-[1.02] transition-transform"
                                />
                              </button>
                            )}
                            <div className="p-3 space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-semibold text-sm text-gray-900">{dish.name}</p>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {dishPrice && (
                                    <span className="rounded-full bg-white border border-gray-200 px-2 py-0.5 text-[11px] font-semibold text-gray-800 tabular-nums">
                                      {dishPrice}
                                    </span>
                                  )}
                                  {who && (
                                    <span className="rounded-full bg-pink-100 px-2 py-0.5 text-[11px] font-medium text-pink-900">
                                      {who}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {dish.notes && <p className="text-xs text-gray-600">{dish.notes}</p>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {editOpen && (
        <RestaurantFormDialog
          initial={restaurant}
          names={names}
          onClose={() => setEditOpen(false)}
          onSave={async (input) => {
            const err = await updateRestaurant(input);
            if (!err) toast('Restaurant bijgewerkt');
            return err;
          }}
        />
      )}

      {visitDialog && (
        <VisitFormDialog
          initial={visitDialog.mode === 'edit' ? visitDialog.visit : undefined}
          names={names}
          onClose={() => setVisitDialog(null)}
          onSave={async (input) => {
            const err =
              visitDialog.mode === 'edit'
                ? await updateVisit(visitDialog.visit.id, input)
                : await addVisit(input);
            if (!err) toast(visitDialog.mode === 'edit' ? 'Bezoek bijgewerkt' : 'Bezoek toegevoegd');
            return err;
          }}
        />
      )}

      {/* Lightbox voor grote foto-weergave */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="max-w-3xl w-full space-y-2 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-white px-1">
              <p className="font-semibold text-sm truncate">{lightbox.title}</p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="rounded-lg bg-white/15 px-2.5 py-1 text-xs hover:bg-white/25"
              >
                Sluiten ✕
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightbox.url}
              alt={lightbox.title}
              className="max-h-[82vh] w-auto mx-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
