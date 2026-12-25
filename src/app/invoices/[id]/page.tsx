'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useInvoice } from '@/lib/hooks/useInvoice';
import { InvoiceFormDialog } from '@/components/invoices/InvoiceFormDialog';
import { InvoiceFiles } from '@/components/invoices/InvoiceFiles';
import { WarrantyBadge } from '@/components/invoices/WarrantyBadge';
import { formatLongDate, todayKey, warrantyTermLabel } from '@/lib/invoices/shared';

export default function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { toast } = useToast();
  const { invoice, loading, notFound, updateInvoice, deleteInvoice } = useInvoice(id);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  if (notFound || !invoice) {
    return (
      <div className="min-h-screen bg-indigo-50/40 px-4 py-6">
        <div className="mx-auto w-full max-w-[780px] space-y-4">
          <Link href="/invoices" className="text-indigo-700 hover:underline">
            ← Terug naar facturen
          </Link>
          <Card>
            <p className="text-gray-600">Factuur niet gevonden.</p>
          </Card>
        </div>
      </div>
    );
  }

  const today = todayKey();

  const handleDelete = async () => {
    if (!window.confirm(`"${invoice.title}" en alle bijhorende foto's en PDF's verwijderen?`)) return;
    setBusy(true);
    const error = await deleteInvoice();
    setBusy(false);
    if (error) {
      toast(error, 'error');
      return;
    }
    toast('Factuur verwijderd');
    router.push('/invoices');
  };

  const changeFiles = async (files: typeof invoice.files, success: string) => {
    setBusy(true);
    const error = await updateInvoice({ files });
    setBusy(false);
    if (error) toast(error, 'error');
    else toast(success);
    return error;
  };

  const rows: [string, React.ReactNode][] = [
    ['Gekocht op', formatLongDate(invoice.purchase_date)],
    ['Winkel', invoice.store ?? <span className="text-gray-400">—</span>],
    ['Garantietermijn', warrantyTermLabel(invoice.warranty_months)],
    [
      'Garantie tot en met',
      invoice.warranty_until ? (
        <>
          {formatLongDate(invoice.warranty_until)}
          {invoice.warranty_until_manual && <span className="text-gray-400"> (handmatig)</span>}
        </>
      ) : (
        <span className="text-gray-400">—</span>
      ),
    ],
  ];

  return (
    <div className="min-h-screen bg-indigo-50/40 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-6">
        <header className="flex items-center gap-3">
          <Link href="/invoices" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
            ←
          </Link>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-xl">🧾</span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold text-indigo-900">{invoice.title}</h1>
            <WarrantyBadge until={invoice.warranty_until} today={today} />
          </div>
        </header>

        <Card className="space-y-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-gray-500">{label}</dt>
                <dd className="text-gray-900">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setFormOpen(true)}>
              ✏️ Bewerken
            </Button>
            <Button variant="danger" disabled={busy} onClick={handleDelete}>
              🗑 Verwijderen
            </Button>
          </div>
        </Card>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Factuur</h2>
          <Card>
            {invoice.files.length === 0 && (
              <p className="mb-3 text-sm text-gray-500">Nog geen foto of PDF van de factuur toegevoegd.</p>
            )}
            <InvoiceFiles
              files={invoice.files}
              disabled={busy}
              onError={(message) => toast(message, 'error')}
              onAdd={(added) =>
                changeFiles(
                  [...invoice.files, ...added],
                  added.length === 1 ? 'Bestand toegevoegd' : `${added.length} bestanden toegevoegd`,
                )
              }
              onRemove={(file) => {
                const what = file.kind === 'pdf' ? 'deze PDF' : 'deze foto';
                if (!window.confirm(`Wil je ${what} verwijderen?`)) return;
                void changeFiles(
                  invoice.files.filter((f) => f.url !== file.url),
                  'Bestand verwijderd',
                );
              }}
            />
          </Card>
        </section>
      </div>

      <InvoiceFormDialog
        open={formOpen}
        initial={invoice}
        onClose={() => setFormOpen(false)}
        onSubmit={async (input) => {
          const error = await updateInvoice(input);
          if (!error) toast('Factuur opgeslagen');
          return error;
        }}
      />
    </div>
  );
}
