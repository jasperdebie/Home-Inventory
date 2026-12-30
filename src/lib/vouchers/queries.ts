import { sql } from '@/lib/db';
import { deleteFromDrive } from '@/lib/drive';
import { extractVoucherDriveFileId, type Voucher } from '@/lib/vouchers/shared';

function voucherColumns() {
  return sql`
    id, store, title,
    initial_amount_eur::float8 AS initial_amount_eur,
    remaining_amount_eur::float8 AS remaining_amount_eur,
    code, pin, owner, received_from,
    received_date::text AS received_date,
    expires_at::text AS expires_at,
    status, notes, files, created_at
  `;
}

export async function findVouchers(): Promise<Voucher[]> {
  return sql<Voucher[]>`
    SELECT ${voucherColumns()}
    FROM vouchers
    ORDER BY expires_at ASC NULLS LAST, created_at DESC
  `;
}

export async function findVoucher(id: string): Promise<Voucher | null> {
  const [row] = await sql<Voucher[]>`
    SELECT ${voucherColumns()}
    FROM vouchers
    WHERE id = ${id}
  `;
  return row ?? null;
}

export async function deleteVoucherFiles(urls: (string | null | undefined)[]): Promise<void> {
  const ids = new Set<string>();
  for (const u of urls) {
    const id = extractVoucherDriveFileId(u);
    if (id) ids.add(id);
  }
  await Promise.all(
    Array.from(ids).map(async (fileId) => {
      try {
        await deleteFromDrive(fileId);
      } catch (error) {
        console.error('Kadobon-bijlage uit Drive verwijderen mislukt', error);
      }
    }),
  );
}
