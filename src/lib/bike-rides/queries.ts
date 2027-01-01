import { sql } from '@/lib/db';
import type { BikeRide } from '@/lib/bike-rides/shared';

function rideColumns() {
  return sql`
    id,
    ride_date::text AS ride_date,
    person,
    distance_km::float8 AS distance_km,
    rate_eur_per_km::float8 AS rate_eur_per_km,
    notes,
    created_at
  `;
}

export async function findBikeRides(): Promise<BikeRide[]> {
  return sql<BikeRide[]>`
    SELECT ${rideColumns()}
    FROM bike_rides
    ORDER BY ride_date DESC, created_at DESC
  `;
}

export async function findBikeRide(id: string): Promise<BikeRide | null> {
  const [row] = await sql<BikeRide[]>`
    SELECT ${rideColumns()}
    FROM bike_rides
    WHERE id = ${id}
  `;
  return row ?? null;
}
