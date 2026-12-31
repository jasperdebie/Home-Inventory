// Gedeelde types en pure logica voor de module "Restaurants".
// Geen @/-imports en geen 'use client': API-routes, componenten én node:test laden dit bestand.
import { formatLongDate, isDateKey, todayKey } from '../tasks/shared.ts';

export { formatLongDate, isDateKey, todayKey };

export type RestaurantStatus = 'wishlist' | 'visited';
export type EatenBy = 'person_1' | 'person_2' | 'shared';
export type PriceRange = 1 | 2 | 3 | 4;

export interface RestaurantDish {
  id?: string;
  name: string;
  eaten_by: EatenBy | null;
  photo_url: string | null;
  notes: string | null;
  price_eur: number | null;
}

export interface RestaurantVisit {
  id: string;
  restaurant_id: string;
  visit_date: string;
  notes: string | null;
  created_at: string;
  dishes: RestaurantDish[];
}

export interface Restaurant {
  id: string;
  name: string;
  status: RestaurantStatus;
  city: string | null;
  cuisine: string | null;
  price_range: PriceRange | null;
  website: string | null;
  notes: string | null;
  score_person_1: number | null;
  score_person_2: number | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  visits: RestaurantVisit[];
}

export const RESTAURANT_DRIVE_FOLDER_ENV = 'GOOGLE_DRIVE_RESTAURANTS_FOLDER_ID';
export const RESTAURANT_DRIVE_URL_PREFIX = '/api/restaurant-files/';
export const RESTAURANT_DRIVE_FILE_PATTERN = /^([A-Za-z0-9_-]{10,100})\.webp$/;
export const MAX_DISHES_PER_VISIT = 30;

export const DEFAULT_CUISINE_SUGGESTIONS = [
  'Italiaans',
  'Pizzeria',
  'Belgisch',
  'Bistro',
  'Brasserie',
  'Bruine café',
  'Frituur',
  'Frans',
  'Aziatisch',
  'Japans',
  'Sushi',
  'Ramen',
  'Chinees',
  'Thais',
  'Vietnamees',
  'Koreaans',
  'Tapas',
  'Spaans',
  'Grieks',
  'Indisch',
  'Libanees / Midden-Oosters',
  'Mexicaans',
  'Burgers',
  'Steakhouse / Grill',
  'Vis & zeevruchten',
  'Foodsharing',
  'Streetfood',
  'Fine dining',
  'Wijnbar',
  'Lunch / Broodjes',
  'Brunch & koffie',
  'Tearoom',
  'IJssalon',
  'Veggie',
];

export const PRICE_RANGE_OPTIONS: { value: PriceRange; label: string; shortHint: string; hint: string }[] = [
  { value: 1, label: '€', shortHint: '< €20 p.p.', hint: 'Onder €20 per persoon' },
  { value: 2, label: '€€', shortHint: '€20–€30 p.p.', hint: '€20 – €30 per persoon' },
  { value: 3, label: '€€€', shortHint: '€30–€50 p.p.', hint: '€30 – €50 per persoon' },
  { value: 4, label: '€€€€', shortHint: '€50+ p.p.', hint: '€50+ per persoon' },
];

export function isValidRestaurantPhotoUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  if (!url.startsWith(RESTAURANT_DRIVE_URL_PREFIX)) return false;
  return RESTAURANT_DRIVE_FILE_PATTERN.test(url.slice(RESTAURANT_DRIVE_URL_PREFIX.length));
}

export function extractRestaurantDriveFileId(url: string | null | undefined): string | null {
  if (!url || !url.startsWith(RESTAURANT_DRIVE_URL_PREFIX)) return null;
  const match = RESTAURANT_DRIVE_FILE_PATTERN.exec(url.slice(RESTAURANT_DRIVE_URL_PREFIX.length));
  return match ? match[1] : null;
}

/** Gemiddelde score op 10 (afgerond op 1 decimaal). Als enkel één persoon scoorde, geven we die score terug. */
export function averageScore(score1: number | null, score2: number | null): number | null {
  const has1 = typeof score1 === 'number' && Number.isFinite(score1);
  const has2 = typeof score2 === 'number' && Number.isFinite(score2);
  if (!has1 && !has2) return null;
  if (has1 && !has2) return Math.round(score1 * 10) / 10;
  if (!has1 && has2) return Math.round(score2 * 10) / 10;
  return Math.round(((score1! + score2!) / 2) * 10) / 10;
}

