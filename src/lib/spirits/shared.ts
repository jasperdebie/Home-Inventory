export type SpiritCategory = 'whisky' | 'rum';
export type SpiritStatus = 'in_stock' | 'tasted' | 'wishlist';
export type SpiritFillLevel = 'unopened' | 'full' | 'half' | 'low';

export interface Spirit {
  id: string;
  name: string;
  distillery: string | null;
  category: SpiritCategory;
  style: string | null;
  country: string | null;
  status: SpiritStatus;
  fill_level: SpiritFillLevel | null;
  age_years: number | null;
  abv: number | null;
  volume_cl: number | null;
  price_eur: number | null;
  shop: string | null;
  rating: number | null;
  tasted_at: string | null;
  tasting_notes: string | null;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface SpiritInput {
  name: string;
  distillery: string | null;
  category: SpiritCategory;
  style: string | null;
  country: string | null;
  status: SpiritStatus;
  fill_level: SpiritFillLevel | null;
  age_years: number | null;
  abv: number | null;
  volume_cl: number | null;
  price_eur: number | null;
  shop: string | null;
  rating: number | null;
  tasted_at: string | null;
  tasting_notes: string | null;
  photo_url: string | null;
}

export const SPIRIT_DRIVE_FOLDER_ENV = 'GOOGLE_DRIVE_SPIRITS_FOLDER_ID';
export const SPIRIT_DRIVE_URL_PREFIX = '/api/spirit-files/';
export const SPIRIT_DRIVE_FILE_PATTERN = /^([A-Za-z0-9_-]{10,120})\.webp$/;

export function extractSpiritDriveFileId(url: string | null | undefined): string | null {
  if (!url || !url.startsWith(SPIRIT_DRIVE_URL_PREFIX)) return null;
  const file = url.slice(SPIRIT_DRIVE_URL_PREFIX.length);
  const match = SPIRIT_DRIVE_FILE_PATTERN.exec(file);
  return match ? match[1] : null;
}

export const SPIRIT_CATEGORIES: { value: SpiritCategory; label: string; icon: string }[] = [
  { value: 'whisky', label: 'Whisky', icon: '🥃' },
  { value: 'rum', label: 'Rum', icon: '🏴‍☠️' },
];

export const SPIRIT_STATUSES: {
  value: SpiritStatus;
  label: string;
  shortLabel: string;
  icon: string;
  priceLabel: string;
  priceHint: string;
  priceBadgePrefix: string;
}[] = [
  {
    value: 'in_stock',
    label: 'In de kast',
    shortLabel: 'In de kast',
    icon: '🍾',
    priceLabel: 'Aankoopprijs (€)',
    priceHint: 'De prijs waarvoor je deze fles hebt aangekocht.',
    priceBadgePrefix: 'Aangekocht',
  },
  {
    value: 'tasted',
    label: 'Al gedronken',
    shortLabel: 'Gedronken',
    icon: '🥃',
    priceLabel: 'Aankoopprijs (€)',
    priceHint: 'De prijs waarvoor je deze fles hebt aangekocht.',
    priceBadgePrefix: 'Aangekocht',
  },
  {
    value: 'wishlist',
    label: 'Wil ik nog',
    shortLabel: 'Verlanglijst',
    icon: '⭐',
    priceLabel: 'Richtprijs aankoop (€)',
    priceHint: 'De prijs waarvoor je deze fles kan aankopen.',
    priceBadgePrefix: 'Richtprijs',
  },
];

export const SPIRIT_FILL_LEVELS: { value: SpiritFillLevel; label: string; pct: number }[] = [
  { value: 'unopened', label: 'Ongeopend', pct: 100 },
  { value: 'full', label: 'Vol', pct: 80 },
  { value: 'half', label: 'Halfvol', pct: 50 },
  { value: 'low', label: 'Bijna op', pct: 20 },
];

export const STYLE_SUGGESTIONS: Record<SpiritCategory, string[]> = {
  whisky: [
    'Single Malt',
    'Peated (Turf)',
    'Blended',
    'Bourbon',
    'Rye',
    'Irish',
    'Japanese',
    'Cask Strength',
    'Sherry Cask',
  ],
  rum: [
    'Aged / Añejo',
    'Solera',
    'Dark',
    'Spiced',
    'Agricole',
    'White',
    'Overproof',
    'Single Cask',
  ],
};

export function getStatusMeta(status: SpiritStatus) {
  return SPIRIT_STATUSES.find((s) => s.value === status) ?? SPIRIT_STATUSES[0];
}

export function getCategoryMeta(category: SpiritCategory) {
  return SPIRIT_CATEGORIES.find((c) => c.value === category) ?? SPIRIT_CATEGORIES[0];
}

export function getFillLevelMeta(level: SpiritFillLevel | null) {
  if (!level) return null;
  return SPIRIT_FILL_LEVELS.find((l) => l.value === level) ?? null;
}

export function formatEur(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) return '–';
  return new Intl.NumberFormat('nl-BE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatRating(rating: number | null): string {
  if (rating === null || !Number.isFinite(rating)) return '–';
  return `${rating.toLocaleString('nl-BE', { minimumFractionDigits: 0, maximumFractionDigits: 1 })}/10`;
}

export interface SpiritsSummary {
  totalCount: number;
  inStockCount: number;
  inStockValueEur: number;
  tastedCount: number;
  tastedValueEur: number;
  wishlistCount: number;
  wishlistBudgetEur: number;
  whiskyCount: number;
  rumCount: number;
}

export function computeSpiritsSummary(spirits: Spirit[]): SpiritsSummary {
  let inStockCount = 0;
  let inStockValueEur = 0;
  let tastedCount = 0;
  let tastedValueEur = 0;
  let wishlistCount = 0;
  let wishlistBudgetEur = 0;
  let whiskyCount = 0;
  let rumCount = 0;

  for (const s of spirits) {
    if (s.category === 'whisky') whiskyCount++;
    else if (s.category === 'rum') rumCount++;

    const price = s.price_eur !== null && Number.isFinite(s.price_eur) ? s.price_eur : 0;
    if (s.status === 'in_stock') {
      inStockCount++;
      inStockValueEur += price;
    } else if (s.status === 'tasted') {
      tastedCount++;
      tastedValueEur += price;
    } else if (s.status === 'wishlist') {
      wishlistCount++;
      wishlistBudgetEur += price;
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;

  return {
    totalCount: spirits.length,
    inStockCount,
    inStockValueEur: round2(inStockValueEur),
    tastedCount,
    tastedValueEur: round2(tastedValueEur),
    wishlistCount,
    wishlistBudgetEur: round2(wishlistBudgetEur),
    whiskyCount,
    rumCount,
  };
}
