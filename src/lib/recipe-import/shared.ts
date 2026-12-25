// Zuivere hulpfuncties voor het importeren van een recept via een link.
// Geen netwerk- of databasetoegang, zodat alles eenvoudig te testen is.

export const RECIPE_CATEGORIES = ['hapje', 'voorgerecht', 'hoofdgerecht', 'tussendoortje', 'dessert', 'drankjes'] as const;
export type ImportCategory = (typeof RECIPE_CATEGORIES)[number];

// Moet overeenkomen met de keuzelijst in RecipeForm.tsx
export const INGREDIENT_UNITS = ['g', 'kg', 'ml', 'l', 'el', 'kl', 'tl', 'stuk', 'stuks', 'snufje', 'naar smaak', 'bos', 'teen', 'plak', 'potje', 'blik', 'handvol'] as const;

const UNIT_SYNONYMS: Record<string, string> = {
  gr: 'g', gram: 'g', kilo: 'kg', kilogram: 'kg', milliliter: 'ml', liter: 'l',
  eetlepel: 'el', eetlepels: 'el', tbsp: 'el', theelepel: 'tl', theelepels: 'tl', tsp: 'tl',
  koffielepel: 'kl', koffielepels: 'kl', bosje: 'bos', bosjes: 'bos', tenen: 'teen', teentje: 'teen', teentjes: 'teen',
  plakje: 'plak', plakjes: 'plak', plakken: 'plak', blikje: 'blik', blikken: 'blik', stukje: 'stuk', stukjes: 'stuks',
  pot: 'potje', potten: 'potje', handje: 'handvol', 'handen vol': 'handvol',
};

export interface ImportedIngredient {
  name: string;
  quantity: number | null;
  unit: string | null;
}

export interface RecipeDraft {
  title: string;
  category: ImportCategory | null;
  preparation: string;
  servings: number;
  prep_time: number | null;
  extra_time: string | null;
  extra_time_label: string | null;
  tags: string[];
  notes: string | null;
  storage: string | null;
  ingredients: ImportedIngredient[];
}

// ─── URL en adressen ──────────────────────────────────────────────────

/** Geeft de URL terug als het een http(s)-link op de standaardpoort is, anders null. */
export function parseHttpUrl(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== '80' && url.port !== '443') return null;
  return url;
}

function isBlockedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return true;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

/** True voor lokale, private en andere niet-publieke IP-adressen (SSRF-bescherming). */
export function isBlockedAddress(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (!v.includes(':')) return isBlockedIPv4(v);

  const dotted = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) return isBlockedIPv4(dotted[1]);
  const hex = v.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const hi = parseInt(hex[1], 16);
    const lo = parseInt(hex[2], 16);
    return isBlockedIPv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }

  const first = parseInt(v.split(':')[0] || '0', 16);
  if (Number.isNaN(first)) return true;
  if (first === 0) return true; // ::, ::1 en verwante adressen
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 (uniek lokaal)
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 (link-local)
  if ((first & 0xff00) === 0xff00) return true; // multicast
  return false;
}

// ─── HTML ─────────────────────────────────────────────────────────────

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€',
  eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â', ccedil: 'ç',
  iuml: 'ï', icirc: 'î', ouml: 'ö', ocirc: 'ô', uuml: 'ü', ucirc: 'û', frac12: '½', deg: '°',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const num = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      if (!Number.isFinite(num) || num <= 0 || num > 0x10ffff) return match;
      try {
        return String.fromCodePoint(num);
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

const RECIPE_TYPE = 'Recipe';

function isRecipeNode(node: Record<string, unknown>): boolean {
  const type = node['@type'];
  return Array.isArray(type) ? type.includes(RECIPE_TYPE) : type === RECIPE_TYPE;
}

function findRecipeNode(node: unknown, depth = 0): Record<string, unknown> | null {
  if (!node || typeof node !== 'object' || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeNode(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  if (isRecipeNode(obj)) return obj;
  return findRecipeNode(obj['@graph'], depth + 1) ?? findRecipeNode(obj.mainEntity, depth + 1);
}

/** Zoekt een schema.org/Recipe in de JSON-LD-blokken van een pagina. */
export function extractRecipeJsonLd(html: string): Record<string, unknown> | null {
  const pattern = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    try {
      const json = JSON.parse(decodeEntities(match[1].trim()).replace(/^﻿/, ''));
      const recipe = findRecipeNode(json);
      if (recipe) return recipe;
    } catch {
      // Ongeldige JSON-LD negeren, volgende blok proberen.
    }
  }
  return null;
}

/** Eerste afbeeldings-URL uit het `image`-veld van een JSON-LD-recept. */
export function imageFromJsonLd(recipe: Record<string, unknown>): string | null {
  const read = (value: unknown): string | null => {
    if (typeof value === 'string') return value.trim() || null;
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = read(item);
        if (found) return found;
      }
      return null;
    }
    if (value && typeof value === 'object') return read((value as Record<string, unknown>).url);
    return null;
  };
  return read(recipe.image);
}

