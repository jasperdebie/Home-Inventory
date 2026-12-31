'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useRestaurants } from '@/lib/hooks/useRestaurants';
import { RestaurantFormDialog } from '@/components/restaurants/RestaurantFormDialog';

const RestaurantsMap = dynamic(() => import('@/components/restaurants/RestaurantsMap'), {
  ssr: false,
  loading: () => (
    <Card className="py-12 flex justify-center">
      <Spinner size="lg" />
    </Card>
  ),
});
import {
  readRestaurantNames,
  saveRestaurantNames,
  type RestaurantNames,
} from '@/lib/restaurants/client';
import {
  averageScore,
  formatLongDate,
  formatScore,
  lastVisitDate,
  latestPhotoUrl,
  matchesSearch,
  parseCuisines,
  priceRangeHint,
  priceRangeLabel,
  sortRestaurants,
  totalDishCount,
  type RestaurantSort,
  type RestaurantStatus,
} from '@/lib/restaurants/shared';

type StatusFilter = 'all' | RestaurantStatus;

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Alles' },
  { value: 'wishlist', label: '✨ Wil bezoeken' },
  { value: 'visited', label: '✅ Bezocht' },
];

function scoreBadgeTone(score: number | null): string {
  if (score === null) return 'bg-gray-100 text-gray-500';
  if (score >= 8.5) return 'bg-emerald-100 text-emerald-800';
  if (score >= 7) return 'bg-pink-100 text-pink-800';
  if (score >= 5.5) return 'bg-amber-100 text-amber-800';
  return 'bg-red-100 text-red-800';
}

