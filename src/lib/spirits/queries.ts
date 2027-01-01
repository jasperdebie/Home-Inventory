import { sql } from '@/lib/db';
import { deleteFromDrive } from '@/lib/drive';
import { extractSpiritDriveFileId, type Spirit } from '@/lib/spirits/shared';

function spiritColumns() {
  return sql`
    id, name, distillery, category, style, country, status, fill_level,
    age_years,
    abv::float8 AS abv,
    volume_cl,
    price_eur::float8 AS price_eur,
    shop,
    rating::float8 AS rating,
    tasted_at::text AS tasted_at,
    tasting_notes,
    photo_url,
    created_at,
    updated_at
  `;
}

export async function findSpirits(): Promise<Spirit[]> {
  return sql<Spirit[]>`
    SELECT ${spiritColumns()}
    FROM spirits
    ORDER BY
      CASE status
        WHEN 'in_stock' THEN 0
        WHEN 'wishlist' THEN 1
        ELSE 2
      END,
      updated_at DESC,
      created_at DESC
  `;
}

export async function findSpirit(id: string): Promise<Spirit | null> {
  const [row] = await sql<Spirit[]>`
    SELECT ${spiritColumns()}
    FROM spirits
    WHERE id = ${id}
  `;
  return row ?? null;
}

export async function deleteSpiritPhoto(url: string | null | undefined): Promise<void> {
  const fileId = extractSpiritDriveFileId(url);
  if (!fileId) return;
  try {
    await deleteFromDrive(fileId);
  } catch (error) {
    console.error('Whisky/Rum foto uit Drive verwijderen mislukt', error);
  }
}
