import { NextRequest, NextResponse } from 'next/server';
import { DOD_MAX, DOD_MIN, ENERGY_ENTITIES } from '@/lib/energy/shared';

export const dynamic = 'force-dynamic';

const TIMEOUT_MS = 12000;
const MAX_ATTEMPTS = 2;

export async function POST(request: NextRequest) {
  const url = process.env.HA_URL?.replace(/\/+$/, '');
  const token = process.env.HA_TOKEN;
  if (!url || !token) {
    return NextResponse.json({ error: 'HA_URL en/of HA_TOKEN zijn niet ingesteld' }, { status: 503 });
  }

  let body: { dodPercent?: unknown };
  try {
    body = (await request.json()) as { dodPercent?: unknown };
  } catch {
    return NextResponse.json({ error: 'Ongeldige JSON-body' }, { status: 400 });
  }

  const dod = Number(body.dodPercent);
  if (!Number.isInteger(dod) || dod < DOD_MIN || dod > DOD_MAX) {
    return NextResponse.json(
      { error: `dodPercent moet een geheel getal tussen ${DOD_MIN} en ${DOD_MAX} zijn` },
      { status: 400 },
    );
  }

  // Marstek communiceert via UDP; een enkel verloren pakketje geeft een tijdelijke 500 vanuit HA.
  let lastStatus: number | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(`${url}/api/services/number/set_value`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          entity_id: ENERGY_ENTITIES.batteryDod,
          value: dod,
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });

      if (res.ok) {
        return NextResponse.json({ ok: true, dodPercent: dod });
      }
      lastStatus = res.status;
    } catch (error) {
      console.error(`Marstek DoD poging ${attempt} mislukt`, error);
    }

    if (attempt < MAX_ATTEMPTS) {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  return NextResponse.json(
    {
      error: lastStatus
        ? `Marstek reageerde niet (HA status ${lastStatus}) — probeer het opnieuw`
        : 'Kan de batterij niet bereiken via Home Assistant',
    },
    { status: 502 },
  );
}