export default function RestaurantsPage() {
  const { restaurants, loading, loadError, reload, createRestaurant } = useRestaurants();
  const { toast } = useToast();
  const [names, setNames] = useState<RestaurantNames>(readRestaurantNames);
  const [editingNames, setEditingNames] = useState(false);
  const [draftNames, setDraftNames] = useState<RestaurantNames>(names);
  const [formOpen, setFormOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [geocoding, setGeocoding] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [cuisineFilter, setCuisineFilter] = useState<string>('all');
  const [sort, setSort] = useState<RestaurantSort>('score_desc');

  const counts = useMemo(() => {
    const out: Record<StatusFilter, number> = { all: restaurants.length, wishlist: 0, visited: 0 };
    for (const r of restaurants) out[r.status]++;
    return out;
  }, [restaurants]);

  const cuisines = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of restaurants) {
      for (const c of parseCuisines(r.cuisine)) {
        const key = c.toLowerCase();
        if (!map.has(key)) map.set(key, c);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'nl-BE'));
  }, [restaurants]);

  const visible = useMemo(
    () =>
      sortRestaurants(
        restaurants.filter((r) => {
          if (statusFilter !== 'all' && r.status !== statusFilter) return false;
          if (
            cuisineFilter !== 'all' &&
            !parseCuisines(r.cuisine).some((c) => c.toLowerCase() === cuisineFilter.toLowerCase())
          ) {
            return false;
          }
          return matchesSearch(r, query);
        }),
        sort,
      ),
    [restaurants, statusFilter, cuisineFilter, query, sort],
  );

  const missingCoordsCount = useMemo(
    () =>
      restaurants.filter(
        (r) => (r.latitude === null || r.longitude === null) && Boolean(r.city?.trim()),
      ).length,
    [restaurants],
  );

  const mappedVisibleCount = useMemo(
    () => visible.filter((r) => r.latitude !== null && r.longitude !== null).length,
    [visible],
  );

  const handleGeocodeMissing = async () => {
    setGeocoding(true);
    try {
      const res = await fetch('/api/restaurants/geocode-missing', { method: 'POST' });
      const body = (await res.json().catch(() => ({}))) as { updated?: number; error?: string };
      if (!res.ok) {
        toast(body.error ?? 'Locaties opzoeken mislukt', 'error');
      } else {
        await reload();
        toast(
          body.updated
            ? `${body.updated} ${body.updated === 1 ? 'locatie' : 'locaties'} op de kaart gezet!`
            : 'Geen nieuwe locaties gevonden',
        );
      }
    } catch {
      toast('Geen verbinding', 'error');
    } finally {
      setGeocoding(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const chipClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? 'bg-pink-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
    }`;

  return (
    <div className="min-h-screen bg-pink-50/40 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-5">
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pink-100 text-xl">
              🍷
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-pink-950 truncate">Restaurants</h1>
              <p className="text-xs text-pink-800/70 truncate">
                Verlanglijst, scores &amp; gerechten van {names.person1} &amp; {names.person2}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setDraftNames(names);
                setEditingNames((v) => !v);
              }}
            >
              ✏️ Namen
            </Button>
            <Button
              size="sm"
              onClick={() => setFormOpen(true)}
              className="bg-pink-600 hover:bg-pink-700 active:bg-pink-800"
            >
              + Restaurant
            </Button>
          </div>
        </header>

        {editingNames && (
          <Card className="border-pink-200 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">Namen voor scores &amp; gerechten</h2>
              <button
                type="button"
                onClick={() => setEditingNames(false)}
                className="text-xs text-gray-500 hover:text-gray-700"
              >
                Sluiten
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-gray-600">Persoon 1</span>
                <input
                  type="text"
                  value={draftNames.person1}
                  onChange={(e) => setDraftNames((p) => ({ ...p, person1: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-gray-600">Persoon 2</span>
                <input
                  type="text"
                  value={draftNames.person2}
                  onChange={(e) => setDraftNames((p) => ({ ...p, person2: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900 focus:border-pink-500 focus:outline-none"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditingNames(false)}>
                Annuleren
              </Button>
              <Button
                size="sm"
                className="bg-pink-600 hover:bg-pink-700 active:bg-pink-800"
                onClick={() => {
                  setNames(saveRestaurantNames(draftNames));
                  setEditingNames(false);
                  toast('Namen opgeslagen');
                }}
              >
                Opslaan
              </Button>
            </div>
          </Card>
        )}

        {loadError && (
          <Card>
            <p className="text-sm text-red-700">
              Restaurants laden mislukt. Is de databasemigratie <code>032_restaurants.sql</code> al uitgevoerd?
            </p>
          </Card>
        )}

        {restaurants.length > 0 && (
          <div className="space-y-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Zoek op restaurant, stad, keuken of gerecht…"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-pink-500"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {STATUS_FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setStatusFilter(f.value)}
                    className={chipClass(statusFilter === f.value)}
                  >
                    {f.label} ({counts[f.value]})
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-xl border border-gray-200 bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`rounded-lg px-3 py-1.5 transition-colors ${
                    viewMode === 'list' ? 'bg-pink-600 text-white' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  📋 Lijst
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`rounded-lg px-3 py-1.5 transition-colors ${
                    viewMode === 'map' ? 'bg-pink-600 text-white' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  🗺️ Kaart
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
              <label className="flex items-center gap-1.5">
                Sorteren:
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as RestaurantSort)}
                  className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-gray-900"
                >
                  <option value="score_desc">Hoogste score eerst</option>
                  <option value="visited_desc">Laatst bezocht eerst</option>
                  <option value="newest">Nieuwst toegevoegd</option>
                  <option value="name_asc">Naam (A–Z)</option>
                </select>
              </label>

              {cuisines.length > 0 && (
                <label className="flex items-center gap-1.5">
                  Keuken:
                  <select
                    value={cuisineFilter}
                    onChange={(e) => setCuisineFilter(e.target.value)}
                    className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-gray-900"
                  >
                    <option value="all">Alle keukens</option>
                    {cuisines.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
        )}

        {restaurants.length === 0 && !loadError ? (
          <Card className="py-10 text-center space-y-3">
            <p className="text-3xl">🍷</p>
            <div className="space-y-1">
              <p className="font-semibold text-gray-900">Nog geen restaurants op jullie lijst</p>
              <p className="text-sm text-gray-500">
                Voeg adressen toe die jullie willen uitproberen of log een bezoek met jullie scores en gerechtfoto&apos;s.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setFormOpen(true)}
              className="bg-pink-600 hover:bg-pink-700 active:bg-pink-800"
            >
              + Eerste restaurant toevoegen
            </Button>
          </Card>
        ) : visible.length === 0 ? (
          <Card className="py-8 text-center">
            <p className="text-sm text-gray-500">Geen restaurants gevonden met deze filters.</p>
          </Card>
        ) : viewMode === 'map' ? (
          <div className="space-y-3">
            {missingCoordsCount > 0 && (
              <Card className="border-pink-200 bg-white p-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-gray-700">
                  📍 <strong>{missingCoordsCount}</strong>{' '}
                  {missingCoordsCount === 1 ? 'restaurant heeft' : 'restaurants hebben'} nog geen GPS-locatie op de kaart.
                </p>
                <Button
                  size="sm"
                  loading={geocoding}
                  onClick={() => void handleGeocodeMissing()}
                  className="bg-pink-600 hover:bg-pink-700 text-xs"
                >
                  Locaties opzoeken
                </Button>
              </Card>
            )}
            <RestaurantsMap restaurants={visible} names={names} />
            <p className="text-[11px] text-gray-500 text-center">
              {mappedVisibleCount} van {visible.length} gefilterde restaurants zichtbaar op de kaart (op basis van naam &amp; stad via OpenStreetMap).
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((r) => {
              const avg = averageScore(r.score_person_1, r.score_person_2);
              const photo = latestPhotoUrl(r);
              const lastDate = lastVisitDate(r);
              const dishCount = totalDishCount(r);
              const price = priceRangeLabel(r.price_range);
              const priceTip = priceRangeHint(r.price_range);

              return (
                <Link key={r.id} href={`/restaurants/${r.id}`} className="block group">
                  <Card className="hover:border-pink-300 transition-colors p-3.5">
                    <div className="flex items-start gap-3.5">
                      {photo ? (
                        <div className="h-20 w-20 shrink-0 rounded-xl overflow-hidden border border-gray-200 bg-gray-100">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={photo} alt={r.name} className="h-full w-full object-cover" />
                        </div>
                      ) : (
                        <div className="h-20 w-20 shrink-0 rounded-xl bg-pink-50 border border-pink-100 flex items-center justify-center text-2xl">
                          {r.status === 'visited' ? '🍽️' : '✨'}
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h2 className="font-bold text-gray-900 group-hover:text-pink-800 truncate">
                              {r.name}
                            </h2>
                            <p className="text-xs text-gray-500 truncate">
                              {[r.city, r.cuisine].filter(Boolean).join(' · ')}
                              {price && (
                                <>
                                  {r.city || r.cuisine ? ' · ' : ''}
                                  <span
                                    title={priceTip ?? undefined}
                                    className="cursor-help underline decoration-dotted decoration-gray-300 underline-offset-2"
                                  >
                                    {price}
                                  </span>
                                </>
                              )}
                              {!r.city && !r.cuisine && !price ? 'Geen details' : null}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                r.status === 'visited'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {r.status === 'visited' ? 'Bezocht' : 'Wil bezoeken'}
                            </span>
                            {avg !== null && (
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full tabular-nums ${scoreBadgeTone(avg)}`}>
                                ★ {formatScore(avg)}
                              </span>
                            )}
                          </div>
                        </div>

                        {(r.score_person_1 !== null || r.score_person_2 !== null) && (
                          <p className="text-xs text-gray-600 tabular-nums">
                            {names.person1}: <strong>{formatScore(r.score_person_1)}</strong> · {names.person2}:{' '}
                            <strong>{formatScore(r.score_person_2)}</strong>
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-gray-400">
                          {r.visits.length > 0 && (
                            <span>
                              {r.visits.length} {r.visits.length === 1 ? 'bezoek' : 'bezoeken'}
                              {dishCount > 0 ? ` · ${dishCount} ${dishCount === 1 ? 'gerecht' : 'gerechten'}` : ''}
                            </span>
                          )}
                          {lastDate && <span>Laatst: {formatLongDate(lastDate)}</span>}
                          {r.notes && <span className="truncate max-w-xs text-gray-500">“{r.notes}”</span>}
                        </div>
                      </div>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {formOpen && (
        <RestaurantFormDialog
          cuisineSuggestions={cuisines}
          names={names}
          onClose={() => setFormOpen(false)}
          onSave={async (input) => {
            const res = await createRestaurant(input);
            if (!res.error) toast('Restaurant toegevoegd');
            return res.error;
          }}
        />
      )}
    </div>
  );
}
