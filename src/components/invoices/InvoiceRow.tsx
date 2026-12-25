import Link from 'next/link';
import { formatLongDate, type Invoice } from '@/lib/invoices/shared';
import { WarrantyBadge } from './WarrantyBadge';

export function InvoiceRow({ invoice, today }: { invoice: Invoice; today: string }) {
  const thumb = invoice.files.find((f) => f.kind === 'image');
  const hasPdf = invoice.files.some((f) => f.kind === 'pdf');

  return (
    <li>
      <Link href={`/invoices/${invoice.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-indigo-50 text-xl">
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb.url} alt="" className="h-full w-full object-cover" loading="lazy" />
          ) : hasPdf ? (
            '📄'
          ) : (
            '🧾'
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-gray-900">{invoice.title}</span>
          <span className="block truncate text-sm text-gray-500">
            {[invoice.store, formatLongDate(invoice.purchase_date)].filter(Boolean).join(' · ')}
            {invoice.files.length === 0 && <span className="text-amber-700"> · geen factuur</span>}
          </span>
          <span className="mt-1 block">
            <WarrantyBadge until={invoice.warranty_until} today={today} />
          </span>
        </span>
        <span aria-hidden className="text-gray-300">›</span>
      </Link>
    </li>
  );
}
