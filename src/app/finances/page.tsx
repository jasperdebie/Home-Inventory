'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { buildFinanceSummary, formatEuro } from '@/lib/finances/shared';
import { categoryMeta, todayKey, type Subscription } from '@/lib/subscriptions/shared';
import { readSubscriptionNames } from '@/lib/subscriptions/client';
import type { EnergyHistorySnapshot } from '@/lib/energy/shared';
import type { MaintenanceSnapshot } from '@/lib/maintenance/shared';
import type { Voucher } from '@/lib/vouchers/shared';
import type { Restaurant } from '@/lib/restaurants/shared';

async function safeJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface RawFinanceBundle {
  subscriptions: Subscription[];
  energyHistory: EnergyHistorySnapshot | null;
  maintenance: MaintenanceSnapshot | null;
  vouchers: Voucher[];
  restaurants: Restaurant[];
}

export default function FinancesPage() {
  const [bundle, setBundle] = useState<RawFinanceBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [names] = useState(readSubscriptionNames);

  const loadAll = useCallback(async () => {
    const [subscriptions, energyHistory, maintenance, vouchers, restaurants] = await Promise.all([
      safeJson<Subscription[]>('/api/subscriptions'),
      safeJson<EnergyHistorySnapshot>('/api/energy/history'),
      safeJson<MaintenanceSnapshot>('/api/maintenance'),
      safeJson<Voucher[]>('/api/vouchers'),
      safeJson<Restaurant[]>('/api/restaurants'),
    ]);
    return {
      subscriptions: Array.isArray(subscriptions) ? subscriptions : [],
      energyHistory,
      maintenance,
      vouchers: Array.isArray(vouchers) ? vouchers : [],
      restaurants: Array.isArray(restaurants) ? restaurants : [],
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadAll().then((data) => {
      if (cancelled) return;
      setBundle(data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  const refetch = async () => {
    setRefreshing(true);
    const data = await loadAll();
    setBundle(data);
    setRefreshing(false);
  };

  const today = todayKey();
  const summary = useMemo(() => {
    if (!bundle) return null;
    return buildFinanceSummary({
      today,
      subscriptions: bundle.subscriptions,
      energyHistory: bundle.energyHistory,
      homes: Array.isArray(bundle.maintenance?.homes) ? bundle.maintenance!.homes : [],
      maintenanceItems: Array.isArray(bundle.maintenance?.items) ? bundle.maintenance!.items : [],
      houseProjects: Array.isArray(bundle.maintenance?.projects) ? bundle.maintenance!.projects : [],
      vouchers: bundle.vouchers,
      restaurants: bundle.restaurants,
    });
  }, [bundle, today]);

  if (loading || !summary) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const maxEnergyBar = Math.max(
    1,
    ...summary.energy.recentMonths.map((m) => Math.max(m.grossEur, m.netEur)),
  );

  return (
    <div className="min-h-screen bg-violet-50/40 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-5">
        {/* Header */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-xl">
              📊
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-violet-950 truncate">Huishoud-financiën</h1>
              <p className="text-xs text-violet-800/75 truncate">
                Automatisch gecombineerd uit Energie, Abonnementen, Onderhoud &amp; Kadobonnen
              </p>
            </div>
          </div>

          <Button variant="secondary" size="sm" onClick={() => void refetch()} loading={refreshing}>
            ↻ Vernieuwen
          </Button>
        </header>

        {/* Hoofdsamenvatting */}
        <Card className="space-y-4 border-violet-200">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-violet-50 border border-violet-200 p-4">
              <p className="text-xs font-semibold text-violet-800">Geschatte maandlasten (netto)</p>
              <p className="text-3xl font-extrabold text-violet-950 tabular-nums mt-1">
                {formatEuro(summary.headline.estimatedMonthlyFixedEur)}
              </p>
              <p className="text-[11px] text-violet-700 mt-1">
                Abonnementen ({formatEuro(summary.subscriptions.householdMonthly)}) + netto energie (
                {summary.energy.currentMonth ? formatEuro(summary.energy.currentMonth.netEur) : '–'})
              </p>
            </div>

            <div className="rounded-xl bg-gray-50 border border-gray-200 p-4">
              <p className="text-xs font-semibold text-gray-600">Jaaroverzicht {summary.year} (indicatie)</p>
              <p className="text-3xl font-extrabold text-gray-900 tabular-nums mt-1">
                {formatEuro(summary.headline.estimatedYearlyTotalEur, 0)}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                Vaste kosten + energie (12 mnd) + woningonderhoud {summary.year}
              </p>
            </div>
          </div>

          {/* Snelle balansstrip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-2.5">
              <p className="text-[11px] text-sky-800">{names.person1} (vaste /mnd)</p>
              <p className="text-sm font-bold text-sky-950 tabular-nums mt-0.5">
                {formatEuro(summary.subscriptions.person1Monthly)}
              </p>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-2.5">
              <p className="text-[11px] text-rose-800">{names.person2} (vaste /mnd)</p>
              <p className="text-sm font-bold text-rose-950 tabular-nums mt-0.5">
                {formatEuro(summary.subscriptions.person2Monthly)}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">
              <p className="text-[11px] text-emerald-800">🚗 CREG {summary.year}</p>
              <p className="text-sm font-bold text-emerald-900 tabular-nums mt-0.5">
                +{formatEuro(summary.energy.ytdEvReimbursedEur)}
              </p>
            </div>
            <div className="rounded-xl border border-yellow-300 bg-yellow-50/60 p-2.5">
              <p className="text-[11px] text-yellow-900">🎟️ Kadobon-tegoed</p>
              <p className="text-sm font-bold text-yellow-950 tabular-nums mt-0.5">
                {formatEuro(summary.vouchers.totalRemainingEur)}
              </p>
            </div>
          </div>
        </Card>

        {/* 1. Energie & ID.7 vergoeding */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-gray-900">⚡ Energie &amp; ID.7 CREG-vergoeding</h2>
              <p className="text-xs text-gray-500">Stroom + gas + capaciteitstarief minus werkgeververgoeding</p>
            </div>
            <Link href="/energy" className="text-xs font-semibold text-violet-700 hover:underline shrink-0">
              Open Energie →
            </Link>
          </div>

          {!summary.energy.available || !summary.energy.currentMonth ? (
            <p className="text-xs text-gray-400">
              Energiehistoriek is momenteel niet bereikbaar vanuit Home Assistant.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-gray-200 p-3">
                  <p className="text-[11px] text-gray-500">⚡ Elektriciteit ({summary.energy.currentMonth.label})</p>
                  <p className="text-base font-bold text-gray-900 tabular-nums mt-0.5">
                    {formatEuro(summary.energy.currentMonth.electricityEur)}
                  </p>
                  <p className="text-[10px] text-gray-400">
                    + {formatEuro(summary.energy.currentMonth.capacityEur)} piek
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200 p-3">
                  <p className="text-[11px] text-gray-500">🔥 Gas ({summary.energy.currentMonth.label})</p>
                  <p className="text-base font-bold text-gray-900 tabular-nums mt-0.5">
                    {formatEuro(summary.energy.currentMonth.gasEur)}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                  <p className="text-[11px] text-emerald-800">🚗 Werkgever (CREG)</p>
                  <p className="text-base font-bold text-emerald-800 tabular-nums mt-0.5">
                    −{formatEuro(summary.energy.currentMonth.evReimbursedEur)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <p className="text-[11px] text-amber-900">Netto energiekost</p>
                  <p className="text-base font-extrabold text-amber-950 tabular-nums mt-0.5">
                    {formatEuro(summary.energy.currentMonth.netEur)}
                  </p>
                  {summary.energy.avgMonthlyNetEur !== null && (
                    <p className="text-[10px] text-amber-800">
                      gem. {formatEuro(summary.energy.avgMonthlyNetEur, 0)}/mnd
                    </p>
                  )}
                </div>
              </div>

              {summary.energy.recentMonths.length > 1 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-semibold text-gray-500">Netto energiekost per maand (laatste {summary.energy.recentMonths.length} mnd)</p>
                  <div className="grid grid-cols-6 gap-2 items-end h-28 pt-4">
                    {summary.energy.recentMonths.map((m) => {
                      const pct = Math.max(8, Math.round((m.netEur / maxEnergyBar) * 100));
                      return (
                        <div key={m.monthKey} className="flex flex-col items-center h-full justify-end gap-1">
                          <span className="text-[10px] font-semibold text-gray-700 tabular-nums">
                            €{Math.round(m.netEur)}
                          </span>
                          <div
                            className="w-full max-w-[36px] rounded-t-md bg-amber-500"
                            style={{ height: `${pct}%` }}
                            title={`${m.label}: bruto ${formatEuro(m.grossEur)} − CREG ${formatEuro(m.evReimbursedEur)} = netto ${formatEuro(m.netEur)}`}
                          />
                          <span className="text-[10px] text-gray-500 capitalize truncate">{m.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </Card>

        {/* 2. Abonnementen & vaste kosten */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-gray-900">💳 Abonnementen &amp; vaste kosten</h2>
              <p className="text-xs text-gray-500">
                {summary.subscriptions.activeCount} actieve kosten · {formatEuro(summary.subscriptions.householdMonthly)}/mnd (
                {formatEuro(summary.subscriptions.householdYearly, 0)}/jr)
              </p>
            </div>
            <Link href="/subscriptions" className="text-xs font-semibold text-violet-700 hover:underline shrink-0">
              Beheren →
            </Link>
          </div>

          {summary.subscriptions.byCategory.length === 0 ? (
            <p className="text-xs text-gray-400">Nog geen actieve abonnementen toegevoegd.</p>
          ) : (
            <div className="space-y-2">
              {summary.subscriptions.byCategory.slice(0, 6).map((c) => {
                const meta = categoryMeta(c.category);
                const pct =
                  summary.subscriptions.totalMonthly > 0
                    ? Math.round((c.monthly / summary.subscriptions.totalMonthly) * 100)
                    : 0;
                return (
                  <div key={c.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-700 font-medium">
                        {meta.icon} {meta.label}
                      </span>
                      <span className="font-semibold text-gray-900 tabular-nums">
                        {formatEuro(c.monthly)}/mnd <span className="text-gray-400 font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
                      <div className={`h-full rounded-full ${meta.bar}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}

              {summary.subscriptions.thirdPartyShares.length > 0 && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  👥 Gedeeld met derden:{' '}
                  {summary.subscriptions.thirdPartyShares
                    .map((tp) => `${tp.name} (${formatEuro(tp.monthly)}/mnd)`)
                    .join(', ')}
                </p>
              )}

              {summary.subscriptions.renewalAlertCount > 0 && (
                <p className="text-xs text-amber-900 font-medium">
                  🔔 {summary.subscriptions.renewalAlertCount}{' '}
                  {summary.subscriptions.renewalAlertCount === 1 ? 'abonnement verlengt' : 'abonnementen verlengen'}{' '}
                  binnen 30 dagen.
                </p>
              )}
            </div>
          )}
        </Card>

        {/* 3. Woningonderhoud & klusjes per woning */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-gray-900">🔧 Woningonderhoud &amp; klusjes ({summary.year})</h2>
              <p className="text-xs text-gray-500">
                Uitgegeven dit jaar: <strong>{formatEuro(summary.maintenance.spentYearEur)}</strong> · Open budgetraming:{' '}
                <strong>{formatEuro(summary.maintenance.openProjectsBudgetEur)}</strong>
              </p>
            </div>
            <Link href="/maintenance" className="text-xs font-semibold text-violet-700 hover:underline shrink-0">
              Open Onderhoud →
            </Link>
          </div>

          {summary.maintenance.byHome.length === 0 ? (
            <p className="text-xs text-gray-400">Nog geen woningen of onderhoudskosten geregistreerd.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {summary.maintenance.byHome.map((h) => (
                <div key={h.homeId ?? h.homeName} className="rounded-xl border border-gray-200 p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-sm text-gray-900">🏠 {h.homeName}</p>
                    {h.dueAlertCount > 0 && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                        🔔 {h.dueAlertCount} binnenkort
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-600 tabular-nums">
                    Uitgegeven {summary.year}: <strong>{formatEuro(h.spentYearEur)}</strong>
                  </p>
                  <p className="text-xs text-gray-500 tabular-nums">
                    {h.openProjectCount} open {h.openProjectCount === 1 ? 'klusje' : 'klusjes'} · raming{' '}
                    <strong>{formatEuro(h.openBudgetEur)}</strong>
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* 4. Kadobonnen & Restaurants */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Card className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">🎟️ Kadobonnen</h2>
              <Link href="/vouchers" className="text-xs font-semibold text-violet-700 hover:underline">
                Bekijken →
              </Link>
            </div>
            <p className="text-2xl font-extrabold text-yellow-900 tabular-nums">
              {formatEuro(summary.vouchers.totalRemainingEur)}
            </p>
            <p className="text-xs text-gray-500">
              {summary.vouchers.activeCount} actief · Gedeeld {formatEuro(summary.vouchers.sharedRemainingEur)} ·{' '}
              {names.person1} {formatEuro(summary.vouchers.person1RemainingEur)} · {names.person2}{' '}
              {formatEuro(summary.vouchers.person2RemainingEur)}
            </p>
            {summary.vouchers.expiringCount > 0 && (
              <p className="text-xs font-semibold text-amber-800">
                ⏳ {summary.vouchers.expiringCount} vervalt binnen 30 dagen!
              </p>
            )}
          </Card>

          <Card className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">🍷 Uit eten ({summary.year})</h2>
              <Link href="/restaurants" className="text-xs font-semibold text-violet-700 hover:underline">
                Bekijken →
              </Link>
            </div>
            <p className="text-2xl font-extrabold text-pink-900 tabular-nums">
              {formatEuro(summary.restaurants.spentThisYearEur)}
            </p>
            <p className="text-xs text-gray-500">
              {summary.restaurants.visitsThisYear}{' '}
              {summary.restaurants.visitsThisYear === 1 ? 'bezoek' : 'bezoeken'} in {summary.year} (op basis van
              ingevulde gerechtprijzen) · {summary.restaurants.wishlistTotal} op verlanglijst
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
