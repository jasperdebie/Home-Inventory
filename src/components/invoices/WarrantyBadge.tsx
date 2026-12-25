import { warrantyLabel, warrantyStatus, type WarrantyStatus } from '@/lib/invoices/shared';

const STYLES: Record<WarrantyStatus, { dot: string; className: string }> = {
  active: { dot: '🟢', className: 'bg-green-50 text-green-800 border-green-200' },
  expiring: { dot: '🟠', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  expired: { dot: '⚪', className: 'bg-gray-50 text-gray-600 border-gray-200' },
  none: { dot: '⚪', className: 'bg-gray-50 text-gray-500 border-gray-200' },
};

export function WarrantyBadge({ until, today }: { until: string | null; today: string }) {
  const style = STYLES[warrantyStatus(until, today)];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${style.className}`}
    >
      <span aria-hidden className="text-[10px]">{style.dot}</span>
      {warrantyLabel(until, today)}
    </span>
  );
}
