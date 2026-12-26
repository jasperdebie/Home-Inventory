import type { TransactionSql } from 'postgres';
import { sql } from '@/lib/db';
import { deleteUploadByUrl } from '@/lib/uploads';
import { deleteFromDrive } from '@/lib/drive';
import { DRIVE_FILE_PATTERN, DRIVE_URL_PREFIX, type Invoice, type InvoiceFile } from '@/lib/invoices/shared';

function invoiceColumns() {
  return sql`
    i.id, i.title, i.store,
    i.purchase_date::text AS purchase_date,
    i.warranty_months,
    i.warranty_until::text AS warranty_until,
    i.warranty_until_manual, i.created_at,
    COALESCE(
      (SELECT json_agg(json_build_object('id', f.id, 'url', f.url, 'kind', f.kind) ORDER BY f.sort_order, f.created_at)
       FROM invoice_files f WHERE f.invoice_id = i.id),
      '[]'::json
    ) AS files
  `;
}

export async function findInvoices(): Promise<Invoice[]> {
  return sql<Invoice[]>`
    SELECT ${invoiceColumns()}
    FROM invoices i
    ORDER BY i.purchase_date DESC, i.title ASC
  `;
}

export async function findInvoice(id: string): Promise<Invoice | null> {
  const [invoice] = await sql<Invoice[]>`SELECT ${invoiceColumns()} FROM invoices i WHERE i.id = ${id}`;
  return invoice ?? null;
}

/** Eerder gebruikte winkels, meest gebruikt eerst (voor suggesties in het formulier). */
export async function findStores(): Promise<string[]> {
  const rows = await sql<{ store: string }[]>`
    SELECT store FROM invoices
    WHERE store IS NOT NULL
    GROUP BY store
    ORDER BY COUNT(*) DESC, MAX(created_at) DESC
    LIMIT 100
  `;
  return rows.map((r) => r.store);
}

/** Vervangt de bestanden van een factuur door `files`, in deze volgorde. */
export async function replaceInvoiceFiles(
  tx: TransactionSql,
  invoiceId: string,
  files: InvoiceFile[],
): Promise<void> {
  await tx`DELETE FROM invoice_files WHERE invoice_id = ${invoiceId}`;
  if (files.length === 0) return;
  const rows = files.map((f, i) => ({ invoice_id: invoiceId, url: f.url, kind: f.kind, sort_order: i }));
  await tx`INSERT INTO invoice_files ${tx(rows, 'invoice_id', 'url', 'kind', 'sort_order')}`;
}

/** Verwijdert bestanden van schijf of uit Drive; pas oproepen nadat de databasewijziging gelukt is. */
export async function deleteFilesFromDisk(urls: string[]): Promise<void> {
  await Promise.all(
    urls.map(async (url) => {
      if (url.startsWith(DRIVE_URL_PREFIX)) {
        const match = DRIVE_FILE_PATTERN.exec(url.slice(DRIVE_URL_PREFIX.length));
        if (!match) return;
        try {
          await deleteFromDrive(match[1]);
        } catch (error) {
          console.error('Bestand uit Drive verwijderen mislukt', error);
        }
      } else {
        await deleteUploadByUrl(url);
      }
    }),
  );
}
