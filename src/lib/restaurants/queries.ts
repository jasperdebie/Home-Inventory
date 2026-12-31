import type { TransactionSql } from 'postgres';
import { sql } from '@/lib/db';
import { deleteFromDrive } from '@/lib/drive';
import {
  extractRestaurantDriveFileId,
  type Restaurant,
  type RestaurantDish,
  type RestaurantVisit,
} from '@/lib/restaurants/shared';

function restaurantColumns() {
  return sql`
    r.id, r.name, r.status, r.city, r.cuisine, r.price_range, r.website, r.notes,
    r.score_person_1::float8 AS score_person_1,
    r.score_person_2::float8 AS score_person_2,
    r.latitude, r.longitude,
    r.created_at,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', v.id,
            'restaurant_id', v.restaurant_id,
            'visit_date', v.visit_date::text,
            'notes', v.notes,
            'created_at', v.created_at,
            'dishes', COALESCE(
              (
                SELECT json_agg(
                  json_build_object(
                    'id', d.id,
                    'name', d.name,
                    'eaten_by', d.eaten_by,
                    'photo_url', d.photo_url,
                    'notes', d.notes,
                    'price_eur', d.price_eur::float8
                  )
                  ORDER BY d.sort_order, d.created_at
                )
                FROM restaurant_dishes d
                WHERE d.visit_id = v.id
              ),
              '[]'::json
            )
          )
          ORDER BY v.visit_date DESC, v.created_at DESC
        )
        FROM restaurant_visits v
        WHERE v.restaurant_id = r.id
      ),
      '[]'::json
    ) AS visits
  `;
}

export async function findRestaurants(): Promise<Restaurant[]> {
  return sql<Restaurant[]>`
    SELECT ${restaurantColumns()}
    FROM restaurants r
    ORDER BY r.created_at DESC, r.name ASC
  `;
}

export async function findRestaurant(id: string): Promise<Restaurant | null> {
  const [restaurant] = await sql<Restaurant[]>`
    SELECT ${restaurantColumns()}
    FROM restaurants r
    WHERE r.id = ${id}
  `;
  return restaurant ?? null;
}

export async function findVisit(restaurantId: string, visitId: string): Promise<RestaurantVisit | null> {
  const restaurant = await findRestaurant(restaurantId);
  if (!restaurant) return null;
  return restaurant.visits.find((v) => v.id === visitId) ?? null;
}

/** Vervangt de gerechten van een bezoek in deze volgorde. */
export async function replaceVisitDishes(
  tx: TransactionSql,
  visitId: string,
  dishes: RestaurantDish[],
): Promise<void> {
  await tx`DELETE FROM restaurant_dishes WHERE visit_id = ${visitId}`;
  if (dishes.length === 0) return;
  const rows = dishes.map((d, i) => ({
    visit_id: visitId,
    name: d.name,
    eaten_by: d.eaten_by,
    photo_url: d.photo_url,
    notes: d.notes,
    price_eur: d.price_eur,
    sort_order: i,
  }));
  await tx`INSERT INTO restaurant_dishes ${tx(rows, 'visit_id', 'name', 'eaten_by', 'photo_url', 'notes', 'price_eur', 'sort_order')}`;
}

/** Verwijdert restaurant-foto's uit Google Drive; pas oproepen nadat de databasewijziging gelukt is. */
export async function deleteRestaurantPhotos(urls: (string | null | undefined)[]): Promise<void> {
  const uniqueIds = new Set<string>();
  for (const url of urls) {
    const fileId = extractRestaurantDriveFileId(url);
    if (fileId) uniqueIds.add(fileId);
  }
  await Promise.all(
    Array.from(uniqueIds).map(async (fileId) => {
      try {
        await deleteFromDrive(fileId);
      } catch (error) {
        console.error('Restaurant-foto uit Drive verwijderen mislukt', error);
      }
    }),
  );
}
