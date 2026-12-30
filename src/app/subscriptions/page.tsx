'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useSubscriptions } from '@/lib/hooks/useSubscriptions';
import { SubscriptionFormDialog } from '@/components/subscriptions/SubscriptionFormDialog';
import {
  readSubscriptionNames,
  saveSubscriptionNames,
  type SubscriptionNames,
} from '@/lib/subscriptions/client';
import {
  advanceRenewalDate,
  billingCycleMeta,
  categoryMeta,
  computeCostTotals,
  formatEuro,
  isRenewalAlert,
  matchesSubscriptionSearch,
  monthlyAmount,
  renewalAlertInfo,
  sortSubscriptions,
  splitCount,
  SUBSCRIPTION_CATEGORIES,
  todayKey,
  yearlyAmount,
  type RenewalAlertLevel,
  type Subscription,
  type SubscriptionCategory,
  type SubscriptionOwner,
  type SubscriptionSort,
} from '@/lib/subscriptions/shared';

type StatusTab = 'active' | 'alerts' | 'archived' | 'all';
type OwnerFilter = 'all' | SubscriptionOwner;

function alertBadgeClass(level: RenewalAlertLevel): string {
  if (level === 'overdue') return 'bg-red-100 text-red-800 border-red-200';
  if (level === 'urgent') return 'bg-orange-100 text-orange-800 border-orange-200';
  if (level === 'soon') return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-gray-100 text-gray-600 border-gray-200';
}

function ownerLabel(sub: Pick<Subscription, 'owner' | 'shared_with'>, names: SubscriptionNames): string {
  const base =
    sub.owner === 'shared' ? '🤝 Gedeeld' : sub.owner === 'person_1' ? names.person1 : names.person2;
  const third = sub.shared_with?.trim();
  if (!third) return base;
  const parts = splitCount(sub);
  return `${base} + ${third} (÷${parts})`;
}

