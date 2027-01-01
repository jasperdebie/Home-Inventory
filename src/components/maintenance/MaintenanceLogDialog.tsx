'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  addMonths,
  formatLongDate,
  isMaintenanceDocumentUrl,
  maintenanceFileExtension,
  todayKey,
  type MaintenanceInvoiceRef,
  type MaintenanceItem,
} from '@/lib/maintenance/shared';
import type { MaintenanceLogInput } from '@/lib/maintenance/validate';
import { uploadMaintenancePhoto } from '@/lib/maintenance/client';

interface Props {
  item: MaintenanceItem;
  invoices: MaintenanceInvoiceRef[];
  onClose: () => void;
  onSave: (input: MaintenanceLogInput) => Promise<string | null>;
}

export function MaintenanceLogDialog({ item, invoices, onClose, onSave }: Props) {
  const [doneDate, setDoneDate] = useState(todayKey());
  const [provider, setProvider] = useState(item.provider ?? '');
  const [cost, setCost] = useState(item.estimated_cost_eur != null ? String(item.estimated_cost_eur) : '');
  const [invoiceId, setInvoiceId] = useState('');
  const [notes, setNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const previewNextDue = doneDate ? addMonths(doneDate, item.interval_months) : null;

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    const res = await uploadMaintenancePhoto(file);
    setUploading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setPhotoUrl(res.url ?? null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    let costNum: number | null = null;
    if (cost.trim()) {
      const n = Number(cost.trim().replace(',', '.'));
      if (!Number.isFinite(n) || n < 0) {
        setError('Ongeldige kostprijs');
        return;
      }
      costNum = Math.round(n * 100) / 100;
    }

    setError(null);
    setSaving(true);
    const err = await onSave({
      done_date: doneDate,
      provider: provider.trim() || null,
      cost_eur: costNum,
      invoice_id: invoiceId || null,
      photo_url: photoUrl,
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
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-gray-900 truncate">✓ Onderhoud uitgevoerd</h2>
              <p className="text-xs text-gray-500 truncate">{item.title}</p>
            </div>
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
              <span className="text-xs font-semibold text-gray-700">Uitgevoerd op *</span>
              <input
                type="date"
                value={doneDate}
                onChange={(e) => setDoneDate(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Kostprijs (€)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="bv. 165.00"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              />
            </label>
          </div>

          {previewNextDue && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
              📅 Volgende geplande datum schuift automatisch op naar <strong>{formatLongDate(previewNextDue)}</strong>.
            </p>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Uitgevoerd door (vakman / zelf)</span>
            <input
              type="text"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              placeholder="bv. Zelf gedaan, Sanitair De Smet…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
            />
          </label>

          {invoices.length > 0 && (
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Koppel aan factuur (optioneel)</span>
              <select
                value={invoiceId}
                onChange={(e) => setInvoiceId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              >
                <option value="">Geen factuur gekoppeld</option>
                {invoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    🧾 {inv.title}
                    {inv.store ? ` (${inv.store})` : ''} · {inv.purchase_date}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Opmerking</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="bv. Alles in orde, nieuw expansievat volgende keer nakijken…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
            />
          </label>

          <div className="flex items-center gap-3">
            {photoUrl && !isMaintenanceDocumentUrl(photoUrl) && (
              <div className="h-14 w-14 rounded-lg overflow-hidden border border-gray-200 shrink-0 bg-gray-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoUrl} alt="Onderhoud foto" className="h-full w-full object-cover" />
              </div>
            )}
            {photoUrl && isMaintenanceDocumentUrl(photoUrl) && (
              <a
                href={photoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-14 shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-100"
              >
                📎 {maintenanceFileExtension(photoUrl).toUpperCase()}
              </a>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100">
                <span>{uploading ? '⏳ Uploaden…' : photoUrl ? '📎 Ander bestand' : '📎 Foto of bestand (attest, factuur…)'}</span>
                <input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                  disabled={uploading}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handlePhotoUpload(f);
                  }}
                />
              </label>
              {photoUrl && !uploading && (
                <button
                  type="button"
                  onClick={() => setPhotoUrl(null)}
                  className="text-xs text-red-600 hover:underline"
                >
                  Wissen
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving || uploading}>
              Annuleren
            </Button>
            <Button
              type="submit"
              loading={saving}
              disabled={uploading}
              className="bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800"
            >
              Beurt opslaan
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
