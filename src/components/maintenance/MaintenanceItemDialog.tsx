'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  addMonths,
  INTERVAL_PRESETS,
  isMaintenanceDocumentUrl,
  maintenanceFileExtension,
  MAINTENANCE_AREAS,
  todayKey,
  type MaintenanceArea,
  type MaintenanceHome,
  type MaintenanceItem,
  type MaintenanceTemplate,
} from '@/lib/maintenance/shared';
import type { MaintenanceItemInput } from '@/lib/maintenance/validate';
import { uploadMaintenancePhoto } from '@/lib/maintenance/client';

interface Props {
  homes: MaintenanceHome[];
  defaultHomeId: string | null;
  initial?: MaintenanceItem;
  template?: MaintenanceTemplate;
  onClose: () => void;
  onSave: (input: MaintenanceItemInput) => Promise<string | null>;
}

export function MaintenanceItemDialog({ homes, defaultHomeId, initial, template, onClose, onSave }: Props) {
  const today = todayKey();
  const initInterval = initial?.interval_months ?? template?.interval_months ?? 12;

  const [homeId, setHomeId] = useState<string>(initial?.home_id ?? defaultHomeId ?? homes[0]?.id ?? '');
  const [title, setTitle] = useState(initial?.title ?? template?.title ?? '');
  const [area, setArea] = useState<MaintenanceArea>(initial?.area ?? template?.area ?? 'general');
  const [intervalMonths, setIntervalMonths] = useState(String(initInterval));
  const [lastDoneDate, setLastDoneDate] = useState(initial?.last_done_date ?? '');
  const [nextDueDate, setNextDueDate] = useState(
    initial?.next_due_date ?? addMonths(today, initInterval),
  );
  const [provider, setProvider] = useState(initial?.provider ?? '');
  const [estimatedCost, setEstimatedCost] = useState(
    initial?.estimated_cost_eur != null
      ? String(initial.estimated_cost_eur)
      : template?.estimated_cost_eur != null
        ? String(template.estimated_cost_eur)
        : '',
  );
  const [notes, setNotes] = useState(initial?.notes ?? template?.notes ?? '');
  const [photoUrl, setPhotoUrl] = useState<string | null>(initial?.photo_url ?? null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const applyInterval = (months: number) => {
    setIntervalMonths(String(months));
    if (!initial) {
      const base = lastDoneDate || today;
      setNextDueDate(addMonths(base, months));
    }
  };

  const handleLastDoneChange = (dateStr: string) => {
    setLastDoneDate(dateStr);
    const m = Number(intervalMonths);
    if (dateStr && Number.isInteger(m) && m >= 1 && m <= 120) {
      setNextDueDate(addMonths(dateStr, m));
    }
  };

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
    if (!title.trim()) {
      setError('Vul een titel in');
      return;
    }
    const interval = Number(intervalMonths);
    if (!Number.isInteger(interval) || interval < 1 || interval > 120) {
      setError('Interval moet tussen 1 en 120 maanden liggen');
      return;
    }
    let costNum: number | null = null;
    if (estimatedCost.trim()) {
      const n = Number(estimatedCost.trim().replace(',', '.'));
      if (!Number.isFinite(n) || n < 0) {
        setError('Ongeldige geschatte kostprijs');
        return;
      }
      costNum = Math.round(n * 100) / 100;
    }

    setError(null);
    setSaving(true);
    const err = await onSave({
      home_id: homeId || null,
      title: title.trim(),
      area,
      interval_months: interval,
      last_done_date: lastDoneDate || null,
      next_due_date: nextDueDate,
      provider: provider.trim() || null,
      estimated_cost_eur: costNum,
      notes: notes.trim() || null,
      photo_url: photoUrl,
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
              {initial ? 'Periodiek onderhoud bewerken' : 'Nieuw periodiek onderhoud'}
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
              placeholder="bv. Ketelonderhoud, Ventilatiefilters…"
              autoFocus
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Zone / categorie</span>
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

          {/* Interval */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-gray-700">Herhaal elke (maanden) *</span>
            <div className="flex flex-wrap gap-1.5">
              {INTERVAL_PRESETS.map((p) => (
                <button
                  key={p.months}
                  type="button"
                  onClick={() => applyInterval(p.months)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium border ${
                    Number(intervalMonths) === p.months
                      ? 'border-slate-700 bg-slate-800 text-white'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <input
                type="number"
                min="1"
                max="120"
                value={intervalMonths}
                onChange={(e) => setIntervalMonths(e.target.value)}
                aria-label="Aantal maanden"
                className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-xs text-gray-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Laatst uitgevoerd (optioneel)</span>
              <input
                type="date"
                value={lastDoneDate}
                onChange={(e) => handleLastDoneChange(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Volgende keer gepland *</span>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Vaste vakman / firma</span>
              <input
                type="text"
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder="bv. Sanitair De Smet (0475…)"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Richtprijs (€)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
                placeholder="bv. 160"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Notities (bv. filtermaat, ketelmodel)</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="bv. Filter type G4/F7, bestellen bij…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-slate-600 focus:outline-none"
            />
          </label>

          {/* Optionele foto (bv. typeplaatje) */}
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
                <span>{uploading ? '⏳ Uploaden…' : photoUrl ? '📎 Ander bestand' : '📎 Foto of bestand (bv. typeplaatje, handleiding)'}</span>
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
