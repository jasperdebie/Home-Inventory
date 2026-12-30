'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  MAX_VOUCHER_FILES,
  type Voucher,
  type VoucherFile,
  type VoucherOwner,
  type VoucherStatus,
} from '@/lib/vouchers/shared';
import type { VoucherInput } from '@/lib/vouchers/validate';
import { uploadVoucherFile } from '@/lib/vouchers/client';

interface Props {
  initial?: Voucher;
  onClose: () => void;
  onSave: (input: VoucherInput) => Promise<string | null>;
}

export function VoucherFormDialog({ initial, onClose, onSave }: Props) {
  const [store, setStore] = useState(initial?.store ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [initialAmount, setInitialAmount] = useState(
    initial?.initial_amount_eur != null ? String(initial.initial_amount_eur) : '',
  );
  const [remainingAmount, setRemainingAmount] = useState(
    initial?.remaining_amount_eur != null ? String(initial.remaining_amount_eur) : '',
  );
  const [code, setCode] = useState(initial?.code ?? '');
  const [pin, setPin] = useState(initial?.pin ?? '');
  const [owner, setOwner] = useState<VoucherOwner>(initial?.owner ?? 'shared');
  const [receivedFrom, setReceivedFrom] = useState(initial?.received_from ?? '');
  const [receivedDate, setReceivedDate] = useState(initial?.received_date ?? '');
  const [expiresAt, setExpiresAt] = useState(initial?.expires_at ?? '');
  const [status, setStatus] = useState<VoucherStatus>(initial?.status ?? 'active');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [files, setFiles] = useState<VoucherFile[]>(initial?.files ?? []);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (files.length >= MAX_VOUCHER_FILES) {
      setError(`Maximaal ${MAX_VOUCHER_FILES} bijlagen per kadobon`);
      return;
    }
    setError(null);
    setUploading(true);
    const res = await uploadVoucherFile(file);
    setUploading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.file) setFiles((prev) => [...prev, res.file!]);
  };

  const parseMoney = (raw: string, label: string): number | null | 'invalid' => {
    if (!raw.trim()) return null;
    const n = Number(raw.trim().replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) {
      setError(`Ongeldig ${label}`);
      return 'invalid';
    }
    return Math.round(n * 100) / 100;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    if (!store.trim()) {
      setError('Vul de winkel of zaak in');
      return;
    }
    const initVal = parseMoney(initialAmount, 'beginbedrag');
    if (initVal === 'invalid') return;
    const remVal = remainingAmount.trim() ? parseMoney(remainingAmount, 'restbedrag') : initVal;
    if (remVal === 'invalid') return;

    setError(null);
    setSaving(true);
    const err = await onSave({
      store: store.trim(),
      title: title.trim() || null,
      initial_amount_eur: initVal,
      remaining_amount_eur: remVal,
      code: code.trim() || null,
      pin: pin.trim() || null,
      owner,
      received_from: receivedFrom.trim() || null,
      received_date: receivedDate || null,
      expires_at: expiresAt || null,
      status,
      notes: notes.trim() || null,
      files,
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
              {initial ? 'Kadobon bewerken' : 'Nieuwe kadobon'}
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
              <span className="text-xs font-semibold text-gray-700">Winkel / zaak *</span>
              <input
                type="text"
                value={store}
                onChange={(e) => setStore(e.target.value)}
                placeholder="bv. Bol.com, Bongo, Wellness…"
                autoFocus
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-yellow-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Omschrijving (optioneel)</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="bv. Kerstcadeau, Diner voor 2…"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-yellow-600 focus:outline-none"
              />
            </label>
          </div>

          {/* Bedragen */}
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Waarde (€)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={initialAmount}
                onChange={(e) => {
                  const val = e.target.value;
                  setInitialAmount(val);
                  if (!initial) setRemainingAmount(val);
                }}
                placeholder="bv. 50.00"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-yellow-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Restbedrag (€)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={remainingAmount}
                onChange={(e) => setRemainingAmount(e.target.value)}
                placeholder="bv. 50.00"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-yellow-600 focus:outline-none"
              />
            </label>
          </div>

          {/* Voor wie */}
          <div className="space-y-1">
            <span className="text-xs font-semibold text-gray-700">Voor wie?</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'shared', label: '🤝 Gedeeld' },
                  { value: 'person_1', label: 'Jasper' },
                  { value: 'person_2', label: 'Marjolein' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setOwner(opt.value)}
                  className={`rounded-xl border py-2 text-xs font-semibold transition-colors ${
                    owner === opt.value
                      ? 'border-yellow-600 bg-yellow-50 text-yellow-950'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Vervaldatum + van wie */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">📅 Vervaldatum (melding 30d vooraf)</span>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-yellow-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Van wie gekregen?</span>
              <input
                type="text"
                value={receivedFrom}
                onChange={(e) => setReceivedFrom(e.target.value)}
                placeholder="bv. Mama, Werk, Vrienden…"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-yellow-600 focus:outline-none"
              />
            </label>
          </div>

          {/* Boncode + PIN */}
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Boncode / kaartnummer</span>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="bv. 6064-1234-5678"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono text-gray-900 focus:border-yellow-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">PIN / code</span>
              <input
                type="text"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="bv. 4321"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono text-gray-900 focus:border-yellow-600 focus:outline-none"
              />
            </label>
          </div>

          {/* Status & ontvangstdatum */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as VoucherStatus)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-yellow-600 focus:outline-none"
              >
                <option value="active">🟢 Actief (nog bruikbaar)</option>
                <option value="used">✅ Opgebruikt</option>
                <option value="expired">⌛ Verlopen</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Gekregen op (optioneel)</span>
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-yellow-600 focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Notitie (bv. waar ligt de papieren bon?)</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="bv. Ligt in de keukenlade, enkel geldig in de winkel…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-yellow-600 focus:outline-none"
            />
          </label>

          {/* Bijlagen (foto / PDF in Google Drive) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-700">Foto / PDF van de bon (QR-code, barcode…)</span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100">
                <span>{uploading ? '⏳ Uploaden…' : '📎 Foto / PDF'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  disabled={uploading || files.length >= MAX_VOUCHER_FILES}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleFileUpload(f);
                  }}
                />
              </label>
            </div>

            {files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {files.map((f, idx) => (
                  <div
                    key={f.url}
                    className="relative rounded-xl border border-gray-200 bg-gray-50 p-1.5 flex items-center gap-2"
                  >
                    {f.kind === 'pdf' ? (
                      <span className="px-2 py-1 text-xs font-semibold text-red-700">📄 PDF #{idx + 1}</span>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={f.url} alt="Kadobon" className="h-14 w-14 rounded-lg object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-xs text-red-600 hover:underline px-1"
                      title="Verwijderen"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving || uploading}>
              Annuleren
            </Button>
            <Button
              type="submit"
              loading={saving}
              disabled={uploading}
              className="bg-yellow-600 hover:bg-yellow-700 active:bg-yellow-800"
            >
              Opslaan
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
