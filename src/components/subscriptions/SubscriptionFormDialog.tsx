'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  BILLING_CYCLES,
  formatEuro,
  monthlyAmount,
  NOTICE_PRESETS,
  splitCount,
  SUBSCRIPTION_CATEGORIES,
  type BillingCycle,
  type Subscription,
  type SubscriptionCategory,
  type SubscriptionOwner,
  type SubscriptionStatus,
} from '@/lib/subscriptions/shared';
import type { SubscriptionInput } from '@/lib/subscriptions/validate';
import type { SubscriptionNames } from '@/lib/subscriptions/client';

interface Props {
  initial?: Subscription;
  names: SubscriptionNames;
  onClose: () => void;
  onSave: (input: SubscriptionInput) => Promise<string | null>;
}

export function SubscriptionFormDialog({ initial, names, onClose, onSave }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [provider, setProvider] = useState(initial?.provider ?? '');
  const [category, setCategory] = useState<SubscriptionCategory>(initial?.category ?? 'internet_mobile');
  const [amount, setAmount] = useState(initial ? String(initial.amount_eur) : '');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(initial?.billing_cycle ?? 'monthly');
  const [owner, setOwner] = useState<SubscriptionOwner>(initial?.owner ?? 'shared');
  const [sharedWith, setSharedWith] = useState(initial?.shared_with ?? '');
  const [status, setStatus] = useState<SubscriptionStatus>(initial?.status ?? 'active');
  const [renewalDate, setRenewalDate] = useState(initial?.renewal_date ?? '');
  const [noticeDays, setNoticeDays] = useState(String(initial?.notice_days ?? 0));
  const [autoRenew, setAutoRenew] = useState(initial?.auto_renew ?? true);
  const [manageUrl, setManageUrl] = useState(initial?.manage_url ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Vul de naam van het abonnement in');
      return;
    }
    const parsedAmount = Number(amount.trim().replace(',', '.'));
    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setError('Vul een geldig bedrag in euro in');
      return;
    }
    const parsedNotice = noticeDays.trim() === '' ? 0 : Number(noticeDays);
    if (!Number.isInteger(parsedNotice) || parsedNotice < 0 || parsedNotice > 365) {
      setError('Opzegtermijn moet tussen 0 en 365 dagen liggen');
      return;
    }

    setError(null);
    setSaving(true);
    const err = await onSave({
      name: name.trim(),
      provider: provider.trim() || null,
      category,
      amount_eur: Math.round(parsedAmount * 100) / 100,
      billing_cycle: billingCycle,
      owner,
      shared_with: sharedWith.trim() || null,
      status,
      renewal_date: renewalDate || null,
      notice_days: parsedNotice,
      auto_renew: autoRenew,
      manage_url: manageUrl.trim() || null,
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
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-gray-200 my-auto max-h-[92vh] overflow-y-auto">
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">
              {initial ? 'Abonnement bewerken' : 'Nieuw abonnement / vaste kost'}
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
              <span className="text-xs font-semibold text-gray-700">Naam *</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="bv. Internet, Autoverzekering, Netflix…"
                autoFocus
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Aanbieder / leverancier</span>
              <input
                type="text"
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder="bv. Telenet, Ethias, Energie.be…"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
              />
            </label>
          </div>

          {/* Categorie */}
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Categorie</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SubscriptionCategory)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
            >
              {SUBSCRIPTION_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.icon} {c.label}
                </option>
              ))}
            </select>
          </label>

          {/* Bedrag + cyclus */}
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Bedrag (€) *</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="bv. 59.95"
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Betaalperiode</span>
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
              >
                {BILLING_CYCLES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Verdeling */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-gray-700">Wie betaalt dit?</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'shared', label: '🤝 Gedeeld' },
                  { value: 'person_1', label: names.person1 },
                  { value: 'person_2', label: names.person2 },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setOwner(opt.value)}
                  className={`rounded-xl border py-2 text-xs font-semibold transition-colors ${
                    owner === opt.value
                      ? 'border-lime-600 bg-lime-50 text-lime-900'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-gray-600">
                Ook gedeeld met een 3e persoon? <span className="text-gray-400">(optioneel, vul naam in)</span>
              </span>
              <input
                type="text"
                value={sharedWith}
                onChange={(e) => setSharedWith(e.target.value)}
                placeholder="bv. Mama, broer, vriend…"
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
              />
            </label>
            {sharedWith.trim() && (() => {
              const parts = splitCount({ owner, shared_with: sharedWith.trim() });
              const rawNum = Number(amount.trim().replace(',', '.'));
              const perPersonM =
                Number.isFinite(rawNum) && rawNum > 0
                  ? monthlyAmount({ amount_eur: rawNum, billing_cycle: billingCycle }) / parts
                  : null;
              const who =
                owner === 'shared'
                  ? `${names.person1}, ${names.person2} & ${sharedWith.trim()}`
                  : owner === 'person_1'
                    ? `${names.person1} & ${sharedWith.trim()}`
                    : `${names.person2} & ${sharedWith.trim()}`;
              return (
                <p className="text-[11px] text-lime-800 bg-lime-50 border border-lime-200 rounded-lg px-2.5 py-1.5">
                  👥 Gedeeld door {parts}: <strong>{who}</strong>
                  {perPersonM !== null ? ` (${formatEuro(perPersonM)} p.p./mnd)` : ''}
                </p>
              );
            })()}
          </div>

          {/* Status (vooral bij bewerken, maar altijd bereikbaar) */}
          <div className="space-y-1">
            <span className="text-xs font-semibold text-gray-700">Status</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'active', label: '🟢 Actief' },
                  { value: 'paused', label: '⏸ Gepauzeerd' },
                  { value: 'cancelled', label: '✕ Opgezegd' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatus(opt.value)}
                  className={`rounded-xl border py-1.5 text-xs font-medium transition-colors ${
                    status === opt.value
                      ? 'border-lime-600 bg-lime-50 text-lime-900'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Verlengdatum & opzegtermijn */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-3">
            <p className="text-xs font-semibold text-gray-700">
              📅 Verlenging &amp; opzegwaarschuwing (30 dagen op voorhand)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-gray-600">Volgende verleng- of einddatum</span>
                <input
                  type="date"
                  value={renewalDate}
                  onChange={(e) => setRenewalDate(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-gray-600">Opzegtermijn (dagen vóór verlenging)</span>
                <input
                  type="number"
                  min="0"
                  max="365"
                  value={noticeDays}
                  onChange={(e) => setNoticeDays(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {NOTICE_PRESETS.map((p) => (
                <button
                  key={p.days}
                  type="button"
                  onClick={() => setNoticeDays(String(p.days))}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                    Number(noticeDays) === p.days
                      ? 'border-lime-600 bg-lime-100 text-lime-900'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRenew}
                onChange={(e) => setAutoRenew(e.target.checked)}
                className="rounded border-gray-300 text-lime-600 focus:ring-lime-500"
              />
              Verlengt automatisch (tenzij we tijdig opzeggen)
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Klantenzone / opzegpagina (link)</span>
            <input
              type="text"
              value={manageUrl}
              onChange={(e) => setManageUrl(e.target.value)}
              placeholder="bv. https://mijn.telenet.be"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Notitie</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="bv. Klantnummer, tariefplan, promo tot mei…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-lime-600 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              Annuleren
            </Button>
            <Button type="submit" loading={saving} className="bg-lime-600 hover:bg-lime-700 active:bg-lime-800">
              Opslaan
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
