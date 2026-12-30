'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useVouchers } from '@/lib/hooks/useVouchers';
import { VoucherFormDialog } from '@/components/vouchers/VoucherFormDialog';
import {
  applyVoucherSpend,
  computeVoucherTotals,
  formatEuro,
  formatLongDate,
  isVoucherAlert,
  matchesVoucherSearch,
  sortVouchers,
  todayKey,
  voucherExpiryInfo,
  type Voucher,
  type VoucherExpiryLevel,
  type VoucherOwner,
  type VoucherSort,
} from '@/lib/vouchers/shared';

type StatusTab = 'active' | 'expiring' | 'archive' | 'all';
type OwnerFilter = 'all' | VoucherOwner;

function ownerLabel(owner: VoucherOwner): string {
  if (owner === 'shared') return '🤝 Gedeeld';
  if (owner === 'person_1') return 'Jasper';
  return 'Marjolein';
}

function expiryBadgeClass(level: VoucherExpiryLevel): string {
  if (level === 'overdue') return 'bg-red-100 text-red-800 border-red-200';
  if (level === 'urgent') return 'bg-orange-100 text-orange-800 border-orange-200';
  if (level === 'soon') return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-gray-100 text-gray-600 border-gray-200';
}

export default function VouchersPage() {
  const { vouchers, loading, loadError, createVoucher, updateVoucher, deleteVoucher } = useVouchers();
  const { toast } = useToast();

  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; voucher: Voucher } | null>(null);
  const [statusTab, setStatusTab] = useState<StatusTab>('active');
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>('all');
  const [sort, setSort] = useState<VoucherSort>('expiry_asc');
  const [query, setQuery] = useState('');
  const [spendingId, setSpendingId] = useState<string | null>(null);
  const [spendInput, setSpendInput] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  const today = todayKey();
  const totals = useMemo(() => computeVoucherTotals(vouchers, today), [vouchers, today]);

  const expiringAlerts = useMemo(
    () =>
      vouchers
        .map((v) => ({ voucher: v, info: voucherExpiryInfo(v, today) }))
        .filter((x) => isVoucherAlert(x.info.level))
        .sort((a, b) => (a.info.daysLeft ?? 999) - (b.info.daysLeft ?? 999)),
    [vouchers, today],
  );

  const tabCounts = useMemo(() => {
    let active = 0;
    let archive = 0;
    for (const v of vouchers) {
      if (v.status === 'active') active++;
      else archive++;
    }
    return { active, expiring: expiringAlerts.length, archive, all: vouchers.length };
  }, [vouchers, expiringAlerts.length]);

  const visible = useMemo(() => {
    const filtered = vouchers.filter((v) => {
      if (statusTab === 'active' && v.status !== 'active') return false;
      if (statusTab === 'archive' && v.status === 'active') return false;
      if (statusTab === 'expiring' && !isVoucherAlert(voucherExpiryInfo(v, today).level)) return false;
      if (ownerFilter !== 'all' && v.owner !== ownerFilter) return false;
      return matchesVoucherSearch(v, query);
    });
    return sortVouchers(filtered, sort);
  }, [vouchers, statusTab, ownerFilter, query, sort, today]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label} gekopieerd`);
    } catch {
      toast('Kopiëren niet gelukt', 'error');
    }
  };

  const handleConfirmSpend = async (v: Voucher) => {
    const amount = Number(spendInput.trim().replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) {
      toast('Vul een geldig bedrag in', 'error');
      return;
    }
    const base = v.remaining_amount_eur ?? v.initial_amount_eur ?? 0;
    const next = applyVoucherSpend(base, amount);
    setBusyId(v.id);
    const err = await updateVoucher(v.id, next);
    setBusyId(null);
    if (err) {
      toast(err, 'error');
      return;
    }
    setSpendingId(null);
    setSpendInput('');
    toast(
      next.status === 'used'
        ? `"${v.store}" volledig opgebruikt!`
        : `Restbedrag bijgewerkt naar ${formatEuro(next.remaining_amount_eur)}`,
    );
  };

  const handleMarkUsed = async (v: Voucher) => {
    setBusyId(v.id);
    const patch =
      v.status === 'active'
        ? { status: 'used' as const, remaining_amount_eur: v.remaining_amount_eur !== null ? 0 : null }
        : { status: 'active' as const };
    const err = await updateVoucher(v.id, patch);
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast(v.status === 'active' ? `"${v.store}" gemarkeerd als opgebruikt` : `"${v.store}" weer actief gezet`);
  };

  const handleDelete = async (v: Voucher) => {
    if (!window.confirm(`Kadobon "${v.store}" inclusief bijhorende foto's/PDF's definitief verwijderen?`)) return;
    setBusyId(v.id);
    const err = await deleteVoucher(v.id);
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast('Kadobon verwijderd');
  };

  const chipClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? 'bg-yellow-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
    }`;

  return (
    <div className="min-h-screen bg-yellow-50/50 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-5">
        {/* Header */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-yellow-100 text-xl">
              🎟️
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-yellow-950 truncate">Kadobonnen</h1>
              <p className="text-xs text-yellow-800/80 truncate">
                Restbedrag, codes, QR-foto&apos;s &amp; 30-dagen vervalwaarschuwingen
              </p>
            </div>
          </div>

          <Button
            size="sm"
            onClick={() => setDialog({ mode: 'create' })}
            className="bg-yellow-600 hover:bg-yellow-700 active:bg-yellow-800 shrink-0"
          >
            + Kadobon
          </Button>
        </header>

        {loadError && (
          <Card>
            <p className="text-sm text-red-700">
              Kadobonnen laden mislukt. Is de databasemigratie <code>038_vouchers.sql</code> al uitgevoerd?
            </p>
          </Card>
        )}

        {/* 30-dagen vervalwaarschuwing */}
        {expiringAlerts.length > 0 && (
          <Card className="border-amber-300 bg-amber-50/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-amber-950">
                ⏳ Vervalt binnen 30 dagen ({expiringAlerts.length})
              </h2>
              <span className="text-xs text-amber-800">Vergeet niet op tijd te gebruiken!</span>
            </div>
            <div className="space-y-1.5">
              {expiringAlerts.map(({ voucher, info }) => (
                <div
                  key={voucher.id}
                  className="rounded-xl bg-white border border-amber-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900 truncate">
                      🎟️ {voucher.store}
                      {voucher.title ? <span className="font-normal text-gray-500"> · {voucher.title}</span> : null}
                    </p>
                    <p className="text-amber-900 font-medium">{info.label}</p>
                  </div>
                  {voucher.remaining_amount_eur !== null && (
                    <span className="font-bold text-sm text-gray-900 tabular-nums shrink-0">
                      {formatEuro(voucher.remaining_amount_eur)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Totalenkaart */}
        {totals.activeCount > 0 && (
          <Card className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-yellow-800">Openstaand tegoed</p>
                <p className="text-3xl font-extrabold text-yellow-950 tabular-nums mt-0.5">
                  {formatEuro(totals.totalRemainingEur)}
                </p>
              </div>
              <span className="text-xs text-gray-500">
                {totals.activeCount} actieve {totals.activeCount === 1 ? 'kadobon' : 'kadobonnen'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-gray-200 p-2">
                <p className="text-[11px] text-gray-500">🤝 Gedeeld</p>
                <p className="text-sm font-bold text-gray-900 tabular-nums">{formatEuro(totals.sharedRemainingEur)}</p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-2">
                <p className="text-[11px] text-sky-800">Jasper</p>
                <p className="text-sm font-bold text-sky-950 tabular-nums">{formatEuro(totals.person1RemainingEur)}</p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-2">
                <p className="text-[11px] text-rose-800">Marjolein</p>
                <p className="text-sm font-bold text-rose-950 tabular-nums">{formatEuro(totals.person2RemainingEur)}</p>
              </div>
            </div>
          </Card>
        )}

        {/* Zoek- en filterbalk */}
        {vouchers.length > 0 && (
          <div className="space-y-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Zoek op winkel, omschrijving, code of van wie…"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            />
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'active', label: `Actief (${tabCounts.active})` },
                  { id: 'expiring', label: `⏳ Vervalt binnenkort (${tabCounts.expiring})` },
                  { id: 'archive', label: `Archief (${tabCounts.archive})` },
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
                Voor wie:
                <select
                  value={ownerFilter}
                  onChange={(e) => setOwnerFilter(e.target.value as OwnerFilter)}
                  className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-gray-900"
                >
                  <option value="all">Iedereen</option>
                  <option value="shared">🤝 Gedeeld</option>
                  <option value="person_1">Jasper</option>
                  <option value="person_2">Marjolein</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                Sorteren:
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as VoucherSort)}
                  className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-gray-900"
                >
                  <option value="expiry_asc">Eerst vervallend</option>
                  <option value="amount_desc">Hoogste saldo eerst</option>
                  <option value="store_asc">Winkel (A–Z)</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {/* Lijst */}
        {vouchers.length === 0 && !loadError ? (
          <Card className="py-10 text-center space-y-3">
            <p className="text-3xl">🎟️</p>
            <div className="space-y-1">
              <p className="font-semibold text-gray-900">Nog geen kadobonnen toegevoegd</p>
              <p className="text-sm text-gray-500">
                Bewaar al jullie kadobonnen met restbedrag, code en QR-foto zodat er nooit nog eentje verloopt.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setDialog({ mode: 'create' })}
              className="bg-yellow-600 hover:bg-yellow-700 active:bg-yellow-800"
            >
              + Eerste kadobon toevoegen
            </Button>
          </Card>
        ) : visible.length === 0 ? (
          <Card className="py-8 text-center">
            <p className="text-sm text-gray-500">Geen kadobonnen gevonden met deze filters.</p>
          </Card>
        ) : (
          <div className="space-y-3">
            {visible.map((v) => {
              const expiry = voucherExpiryInfo(v, today);
              const isArchived = v.status !== 'active';
              const partiallyUsed =
                v.initial_amount_eur !== null &&
                v.remaining_amount_eur !== null &&
                v.initial_amount_eur > 0 &&
                v.remaining_amount_eur < v.initial_amount_eur;
              const pctLeft =
                v.initial_amount_eur && v.remaining_amount_eur !== null
                  ? Math.min(100, Math.round((v.remaining_amount_eur / v.initial_amount_eur) * 100))
                  : 100;

              return (
                <Card
                  key={v.id}
                  className={`p-4 space-y-3 ${isArchived ? 'opacity-70 bg-gray-50/80' : ''} ${
                    expiry.level === 'overdue'
                      ? 'border-red-300'
                      : expiry.level === 'urgent' || expiry.level === 'soon'
                        ? 'border-amber-300'
                        : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-gray-900">{v.store}</h3>
                        {v.status === 'used' && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Opgebruikt
                          </span>
                        )}
                        {v.status === 'expired' && (
                          <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-semibold text-gray-700">
                            Verlopen
                          </span>
                        )}
                      </div>
                      {v.title && <p className="text-xs font-medium text-gray-700">{v.title}</p>}
                      <p className="text-xs text-gray-500">
                        {[
                          ownerLabel(v.owner),
                          v.received_from ? `Van ${v.received_from}` : null,
                          v.received_date ? formatLongDate(v.received_date) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>

                    {v.remaining_amount_eur !== null && (
                      <div className="text-right shrink-0">
                        <p className="text-lg font-extrabold text-gray-900 tabular-nums">
                          {formatEuro(v.remaining_amount_eur)}
                        </p>
                        {partiallyUsed && (
                          <p className="text-[11px] text-gray-400 tabular-nums">
                            van {formatEuro(v.initial_amount_eur)}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Restsaldo voortgangsbalkje bij deels gebruikte bon */}
                  {partiallyUsed && (
                    <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
                      <div className="h-full rounded-full bg-yellow-500" style={{ width: `${pctLeft}%` }} />
                    </div>
                  )}

                  {/* Vervaldatum badge */}
                  {expiry.level !== 'none' && (
                    <div>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${expiryBadgeClass(expiry.level)}`}
                      >
                        {isVoucherAlert(expiry.level) ? '⏳ ' : '📅 '}
                        {expiry.label}
                      </span>
                    </div>
                  )}

                  {/* Boncode & PIN met 1-klik kopieerknop */}
                  {(v.code || v.pin) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {v.code && (
                        <button
                          type="button"
                          onClick={() => void copyText('Boncode', v.code!)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-mono text-gray-800 hover:bg-gray-100"
                          title="Klik om code te kopiëren"
                        >
                          <span>📋 {v.code}</span>
                        </button>
                      )}
                      {v.pin && (
                        <button
                          type="button"
                          onClick={() => void copyText('Pincode', v.pin!)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-mono text-gray-800 hover:bg-gray-100"
                          title="Klik om pincode te kopiëren"
                        >
                          <span>🔑 PIN: {v.pin}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {v.notes && <p className="text-xs text-gray-600 whitespace-pre-wrap">{v.notes}</p>}

                  {/* Foto's / QR-codes / PDF's */}
                  {v.files.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {v.files.map((f, idx) =>
                        f.kind === 'pdf' ? (
                          <a
                            key={f.url}
                            href={f.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
                          >
                            📄 Kadobon PDF {v.files.length > 1 ? `#${idx + 1}` : ''}
                          </a>
                        ) : (
                          <button
                            key={f.url}
                            type="button"
                            onClick={() => setLightbox({ url: f.url, title: v.store })}
                            className="h-16 w-16 rounded-xl overflow-hidden border border-gray-200 bg-gray-100 cursor-zoom-in"
                            title="Klik om groot te tonen (voor aan de kassa)"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={f.url} alt={v.store} className="h-full w-full object-cover" />
                          </button>
                        ),
                      )}
                    </div>
                  )}

                  {/* Inline bedrag afboeken */}
                  {spendingId === v.id && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-yellow-50 border border-yellow-200 p-2.5">
                      <span className="text-xs font-medium text-yellow-950">Uitgegeven bedrag (€):</span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={spendInput}
                        onChange={(e) => setSpendInput(e.target.value)}
                        placeholder="bv. 25.00"
                        autoFocus
                        className="w-28 rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-sm text-gray-900"
                      />
                      <Button
                        size="sm"
                        disabled={busyId === v.id}
                        onClick={() => void handleConfirmSpend(v)}
                        className="bg-yellow-600 hover:bg-yellow-700 text-xs py-1"
                      >
                        Afboeken
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSpendingId(null);
                          setSpendInput('');
                        }}
                        className="text-xs py-1"
                      >
                        Annuleren
                      </Button>
                    </div>
                  )}

                  {/* Snelle acties */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-100">
                    {v.status === 'active' && (v.remaining_amount_eur ?? v.initial_amount_eur ?? 0) > 0 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === v.id}
                        onClick={() => {
                          setSpendingId(spendingId === v.id ? null : v.id);
                          setSpendInput('');
                        }}
                        className="text-xs py-1 px-2.5"
                      >
                        💸 Bedrag afboeken
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === v.id}
                      onClick={() => void handleMarkUsed(v)}
                      className="text-xs py-1 px-2.5"
                    >
                      {v.status === 'active' ? '✓ Opgebruikt' : '↩ Weer actief'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === v.id}
                      onClick={() => setDialog({ mode: 'edit', voucher: v })}
                      className="text-xs py-1 px-2.5"
                    >
                      ✏️ Bewerken
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === v.id}
                      onClick={() => void handleDelete(v)}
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
        <VoucherFormDialog
          initial={dialog.mode === 'edit' ? dialog.voucher : undefined}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            const err =
              dialog.mode === 'edit'
                ? await updateVoucher(dialog.voucher.id, input)
                : await createVoucher(input);
            if (!err) toast(dialog.mode === 'edit' ? 'Kadobon bijgewerkt' : 'Kadobon toegevoegd');
            return err;
          }}
        />
      )}

      {/* Fullscreen lightbox (ideaal om QR-code / barcode aan de kassa te laten scannen!) */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="max-w-3xl w-full space-y-2 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-white px-1">
              <p className="font-semibold text-sm truncate">🎟️ {lightbox.title}</p>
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
              className="max-h-[82vh] w-auto mx-auto rounded-xl object-contain bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
