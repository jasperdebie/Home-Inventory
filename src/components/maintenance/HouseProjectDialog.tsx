'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  MAINTENANCE_AREAS,
  MAX_PROJECT_PHOTOS,
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
  type HouseProject,
  type MaintenanceArea,
  type MaintenanceHome,
  type MaintenanceInvoiceRef,
  type MaintenancePhoto,
  type ProjectPriority,
  type ProjectStatus,
} from '@/lib/maintenance/shared';
import type { HouseProjectInput } from '@/lib/maintenance/validate';
import { uploadMaintenancePhoto } from '@/lib/maintenance/client';

interface Props {
  homes: MaintenanceHome[];
  defaultHomeId: string | null;
  initial?: HouseProject;
  invoices: MaintenanceInvoiceRef[];
  onClose: () => void;
  onSave: (input: HouseProjectInput) => Promise<string | null>;
}

export function HouseProjectDialog({ homes, defaultHomeId, initial, invoices, onClose, onSave }: Props) {
  const [homeId, setHomeId] = useState<string>(initial?.home_id ?? defaultHomeId ?? homes[0]?.id ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [area, setArea] = useState<MaintenanceArea>(initial?.area ?? 'general');
  const [status, setStatus] = useState<ProjectStatus>(initial?.status ?? 'idea');
  const [priority, setPriority] = useState<ProjectPriority>(initial?.priority ?? 'medium');
  const [estimatedCost, setEstimatedCost] = useState(
    initial?.estimated_cost_eur != null ? String(initial.estimated_cost_eur) : '',
  );
  const [actualCost, setActualCost] = useState(
    initial?.actual_cost_eur != null ? String(initial.actual_cost_eur) : '',
  );
  const [targetDate, setTargetDate] = useState(initial?.target_date ?? '');
  const [invoiceId, setInvoiceId] = useState(initial?.invoice_id ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [photos, setPhotos] = useState<MaintenancePhoto[]>(initial?.photos ?? []);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (photos.length >= MAX_PROJECT_PHOTOS) {
      setError(`Maximaal ${MAX_PROJECT_PHOTOS} foto's per klusje`);
      return;
    }
    setError(null);
    setUploading(true);
    const res = await uploadMaintenancePhoto(file);
    setUploading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.url) {
      setPhotos((prev) => [...prev, { url: res.url!, caption: '' }]);
    }
  };

  const updateCaption = (idx: number, caption: string) => {
    setPhotos((prev) => prev.map((p, i) => (i === idx ? { ...p, caption } : p)));
  };

  const removePhoto = (idx: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const parseMoney = (raw: string, label: string): number | null | 'invalid' => {
    if (!raw.trim()) return null;
    const n = Number(raw.trim().replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) {
      setError(`Ongeldige ${label}`);
      return 'invalid';
    }
    return Math.round(n * 100) / 100;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    if (!title.trim()) {
      setError('Vul een titel voor het klusje in');
      return;
    }
    const est = parseMoney(estimatedCost, 'kostenraming');
    if (est === 'invalid') return;
    const act = parseMoney(actualCost, 'werkelijke kost');
    if (act === 'invalid') return;

    setError(null);
    setSaving(true);
    const err = await onSave({
      home_id: homeId || null,
      title: title.trim(),
      area,
      status,
      priority,
      estimated_cost_eur: est,
      actual_cost_eur: act,
      target_date: targetDate || null,
      invoice_id: invoiceId || null,
      notes: notes.trim() || null,
      photos: photos.map((p) => ({ url: p.url, caption: p.caption?.trim() || null })),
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
              {initial ? 'Klusje bewerken' : 'Nieuw klusje / project'}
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

          {homes.length > 0 && (
            <div className="space-y-1">
              <span className="text-xs font-semibold text-gray-700">Woning</span>
              <div className="flex flex-wrap gap-1.5">
                {homes.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setHomeId(h.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      homeId === h.id
                        ? 'border-slate-700 bg-slate-800 text-white'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    🏠 {h.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Titel *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="bv. Tuinhuis schilderen, Kitrand badkamer vernieuwen…"
              autoFocus
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
            />
          </label>

          {/* Status */}
          <div className="space-y-1">
            <span className="text-xs font-semibold text-gray-700">Status</span>
            <div className="grid grid-cols-4 gap-1.5">
              {PROJECT_STATUSES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setStatus(s.value)}
                  className={`rounded-xl border py-1.5 text-xs font-semibold transition-colors ${
                    status === s.value
                      ? 'border-slate-700 bg-slate-800 text-white'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {s.icon} {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Ruimte / zone</span>
              <select
                value={area}
                onChange={(e) => setArea(e.target.value as MaintenanceArea)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              >
                {MAINTENANCE_AREAS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.icon} {a.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <span className="text-xs font-semibold text-gray-700">Prioriteit</span>
              <div className="grid grid-cols-3 gap-1.5">
                {PROJECT_PRIORITIES.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setPriority(p.value)}
                    className={`rounded-lg border py-2 text-xs font-semibold ${
                      priority === p.value
                        ? 'border-slate-700 bg-slate-800 text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Raming (€)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
                placeholder="bv. 250"
                className="w-full rounded-lg border border-gray-300 px-2.5 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Echte kost (€)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={actualCost}
                onChange={(e) => setActualCost(e.target.value)}
                placeholder="bv. 210"
                className="w-full rounded-lg border border-gray-300 px-2.5 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Streefdatum</span>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              />
            </label>
          </div>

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
            <span className="text-xs font-semibold text-gray-700">Notities / benodigdheden</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="bv. Benodigde verfkleur, afmetingen, offerte vakman…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
            />
          </label>

          {/* Voor/na foto's */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-700">Foto&apos;s (bv. voor / na)</span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100">
                <span>{uploading ? '⏳ Uploaden…' : '📷 Foto toevoegen'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading || photos.length >= MAX_PROJECT_PHOTOS}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handlePhotoUpload(f);
                  }}
                />
              </label>
            </div>

            {photos.length > 0 && (
              <div className="space-y-2">
                {photos.map((p, idx) => (
                  <div
                    key={p.url}
                    className="flex items-center gap-2.5 rounded-xl border border-gray-200 bg-gray-50 p-2"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={p.caption || 'Klusjesfoto'} className="h-12 w-12 rounded-lg object-cover shrink-0" />
                    <input
                      type="text"
                      value={p.caption ?? ''}
                      onChange={(e) => updateCaption(idx, e.target.value)}
                      placeholder="Bijschrift (bv. Voor, Na, Offerte…)"
                      className="flex-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900"
                    />
                    <button
                      type="button"
                      onClick={() => removePhoto(idx)}
                      className="text-xs text-red-600 hover:underline px-1"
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
              className="bg-slate-800 hover:bg-slate-900 active:bg-slate-950"
            >
              Opslaan
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