/** Waarde van een <meta property|name="..." content="..."> tag. */
export function extractMeta(html: string, key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const name = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1];
    if (name?.toLowerCase() !== key.toLowerCase()) continue;
    const content = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1];
    if (content) return decodeEntities(content).trim() || null;
  }
  return null;
}

/** Zichtbare tekst van een pagina, ingekort voor gebruik in een prompt. */
export function htmlToText(html: string, maxChars = 15000): string {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|nav|footer|aside|form|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(p|div|br|li|ul|ol|h[1-6]|tr|section|article|header)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(text)
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
    .slice(0, maxChars);
}

// ─── Voorstel opschonen ───────────────────────────────────────────────

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function optionalString(value: unknown): string | null {
  return cleanString(value) || null;
}

function positiveInt(value: unknown, max: number): number | null {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  return rounded >= 1 && rounded <= max ? rounded : null;
}

function normalizeIngredient(raw: unknown): ImportedIngredient | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  let name = cleanString(item.name);
  if (!name) return null;

  const quantity = typeof item.quantity === 'number' && Number.isFinite(item.quantity) && item.quantity > 0
    ? Math.round(item.quantity * 1000) / 1000
    : null;

  let unit: string | null = null;
  const rawUnit = cleanString(item.unit).toLowerCase().replace(/\.$/, '');
  if (rawUnit) {
    const mapped = UNIT_SYNONYMS[rawUnit] ?? rawUnit;
    if ((INGREDIENT_UNITS as readonly string[]).includes(mapped)) {
      unit = mapped;
    } else {
      // Onbekende eenheid: bewaar ze in de naam zodat er niets verloren gaat.
      name = `${rawUnit} ${name}`;
    }
  }
  return { name, quantity, unit };
}

/** Controleert en corrigeert het antwoord van het taalmodel zodat het in het formulier past. */
export function normalizeDraft(raw: unknown): RecipeDraft {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const category = (RECIPE_CATEGORIES as readonly string[]).includes(data.category as string)
    ? (data.category as ImportCategory)
    : null;

  const steps = Array.isArray(data.steps) ? data.steps : [];
  const preparation = steps
    .map(cleanString)
    .filter(Boolean)
    .map((step) => step.replace(/^\s*(?:stap\s*)?\d+\s*[.):-]\s*/i, ''))
    .map((step, i) => `${i + 1}. ${step}`)
    .join('\n');

  const tags = Array.isArray(data.tags)
    ? [...new Set(data.tags.map((t) => cleanString(t).toLowerCase()).filter(Boolean))].slice(0, 8)
    : [];

  const ingredients = (Array.isArray(data.ingredients) ? data.ingredients : [])
    .map(normalizeIngredient)
    .filter((i): i is ImportedIngredient => i !== null);

  const extraTime = optionalString(data.extra_time);

  return {
    title: cleanString(data.title),
    category,
    preparation,
    servings: positiveInt(data.servings, 100) ?? 4,
    prep_time: positiveInt(data.prep_time, 1440),
    extra_time: extraTime,
    extra_time_label: extraTime ? optionalString(data.extra_time_label) : null,
    tags,
    notes: optionalString(data.notes),
    storage: optionalString(data.storage),
    ingredients,
  };
}
