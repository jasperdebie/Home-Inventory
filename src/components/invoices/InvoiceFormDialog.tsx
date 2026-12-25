'use client';

import { useEffect, useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import {
  DEFAULT_WARRANTY_MONTHS, WARRANTY_PRESETS, formatLongDate, todayKey, warrantyEndDate, warrantyTermLabel,
  type Invoice, type InvoiceFile,
} from '@/lib/invoices/shared';
import { parseInvoiceInput, type InvoiceInput } from '@/lib/invoices/validate';
import { invoicesApi } from '@/lib/invoices/client';
import { InvoiceFiles } from './InvoiceFiles';

interface Props {
  open: boolean;
  initial: Invoice | null;
  onClose: () => void;
  onSubmit: (input: InvoiceInput) => Promise<string | null>;
}

interface FormState {
  title: string;
  store: string;
  purchase_date: string;
  months: number | 'custom';
  custom_months: string;
  manual: boolean;
  until: string;
  files: InvoiceFile[];
}

function emptyForm(): FormState {
  return {
    title: '', store: '', purchase_date: todayKey(),
    months: DEFAULT_WARRANTY_MONTHS, custom_months: '',
    manual: false, until: '', files: [],
  };
}

function formFromInvoice(i: Invoice): FormState {
  const m = i.warranty_months ?? 0;
  const preset = WARRANTY_PRESETS.includes(m);
  return {
    title: i.title,
    store: i.store ?? '',
    purchase_date: i.purchase_date,
    months: preset ? m : 'custom',
    custom_months: preset ? '' : String(m),
    manual: i.warranty_until_manual,
    until: i.warranty_until ?? '',
    files: i.files.map((f) => ({ url: f.url, kind: f.kind })),
  };
}

function monthsValue(form: FormState): number | string {
  return form.months === 'custom' ? form.custom_months : form.months;
}

export function InvoiceFormDialog({ open, initial, onClose, onSubmit }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title={initial ? 'Factuur bewerken' : 'Nieuwe factuur'}>
      {/* Pas renderen bij openen, zodat het formulier telkens met verse gegevens start. */}
      {open && <InvoiceForm key={initial?.id ?? 'new'} initial={initial} onClose={onClose} onSubmit={onSubmit} />}
    </Dialog>
  );
}

function InvoiceForm({ initial, onClose, onSubmit }: Omit<Props, 'open'>) {
  const [form, setForm] = useState<FormState>(() => (initial ? formFromInvoice(initial) : emptyForm()));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [stores, setStores] = useState<string[]>([]);

  useEffect(() => {
    invoicesApi.stores().then(setStores);
  }, []);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const parsed = useMemo(
    () =>
      parseInvoiceInput({
        title: form.title,
        store: form.store,
        purchase_date: form.purchase_date,
        warranty_months: monthsValue(form),
        warranty_until: form.until || null,
        warranty_until_manual: form.manual,
        files: form.files,
      }),
    [form],
  );

  // Berekende datum voor het voorbeeld, ook als een ander veld nog ongeldig is.
  const computedUntil = useMemo(() => {
    const m = Number(monthsValue(form));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.purchase_date) || !Number.isInteger(m)) return null;
    return warrantyEndDate(form.purchase_date, m);
  }, [form]);

  const startManual = () =>
    setForm((f) => ({ ...f, manual: true, until: computedUntil ?? f.until ?? f.purchase_date }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    const err = await onSubmit(parsed.value);
    setSaving(false);
    if (err) {
      setError(err);
      return;
    }
    onClose();
  };

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
    }`;

  return (
    <form onSubmit={handleSubmit} className="max-h-[75vh] space-y-4 overflow-y-auto px-0.5">
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <Input
          label="Wat heb je gekocht?"
          placeholder="bv. Wasmachine Miele W1"
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          autoFocus={!initial}
        />

        <Input
          label="Datum van aankoop"
          type="date"
          value={form.purchase_date}
          onChange={(e) => set('purchase_date', e.target.value)}
        />

        <Input
          label="Winkel"
          placeholder="bv. Coolblue"
          list="invoice-stores"
          value={form.store}
          onChange={(e) => set('store', e.target.value)}
        />
        <datalist id="invoice-stores">
          {stores.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        <div>
          <span className="mb-1 block text-sm font-medium text-gray-700">Garantie</span>
          <div className="flex flex-wrap gap-1.5">
            {WARRANTY_PRESETS.map((m) => (
              <button key={m} type="button" className={chip(form.months === m)} onClick={() => set('months', m)}>
                {m === 0 ? 'Geen' : warrantyTermLabel(m)}
              </button>
            ))}
            <button type="button" className={chip(form.months === 'custom')} onClick={() => set('months', 'custom')}>
              Anders
            </button>
          </div>
          {form.months === 'custom' && (
            <div className="mt-2 flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={1200}
                inputMode="numeric"
                value={form.custom_months}
                onChange={(e) => set('custom_months', e.target.value)}
                aria-label="Aantal maanden garantie"
                className="w-24 rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <span className="text-sm text-gray-700">maanden</span>
            </div>
          )}
        </div>

        <div className="rounded-lg bg-indigo-50 px-3 py-2 text-sm">
          {form.manual ? (
            <div className="space-y-2">
              <Input
                label="Garantie tot en met"
                type="date"
                value={form.until}
                min={form.purchase_date}
                onChange={(e) => set('until', e.target.value)}
              />
              <button type="button" className="text-indigo-700 underline" onClick={() => set('manual', false)}>
                Automatisch berekenen
                {computedUntil ? ` (${formatLongDate(computedUntil)})` : ''}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-indigo-900">
                {computedUntil ? (
                  <>
                    Garantie tot en met <strong>{formatLongDate(computedUntil)}</strong>
                  </>
                ) : (
                  'Geen garantie'
                )}
              </span>
              <button type="button" className="text-indigo-700 underline" onClick={startManual}>
                Aanpassen
              </button>
            </div>
          )}
        </div>

        <div>
          <span className="mb-1 block text-sm font-medium text-gray-700">Factuur (foto&apos;s of PDF)</span>
          <InvoiceFiles
            files={form.files}
            disabled={saving}
            onUploadingChange={setUploading}
            onError={setError}
            onAdd={(added) => {
              setForm((f) => ({ ...f, files: [...f.files, ...added] }));
              return null;
            }}
            onRemove={(file) => setForm((f) => ({ ...f, files: f.files.filter((x) => x.url !== file.url) }))}
          />
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuleren
          </Button>
          <Button type="submit" loading={saving} disabled={uploading}>
            {initial ? 'Opslaan' : 'Toevoegen'}
          </Button>
        </div>
      </form>
  );
}
