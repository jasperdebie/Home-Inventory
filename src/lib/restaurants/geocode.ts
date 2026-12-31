// Gratis geocoding via OpenStreetMap Nominatim (geen API-key nodig).
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const USER_AGENT = 'Home-Inventory-Restaurants/1.0 (personal self-hosted app)';
const TIMEOUT_MS = 4500;

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

async function queryNominatim(q: string): Promise<GeoPoint | null> {
  const params = new URLSearchParams({
    q,
    format: 'json',
    limit: '1',
    addressdetails: '0',
  });
  try {
    const res = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'nl,en',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { lat?: string; lon?: string }[];
    const first = body[0];
    if (!first?.lat || !first?.lon) return null;
    const latitude = Number(first.lat);
    const longitude = Number(first.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    return { latitude, longitude };
  } catch {
    return null;
  }
}

/**
 * Zoekt de GPS-coördinaten van een restaurant via OpenStreetMap Nominatim.
 * Probeert eerst "naam, stad" en valt daarna terug op enkel "stad" als het restaurant
 * zelf nog niet als POI op OpenStreetMap staat.
 */
export async function geocodeRestaurant(name: string, city: string | null): Promise<GeoPoint | null> {
  const cleanName = name.trim();
  const cleanCity = city?.trim() ?? '';

  if (cleanName && cleanCity) {
    const exact = await queryNominatim(`${cleanName}, ${cleanCity}`);
    if (exact) return exact;
    // Nominatim rate-limit netjes respecteren bij fallback.
    await new Promise((r) => setTimeout(r, 1050));
    return queryNominatim(cleanCity);
  }
  if (cleanCity) {
    return queryNominatim(cleanCity);
  }
  return null;
}
