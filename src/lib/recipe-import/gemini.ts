import { ImportError } from './fetch';
import { INGREDIENT_UNITS, RECIPE_CATEGORIES } from './shared';

const DEFAULT_MODEL = 'gemini-3.5-flash';

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    category: { type: 'STRING', enum: [...RECIPE_CATEGORIES] },
    servings: { type: 'INTEGER' },
    prep_time: { type: 'INTEGER', nullable: true },
    extra_time: { type: 'STRING', nullable: true },
    extra_time_label: { type: 'STRING', nullable: true },
    ingredients: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          quantity: { type: 'NUMBER', nullable: true },
          unit: { type: 'STRING', enum: [...INGREDIENT_UNITS], nullable: true },
        },
        required: ['name'],
      },
    },
    steps: { type: 'ARRAY', items: { type: 'STRING' } },
    tags: { type: 'ARRAY', items: { type: 'STRING' } },
    notes: { type: 'STRING', nullable: true },
    storage: { type: 'STRING', nullable: true },
  },
  required: ['title', 'category', 'servings', 'ingredients', 'steps'],
};

export interface ImageSource {
  mimeType: string;
  base64: string;
}

function buildPrompt(sourceKind: 'jsonld' | 'text' | 'image', content: string): string {
  return `Je zet een recept ${sourceKind === 'image' ? 'van een foto (bv. een kookboekpagina, een uitgeprint of handgeschreven recept of een schermafdruk)' : 'van een website'} om naar een vast formaat voor een Nederlandstalig kookboek.

Regels:
- Schrijf alles in het Nederlands. Vertaal recepten in een andere taal, inclusief ingrediënten en stappen.
- Verzin niets. Laat een veld leeg (null) als het niet in de bron staat.
- category: kies de best passende uit de toegelaten waarden.
- servings: aantal personen of porties (als getal). Gebruik 4 als dat nergens staat.
- prep_time: totale actieve tijd in minuten (voorbereiding en bereiding samen, zonder rusttijd).
- extra_time en extra_time_label: alleen als er een rust-, marineer-, rijs- of koeltijd is. extra_time is een korte tekst zoals "30 min" of "1 nacht", extra_time_label zegt waarvoor (bv. "marineren").
- ingredients: één item per ingrediënt. quantity is een getal (breuken omzetten naar decimalen, bv. ½ wordt 0.5). unit moet een van de toegelaten waarden zijn, of null. Zet de eenheid nooit in de naam. De naam bevat enkel het ingrediënt zelf (bv. "olijfolie"), zonder hoeveelheid en zonder bereidingswijze, tenzij die bij het product hoort (bv. "gehakte tomaten").
- steps: de bereidingsstappen in volgorde, elk als korte volledige zin(nen), zonder nummering.
- tags: maximaal 5 korte trefwoorden in kleine letters (bv. "vegetarisch", "pasta", "snel").
- notes: tips of opmerkingen uit de bron, anders null. storage: bewaaradvies, anders null.

${sourceKind === 'image'
    ? 'Bron: de bijgevoegde foto. Lees alle tekst op de foto zorgvuldig uit.'
    : `Bron (${sourceKind === 'jsonld' ? 'gestructureerde receptgegevens van de pagina' : 'tekst van de pagina'}):
${content}`}`;
}

/** Laat Gemini de bron omzetten naar een receptvoorstel (ruwe JSON, nog te valideren). */
export async function extractRecipeWithGemini(
  sourceKind: 'jsonld' | 'text' | 'image',
  content: string,
  image?: ImageSource,
): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ImportError('GEMINI_API_KEY is niet ingesteld op de server', 500);
  }
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [
          { text: buildPrompt(sourceKind, content) },
          ...(image ? [{ inlineData: { mimeType: image.mimeType, data: image.base64 } }] : []),
        ] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(50000),
    });
  } catch {
    throw new ImportError('Gemini reageert niet, probeer het later opnieuw', 504);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error('Gemini request failed', res.status, detail.slice(0, 500));
    if (res.status === 429) throw new ImportError('De Gemini-limiet is bereikt, probeer het later opnieuw', 429);
    throw new ImportError('Gemini kon het recept niet verwerken', 502);
  }

  const data = (await res.json().catch(() => null)) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  } | null;
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  try {
    return JSON.parse(text);
  } catch {
    throw new ImportError('Gemini gaf geen bruikbaar antwoord', 502);
  }
}
