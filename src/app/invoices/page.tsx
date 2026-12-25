'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useInvoices } from '@/lib/hooks/useInvoices';
import { InvoiceRow } from '@/components/invoices/InvoiceRow';
import { InvoiceFormDialog } from '@/components/invoices/InvoiceFormDialog';
import {
  matchesSearch, sortInvoices, todayKey, warrantyStatus,
  type InvoiceSort, type WarrantyStatus,
} from '@/lib/invoices/shared';

type Filter = 'all' | 'covered' | WarrantyStatus;

const FILTERS: { filter: Filter; label: string }[] = [
  { filter: 'all', label: 'Alles' },
  { filter: 'covered', label: '🟢 Onder garantie' },
  { filter: 'expiring', label: '🟠 Verloopt binnenkort' },
  { filter: 'expired', label: 'Verlopen' },
  { filter: 'none', label: 'Geen garantie' },
];

function matchesFilter(status: WarrantyStatus, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'covered') return status === 'active' || status === 'expiring';
  return status === filter;
}

export default function InvoicesPage() {
  const { invoices, loading, loadError, createInvoice } = useInvoices();
  const { toast } = useToast();
  const [formOpen, setFormOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<InvoiceSort>('purchase_desc');
  const today = todayKey();

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: 0, covered: 0, active: 0, expiring: 0, expired: 0, none: 0 };
    for (const i of invoices) {
      const status = warrantyStatus(i.warranty_until, today);
      for (const f of FILTERS) if (matchesFilter(status, f.filter)) result[f.filter]++;
    }
    return result;
  }, [invoices, today]);

  const visible = useMemo(
    () =>
      sortInvoices(
        invoices.filter((i) => matchesSearch(i, query) && matchesFilter(warrantyStatus(i.warranty_until, today), filter)),
        sort,
      ),
    [invoices, query, filter, sort, today],
  );

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const chipClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? 'bg-indigo-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
    }`;

  return (
    <div className="min-h-screen bg-indigo-50/40 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-5">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-100 text-xl">🧾</span>
            <h1 className="text-2xl font-bold text-indigo-900">Facturen</h1>
          </div>
          <Button size="sm" onClick={() => setFormOpen(true)}>
            + Factuur
          </Button>
        </header>

        {loadError && (
          <Card>
            <p className="text-sm text-red-700">
              Facturen laden mislukt. Is de databasemigratie <code>030_invoices.sql</code> al uitgevoerd?
            </p>
          </Card>
        )}

        {invoices.length > 0 && (
          <div className="space-y-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Zoek op omschrijving of winkel…"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <button key={f.filter} type="button" onClick={() => setFilter(f.filter)} className={chipClass(filter === f.filter)}>
                  {f.label} ({counts[f.filter]})
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-600">
              Sorteren:
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as InvoiceSort)}
                className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-gray-900"
              >
                <option value="purchase_desc">Laatst gekocht eerst</option>
                <option value="warranty_asc">Garantie loopt eerst af</option>
              </select>
            </label>
          </div>
        )}

        {invoices.length === 0 && !loadError ? (
          <Card>
            <p className="text-sm text-gray-500">
              Nog geen facturen. Voeg je eerste aankoop toe met <strong>+ Factuur</strong>.
            </p>
          </Card>
        ) : visible.length === 0 && invoices.length > 0 ? (
          <Card>
            <p className="text-sm text-gray-500">Geen facturen gevonden.</p>
          </Card>
        ) : (
          visible.length > 0 && (
            <Card padding={false}>
              <ul className="divide-y divide-gray-100">
                {visible.map((i) => (
                  <InvoiceRow key={i.id} invoice={i} today={today} />
                ))}
              </ul>
            </Card>
          )
        )}
      </div>

      <InvoiceFormDialog
        open={formOpen}
        initial={null}
        onClose={() => setFormOpen(false)}
        onSubmit={async (input) => {
          const error = await createInvoice(input);
          if (!error) toast(`🧾 ${input.title} toegevoegd`);
          return error;
        }}
      />
    </div>
  );
}