export function formatScore(score: number | null): string {
  if (score === null || !Number.isFinite(score)) return '–';
  const rounded = Math.round(score * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
}

export function priceRangeLabel(priceRange: PriceRange | null): string | null {
  if (!priceRange) return null;
  return '€'.repeat(priceRange);
}

export function priceRangeHint(priceRange: PriceRange | null): string | null {
  if (!priceRange) return null;
  return PRICE_RANGE_OPTIONS.find((o) => o.value === priceRange)?.hint ?? null;
}

export function formatDishPrice(priceEur: number | null | undefined): string | null {
  if (priceEur === null || priceEur === undefined || !Number.isFinite(priceEur)) return null;
  return `€ ${priceEur.toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Som van de ingevulde gerechtprijzen van een bezoek, of null als geen enkel gerecht een prijs heeft. */
export function visitTotalPrice(dishes: RestaurantDish[]): number | null {
  let sum = 0;
  let any = false;
  for (const d of dishes) {
    if (typeof d.price_eur === 'number' && Number.isFinite(d.price_eur)) {
      sum += d.price_eur;
      any = true;
    }
  }
  return any ? Math.round(sum * 100) / 100 : null;
}

/** Splitst de opgeslagen keuken-string (bv. "Belgisch, Bistro") in unieke keukentypes. */
export function parseCuisines(cuisine: string | null | undefined): string[] {
  if (!cuisine) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of cuisine.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

/** Voegt meerdere keukentypes samen voor opslag in de database. */
export function formatCuisines(cuisines: string[]): string | null {
  const unique = parseCuisines(cuisines.join(','));
  return unique.length > 0 ? unique.join(', ') : null;
}

/** Bouwt een Google Maps-zoeklink op basis van naam en stad. */
export function googleMapsUrl(name: string, city: string | null): string {
  const query = [name.trim(), city?.trim()].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Geeft de recentste gerechtfoto van een restaurant terug als preview. */
export function latestPhotoUrl(restaurant: Restaurant): string | null {
  for (const visit of restaurant.visits) {
    for (const dish of visit.dishes) {
      if (dish.photo_url) return dish.photo_url;
    }
  }
  return null;
}

export function lastVisitDate(restaurant: Restaurant): string | null {
  if (restaurant.visits.length === 0) return null;
  return restaurant.visits.reduce(
    (latest, v) => (v.visit_date > latest ? v.visit_date : latest),
    restaurant.visits[0].visit_date,
  );
}

export function totalDishCount(restaurant: Restaurant): number {
  return restaurant.visits.reduce((sum, v) => sum + v.dishes.length, 0);
}

export type RestaurantSort = 'score_desc' | 'visited_desc' | 'newest' | 'name_asc';

export function sortRestaurants(list: Restaurant[], sort: RestaurantSort): Restaurant[] {
  const copy = [...list];
  if (sort === 'name_asc') {
    return copy.sort((a, b) => a.name.localeCompare(b.name, 'nl-BE'));
  }
  if (sort === 'newest') {
    return copy.sort((a, b) => b.created_at.localeCompare(a.created_at) || a.name.localeCompare(b.name, 'nl-BE'));
  }
  if (sort === 'visited_desc') {
    return copy.sort((a, b) => {
      const da = lastVisitDate(a);
      const db = lastVisitDate(b);
      if (da !== db) {
        if (!da) return 1;
        if (!db) return -1;
        return db.localeCompare(da);
      }
      return a.name.localeCompare(b.name, 'nl-BE');
    });
  }
  // score_desc: hoogste gemiddelde score eerst; zonder score achteraan.
  return copy.sort((a, b) => {
    const sa = averageScore(a.score_person_1, a.score_person_2);
    const sb = averageScore(b.score_person_1, b.score_person_2);
    if (sa !== sb) {
      if (sa === null) return 1;
      if (sb === null) return -1;
      return sb - sa;
    }
    return a.name.localeCompare(b.name, 'nl-BE');
  });
}

/** Zoekt in naam, stad, keukentype, notities en alle gegeten gerechten. */
export function matchesSearch(restaurant: Restaurant, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (restaurant.name.toLowerCase().includes(q)) return true;
  if ((restaurant.city ?? '').toLowerCase().includes(q)) return true;
  if ((restaurant.cuisine ?? '').toLowerCase().includes(q)) return true;
  if ((restaurant.notes ?? '').toLowerCase().includes(q)) return true;
  for (const visit of restaurant.visits) {
    if ((visit.notes ?? '').toLowerCase().includes(q)) return true;
    for (const dish of visit.dishes) {
      if (dish.name.toLowerCase().includes(q)) return true;
      if ((dish.notes ?? '').toLowerCase().includes(q)) return true;
    }
  }
  return false;
}
