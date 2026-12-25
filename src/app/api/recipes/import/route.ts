import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { saveImage } from '@/lib/uploads';
import { ImportError, fetchLimited } from '@/lib/recipe-import/fetch';
import { extractRecipeWithGemini } from '@/lib/recipe-import/gemini';
import {
  extractMeta, extractRecipeJsonLd, htmlToText, imageFromJsonLd, normalizeDraft, parseHttpUrl,
} from '@/lib/recipe-import/shared';

export const runtime = 'nodejs';
export const maxDuration = 90;

const MAX_HTML_BYTES = 3 * 1024 * 1024;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

const JSON_LD_FIELDS = [
  'name', 'description', 'recipeYield', 'prepTime', 'cookTime', 'totalTime',
  'recipeIngredient', 'recipeInstructions', 'recipeCategory', 'recipeCuisine', 'keywords',
];

function compactJsonLd(recipe: Record<string, unknown>): string {
  const picked: Record<string, unknown> = {};
  for (const field of JSON_LD_FIELDS) {
    if (recipe[field] != null) picked[field] = recipe[field];
  }
  return JSON.stringify(picked).slice(0, 20000);
}

async function downloadImage(rawUrl: string, pageUrl: string): Promise<string | null> {
  try {
    const absolute = new URL(rawUrl, pageUrl).toString();
    const result = await fetchLimited(absolute, { maxBytes: MAX_IMAGE_BYTES, accept: 'image/*' });
    return await saveImage(result.body);
  } catch (error) {
    console.warn('Recipe import: image skipped', error instanceof Error ? error.message : error);
    return null;
  }
}

/** Koppelt ingrediënten aan bestaande kookboekproducten op naam. */
async function matchProducts<T extends { name: string }>(ingredients: T[]) {
  const norms = [...new Set(ingredients.map((i) => i.name.trim().toLowerCase()))];
  const found = new Map<string, { id: string; name: string }>();
  if (norms.length === 0) return found;
  try {
    const rows = await sql`
      SELECT id, name, name_normalized FROM cookbook_products
      WHERE name_normalized = ANY(${sql.array(norms)})
    `;
    for (const row of rows) found.set(row.name_normalized as string, { id: row.id as string, name: row.name as string });
  } catch (error) {
    console.warn('Recipe import: product matching skipped', error);
  }
  return found;
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const rawUrl = typeof body?.url === 'string' ? body.url : '';
  const parsed = parseHttpUrl(rawUrl);
  if (!parsed) {
    return NextResponse.json({ error: 'Geef een geldige link in (http of https)' }, { status: 400 });
  }

  try {
    const page = await fetchLimited(parsed.toString(), {
      maxBytes: MAX_HTML_BYTES,
      accept: 'text/html,application/xhtml+xml',
    });
    if (page.contentType && !/html|xml/i.test(page.contentType)) {
      throw new ImportError('Deze link verwijst niet naar een webpagina');
    }
    const html = page.body.toString('utf8');

    const jsonLd = extractRecipeJsonLd(html);
    const hasStructured = jsonLd && Array.isArray(jsonLd.recipeIngredient) && jsonLd.recipeIngredient.length > 0;
    const raw = hasStructured
      ? await extractRecipeWithGemini('jsonld', compactJsonLd(jsonLd))
      : await extractRecipeWithGemini('text', `Titel: ${extractMeta(html, 'og:title') ?? ''}\n\n${htmlToText(html)}`);

    const draft = normalizeDraft(raw);
    if (!draft.title || draft.ingredients.length === 0) {
      throw new ImportError('Op deze pagina is geen recept gevonden');
    }

    const imageSource = (jsonLd && imageFromJsonLd(jsonLd)) ?? extractMeta(html, 'og:image');
    const imageUrl = imageSource ? await downloadImage(imageSource, page.url) : null;

    const products = await matchProducts(draft.ingredients);
    const ingredients = draft.ingredients.map((ing) => {
      const match = products.get(ing.name.trim().toLowerCase());
      return {
        name: match?.name ?? ing.name,
        cookbook_product_id: match?.id ?? null,
        quantity: ing.quantity,
        unit: ing.unit,
      };
    });

    return NextResponse.json({
      draft: { ...draft, ingredients, image_url: imageUrl, source: page.url },
    });
  } catch (error) {
    if (error instanceof ImportError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Recipe import failed', error);
    return NextResponse.json({ error: 'Recept importeren mislukt' }, { status: 500 });
  }
}
