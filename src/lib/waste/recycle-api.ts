import {
  addDays,
  parseRecycleCollections,
  type RawRecycleCollection,
  type StreetOption,
  type WasteCollection,
  type WasteSettings,
  type ZipcodeOption,
} from './shared';

const BASE_URL = 'https://api.fostplus.be/recyclecms/public/v1';
const HEADERS = {
  'x-consumer': 'recycleapp.be',
  Accept: 'application/json',
};
const TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 uur
const TIME_ZONE = 'Europe/Brussels';

interface RawZipcodeItem {
  id?: string;
  code?: string;
  available?: boolean;
  city?: { name?: string; names?: Record<string, string | undefined> };
  names?: Record<string, string | undefined>[];
}

interface RawStreetItem {
  id?: string;
  name?: string;
  names?: Record<string, string | undefined>;
}

interface RawCollectionsResponse {
  items?: RawRecycleCollection[];
  pages?: number;
}

type CacheEntry = {
  key: string;
  fetchedAt: number;
  items: Omit<WasteCollection, 'acknowledged'>[];
};

let collectionsCache: CacheEntry | null = null;

export function clearWasteCache() {
  collectionsCache = null;
}

export function brusselsTodayKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

async function recycleGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${BASE_URL}${path}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString(), {
    headers: HEADERS,
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Recycle! API antwoordde met ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function searchZipcodes(query: string): Promise<ZipcodeOption[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const data = await recycleGet<{ items?: RawZipcodeItem[] }>('/zipcodes', { q, size: '20' });
  const options: ZipcodeOption[] = [];
  for (const item of data.items ?? []) {
    if (!item.id || !item.code) continue;
    const cityName =
      item.names?.[0]?.nl?.trim() ||
      item.city?.names?.nl?.trim() ||
      item.city?.name?.trim() ||
      item.names?.[0]?.fr?.trim() ||
      item.code;
    options.push({
      id: item.id,
      code: item.code,
      cityName,
      label: `${item.code} ${cityName}`,
    });
  }
  return options;
}

export async function searchStreets(zipcodeId: string, query: string): Promise<StreetOption[]> {
  const q = query.trim();
  if (!zipcodeId.trim() || q.length < 2) return [];
  const data = await recycleGet<{ items?: RawStreetItem[] }>('/streets', {
    q,
    zipcodes: zipcodeId.trim(),
    size: '25',
  });
  const seen = new Set<string>();
  const options: StreetOption[] = [];
  for (const item of data.items ?? []) {
    const name = item.names?.nl?.trim() || item.name?.trim() || item.names?.fr?.trim();
    if (!item.id || !name || seen.has(item.id)) continue;
    seen.add(item.id);
    options.push({ id: item.id, name });
  }
  return options;
}

export async function fetchWasteCollections(
  settings: WasteSettings,
  todayKey: string,
  windowDays = 21,
): Promise<{ items: Omit<WasteCollection, 'acknowledged'>[]; fetchedAt: string; staleError?: string }> {
  // Vraag 1 dag eerder op om middernacht-tijdzoneverschillen met UTC op te vangen.
  const fromDate = addDays(todayKey, -1);
  const untilDate = addDays(todayKey, windowDays);
  const cacheKey = `${settings.zipcode_id}|${settings.street_id}|${settings.house_number}|${todayKey}|${windowDays}`;

  if (collectionsCache && collectionsCache.key === cacheKey && Date.now() - collectionsCache.fetchedAt < CACHE_TTL_MS) {
    return {
      items: collectionsCache.items,
      fetchedAt: new Date(collectionsCache.fetchedAt).toISOString(),
    };
  }

  try {
    const first = await recycleGet<RawCollectionsResponse>('/collections', {
      zipcodeId: settings.zipcode_id,
      streetId: settings.street_id,
      houseNumber: settings.house_number,
      fromDate,
      untilDate,
      size: '100',
      page: '1',
    });

    const rawItems: RawRecycleCollection[] = [...(first.items ?? [])];
    const totalPages = Math.min(first.pages ?? 1, 5);
    for (let page = 2; page <= totalPages; page++) {
      const next = await recycleGet<RawCollectionsResponse>('/collections', {
        zipcodeId: settings.zipcode_id,
        streetId: settings.street_id,
        houseNumber: settings.house_number,
        fromDate,
        untilDate,
        size: '100',
        page: String(page),
      });
      if (next.items) rawItems.push(...next.items);
    }

    const parsed = parseRecycleCollections(rawItems).filter((c) => c.date >= todayKey);
    const fetchedAt = Date.now();
    collectionsCache = { key: cacheKey, fetchedAt, items: parsed };
    return { items: parsed, fetchedAt: new Date(fetchedAt).toISOString() };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Afvalkalender kon niet opgehaald worden';
    // Als we nog recente data voor dit adres hebben, geef die terug met een zachte foutmelding.
    const sameAddressPrefix = `${settings.zipcode_id}|${settings.street_id}|${settings.house_number}|`;
    if (collectionsCache && collectionsCache.key.startsWith(sameAddressPrefix)) {
      return {
        items: collectionsCache.items.filter((c) => c.date >= todayKey),
        fetchedAt: new Date(collectionsCache.fetchedAt).toISOString(),
        staleError: message,
      };
    }
    throw err;
  }
}