export default function SubscriptionsPage() {
  const { subscriptions, loading, loadError, createSubscription, updateSubscription, deleteSubscription } =
    useSubscriptions();
  const { toast } = useToast();

  const [names, setNames] = useState<SubscriptionNames>(readSubscriptionNames);
  const [editingNames, setEditingNames] = useState(false);
  const [draftNames, setDraftNames] = useState<SubscriptionNames>(names);
  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; sub: Subscription } | null>(null);
  const [statusTab, setStatusTab] = useState<StatusTab>('active');
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SubscriptionCategory>('all');
  const [sort, setSort] = useState<SubscriptionSort>('cost_desc');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const today = todayKey();
  const totals = useMemo(() => computeCostTotals(subscriptions), [subscriptions]);

  const renewalAlerts = useMemo(() => {
    return subscriptions
      .map((sub) => ({ sub, alert: renewalAlertInfo(sub, today) }))
      .filter((item) => isRenewalAlert(item.alert.level))
      .sort((a, b) => (a.alert.daysUntilCancelBy ?? 999) - (b.alert.daysUntilCancelBy ?? 999));
  }, [subscriptions, today]);

  const tabCounts = useMemo(() => {
    let active = 0;
    let archived = 0;
    for (const s of subscriptions) {
      if (s.status === 'active') active++;
      else archived++;
    }
    return {
      active,
      alerts: renewalAlerts.length,
      archived,
      all: subscriptions.length,
    };
  }, [subscriptions, renewalAlerts.length]);

  const visible = useMemo(() => {
    const filtered = subscriptions.filter((sub) => {
      if (statusTab === 'active' && sub.status !== 'active') return false;
      if (statusTab === 'archived' && sub.status === 'active') return false;
      if (statusTab === 'alerts' && !isRenewalAlert(renewalAlertInfo(sub, today).level)) return false;
      if (ownerFilter !== 'all' && sub.owner !== ownerFilter) return false;
      if (categoryFilter !== 'all' && sub.category !== categoryFilter) return false;
      return matchesSubscriptionSearch(sub, query);
    });
    return sortSubscriptions(filtered, sort, today);
  }, [subscriptions, statusTab, ownerFilter, categoryFilter, query, sort, today]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const handleTogglePause = async (sub: Subscription) => {
    setBusyId(sub.id);
    const nextStatus = sub.status === 'active' ? 'paused' : 'active';
    const err = await updateSubscription(sub.id, { status: nextStatus });
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast(nextStatus === 'active' ? `"${sub.name}" hervat` : `"${sub.name}" gepauzeerd`);
  };

  const handleAdvanceRenewal = async (sub: Subscription) => {
    if (!sub.renewal_date) return;
    const nextDate = advanceRenewalDate(sub.renewal_date, sub.billing_cycle, today);
    setBusyId(sub.id);
    const err = await updateSubscription(sub.id, { renewal_date: nextDate });
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast(`Verlengdatum opgeschoven naar ${nextDate}`);
  };

  const handleDelete = async (sub: Subscription) => {
    if (!window.confirm(`"${sub.name}" definitief verwijderen? (Tip: je kan het ook op "Opgezegd" zetten om te bewaren in het archief.)`)) {
      return;
    }
    setBusyId(sub.id);
    const err = await deleteSubscription(sub.id);
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast('Abonnement verwijderd');
  };

  const chipClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? 'bg-lime-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
    }`;

  return (
    <div className="min-h-screen bg-lime-50/40 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-5">
        {/* Header */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lime-100 text-xl">
              💳
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-lime-950 truncate">Abonnementen</h1>
              <p className="text-xs text-lime-800/75 truncate">
                Vaste kosten, verdeling &amp; 30-dagen verlengingswaarschuwingen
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
              onClick={() => setDialog({ mode: 'create' })}
              className="bg-lime-600 hover:bg-lime-700 active:bg-lime-800"
            >
              + Abonnement
            </Button>
          </div>
        </header>

        {/* Namen aanpassen */}
        {editingNames && (
          <Card className="border-lime-200 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">Namen voor kostenverdeling</h2>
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
                  className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-gray-600">Persoon 2</span>
                <input
                  type="text"
                  value={draftNames.person2}
                  onChange={(e) => setDraftNames((p) => ({ ...p, person2: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditingNames(false)}>
                Annuleren
              </Button>
              <Button
                size="sm"
                className="bg-lime-600 hover:bg-lime-700 active:bg-lime-800"
                onClick={() => {
                  setNames(saveSubscriptionNames(draftNames));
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
              Abonnementen laden mislukt. Is de databasemigratie <code>034_subscriptions.sql</code> al uitgevoerd?
            </p>
          </Card>
        )}

        {/* 30-dagen verlengingswaarschuwingen */}
        {renewalAlerts.length > 0 && (
          <Card className="border-amber-300 bg-amber-50/80 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-amber-950">
                🔔 Binnenkort verlenging / opzegtermijn ({renewalAlerts.length})
              </h2>
              <span className="text-xs text-amber-800">Tijd om te vergelijken of op te zeggen</span>
            </div>
            <div className="space-y-2">
              {renewalAlerts.map(({ sub, alert }) => {
                const cat = categoryMeta(sub.category);
                return (
                  <div
                    key={sub.id}
                    className="rounded-xl bg-white border border-amber-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900">
                        {cat.icon} {sub.name}
                        {sub.provider ? <span className="font-normal text-gray-500"> · {sub.provider}</span> : null}
                      </p>
                      <p className="text-xs text-amber-900 font-medium">{alert.label}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {sub.manage_url && (
                        <a
                          href={sub.manage_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-gray-300 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                        >
                          🔗 Klantenzone
                        </a>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === sub.id}
                        onClick={() => void handleAdvanceRenewal(sub)}
                        title="Schuif verlengdatum door naar volgende periode"
                      >
                        ↻ Verlengd
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* Totalen & verdeling */}
        {totals.activeCount > 0 && (
          <Card className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-lime-50 border border-lime-200 p-3.5">
                <p className="text-xs font-semibold text-lime-800">
                  {totals.thirdPartyMonthly > 0 ? 'Jullie kosten per maand' : 'Totaal per maand'}
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-lime-950 tabular-nums mt-0.5">
                  {formatEuro(totals.householdMonthly)}
                </p>
                <p className="text-[11px] text-lime-700 mt-0.5">
                  {totals.activeCount} actieve {totals.activeCount === 1 ? 'kost' : 'kosten'}
                  {totals.thirdPartyMonthly > 0 ? ` · totaal incl. 3e: ${formatEuro(totals.totalMonthly)}` : ''}
                </p>
              </div>
              <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
                <p className="text-xs font-semibold text-gray-600">
                  {totals.thirdPartyYearly > 0 ? 'Jullie kosten per jaar' : 'Totaal per jaar'}
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-gray-900 tabular-nums mt-0.5">
                  {formatEuro(totals.householdYearly)}
                </p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {totals.thirdPartyYearly > 0
                    ? `Totaal incl. 3e: ${formatEuro(totals.totalYearly)}`
                    : 'Alle cycli omgerekend'}
                </p>
              </div>
            </div>

            {/* Verdeling per persoon */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-gray-200 p-2.5">
                <p className="text-[11px] text-gray-500">🤝 Gedeeld</p>
                <p className="text-sm font-bold text-gray-900 tabular-nums mt-0.5">
                  {formatEuro(totals.sharedMonthly)}
                  <span className="text-[10px] font-normal text-gray-400">/mnd</span>
                </p>
                <p className="text-[10px] text-gray-400 tabular-nums">{formatEuro(totals.sharedYearly, 0)}/jr</p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-2.5">
                <p className="text-[11px] text-sky-800 truncate">{names.person1} (aandeel)</p>
                <p className="text-sm font-bold text-sky-950 tabular-nums mt-0.5">
                  {formatEuro(totals.person1ShareMonthly)}
                  <span className="text-[10px] font-normal text-sky-700/70">/mnd</span>
                </p>
                <p className="text-[10px] text-sky-700/70 tabular-nums">
                  eigen {formatEuro(totals.person1DirectMonthly)} + gedeeld
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-2.5">
                <p className="text-[11px] text-rose-800 truncate">{names.person2} (aandeel)</p>
                <p className="text-sm font-bold text-rose-950 tabular-nums mt-0.5">
                  {formatEuro(totals.person2ShareMonthly)}
                  <span className="text-[10px] font-normal text-rose-700/70">/mnd</span>
                </p>
                <p className="text-[10px] text-rose-700/70 tabular-nums">
                  eigen {formatEuro(totals.person2DirectMonthly)} + gedeeld
                </p>
              </div>
            </div>

            {totals.thirdPartyShares.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-amber-950">
                <span className="font-semibold">👥 Gedeeld met derden:</span>
                {totals.thirdPartyShares.map((tp) => (
                  <span key={tp.name} className="tabular-nums">
                    <strong>{tp.name}</strong>: {formatEuro(tp.monthly)}/mnd ({formatEuro(tp.yearly, 0)}/jr)
                  </span>
                ))}
              </div>
            )}

            {/* Verdeling per categorie */}
            {totals.byCategory.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-xs font-semibold text-gray-500">Verdeling per categorie (/maand)</p>
                <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-gray-100">
                  {totals.byCategory.map((c) => {
                    const meta = categoryMeta(c.category);
                    const pct = totals.totalMonthly > 0 ? (c.monthly / totals.totalMonthly) * 100 : 0;
                    return (
                      <div
                        key={c.category}
                        className={`${meta.bar} h-full`}
                        style={{ width: `${pct}%` }}
                        title={`${meta.label}: ${formatEuro(c.monthly)}/mnd (${Math.round(pct)}%)`}
                      />
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-600">
                  {totals.byCategory.map((c) => {
                    const meta = categoryMeta(c.category);
                    return (
                      <span key={c.category} className="inline-flex items-center gap-1 tabular-nums">
                        <span className={`w-2 h-2 rounded-full ${meta.bar}`} />
                        {meta.label}: <strong>{formatEuro(c.monthly)}</strong>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>
        )}

        {/* Zoek- & filterbalk */}
        {subscriptions.length > 0 && (
          <div className="space-y-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Zoek op naam, aanbieder, categorie of notitie…"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-lime-500"
            />
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'active', label: `Actief (${tabCounts.active})` },
                  { id: 'alerts', label: `🔔 Verlengt binnenkort (${tabCounts.alerts})` },
                  { id: 'archived', label: `Archief (${tabCounts.archived})` },
                  { id: 'all', label: `Alles (${tabCounts.all})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusTab(tab.id)}
                  className={chipClass(statusTab === tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
              <label className="flex items-center gap-1.5">
                Wie:
                <select
                  value={ownerFilter}
                  onChange={(e) => setOwnerFilter(e.target.value as OwnerFilter)}
                  className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-gray-900"
                >
                  <option value="all">Iedereen</option>
                  <option value="shared">🤝 Gedeeld</option>
                  <option value="person_1">{names.person1}</option>
                  <option value="person_2">{names.person2}</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                Categorie:
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'all' | SubscriptionCategory)}
                  className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-gray-900"
                >
                  <option value="all">Alle categorieën</option>
                  {SUBSCRIPTION_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.icon} {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                Sorteren:
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SubscriptionSort)}
                  className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-gray-900"
                >
                  <option value="cost_desc">Duurste eerst</option>
                  <option value="renewal_asc">Eerstvolgende verlenging</option>
                  <option value="name_asc">Naam (A–Z)</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {/* Lijst */}
        {subscriptions.length === 0 && !loadError ? (
          <Card className="py-10 text-center space-y-3">
            <p className="text-3xl">💳</p>
            <div className="space-y-1">
              <p className="font-semibold text-gray-900">Nog geen abonnementen of vaste kosten</p>
              <p className="text-sm text-gray-500">
                Voeg je internet, gsm, streaming, verzekeringen, sport of energievoorschot toe voor een direct maand- en jaartotaal.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setDialog({ mode: 'create' })}
              className="bg-lime-600 hover:bg-lime-700 active:bg-lime-800"
            >
              + Eerste abonnement toevoegen
            </Button>
          </Card>
        ) : visible.length === 0 ? (
          <Card className="py-8 text-center">
            <p className="text-sm text-gray-500">Geen abonnementen gevonden met deze filters.</p>
          </Card>
        ) : (
          <div className="space-y-3">
            {visible.map((sub) => {
              const cat = categoryMeta(sub.category);
              const cycle = billingCycleMeta(sub.billing_cycle);
              const alert = renewalAlertInfo(sub, today);
              const isArchived = sub.status !== 'active';
              const monthly = monthlyAmount(sub);
              const yearly = yearlyAmount(sub);

              return (
                <Card
                  key={sub.id}
                  className={`p-3.5 space-y-2.5 ${isArchived ? 'opacity-70 bg-gray-50/80' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-lg">
                        {cat.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-bold text-gray-900 truncate">{sub.name}</h3>
                          {sub.status === 'paused' && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Gepauzeerd
                            </span>
                          )}
                          {sub.status === 'cancelled' && (
                            <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-semibold text-gray-700">
                              Opgezegd
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 truncate">
                          {[sub.provider, cat.label, ownerLabel(sub, names)].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-base font-extrabold text-gray-900 tabular-nums">
                        {formatEuro(sub.amount_eur)}
                        <span className="text-xs font-normal text-gray-500">{cycle.shortLabel}</span>
                      </p>
                      <p className="text-[11px] text-gray-400 tabular-nums">
                        {sub.billing_cycle === 'monthly'
                          ? `${formatEuro(yearly)}/jaar`
                          : `${formatEuro(monthly)}/mnd · ${formatEuro(yearly)}/jaar`}
                      </p>
                    </div>
                  </div>

                  {/* Verlenging / opzegtermijn badge */}
                  {alert.level !== 'none' && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${alertBadgeClass(alert.level)}`}>
                        {isRenewalAlert(alert.level) ? '🔔 ' : '📅 '}
                        {alert.label}
                      </span>
                      {sub.notice_days > 0 && (
                        <span className="text-[11px] text-gray-400">
                          Opzegtermijn: {sub.notice_days}d{!sub.auto_renew ? ' · stopt automatisch' : ''}
                        </span>
                      )}
                    </div>
                  )}

                  {sub.notes && <p className="text-xs text-gray-600">{sub.notes}</p>}

                  {/* Snelle acties */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-gray-100">
                    {sub.manage_url && (
                      <a
                        href={sub.manage_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                      >
                        🔗 Klantenzone
                      </a>
                    )}
                    {isRenewalAlert(alert.level) && sub.renewal_date && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === sub.id}
                        onClick={() => void handleAdvanceRenewal(sub)}
                        className="text-xs py-1 px-2.5"
                      >
                        ↻ Verlengd
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === sub.id}
                      onClick={() => setDialog({ mode: 'edit', sub })}
                      className="text-xs py-1 px-2.5"
                    >
                      ✏️ Bewerken
                    </Button>
                    {sub.status !== 'cancelled' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busyId === sub.id}
                        onClick={() => void handleTogglePause(sub)}
                        className="text-xs py-1 px-2.5"
                      >
                        {sub.status === 'active' ? '⏸ Pauzeren' : '▶ Hervatten'}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === sub.id}
                      onClick={() => void handleDelete(sub)}
                      className="text-xs py-1 px-2.5 text-red-600 hover:bg-red-50 ml-auto"
                    >
                      🗑
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {dialog && (
        <SubscriptionFormDialog
          initial={dialog.mode === 'edit' ? dialog.sub : undefined}
          names={names}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            const err =
              dialog.mode === 'edit'
                ? await updateSubscription(dialog.sub.id, input)
                : await createSubscription(input);
            if (!err) toast(dialog.mode === 'edit' ? 'Abonnement bijgewerkt' : 'Abonnement toegevoegd');
            return err;
          }}
        />
      )}
    </div>
  );
}
