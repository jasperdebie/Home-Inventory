import { NextRequest, NextResponse } from 'next/server';
import {
  brightnessToPct,
  isAllowedLightEntityId,
  isAllowedSceneEntityId,
  pctToBrightness,
  prettifyRoomName,
  roomIcon,
  shortSceneName,
  type LightEntity,
  type LightRoom,
  type LightScene,
  type LightsSnapshot,
  type LightZone,
} from '@/lib/lights/shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TIMEOUT_MS = 8000;

interface HaState {
  entity_id: string;
  state: string;
  attributes?: Record<string, unknown>;
}

function haConfig() {
  const url = process.env.HA_URL?.replace(/\/+$/, '');
  const token = process.env.HA_TOKEN;
  return url && token ? { url, token } : null;
}

async function haGet<T>(path: string): Promise<T> {
  const cfg = haConfig()!;
  const res = await fetch(`${cfg.url}${path}`, {
    headers: { Authorization: `Bearer ${cfg.token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Home Assistant antwoordde met ${res.status}`);
  return res.json() as Promise<T>;
}

async function haService(domain: string, service: string, payload: Record<string, unknown>): Promise<void> {
  const cfg = haConfig()!;
  const res = await fetch(`${cfg.url}/api/services/${domain}/${service}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Home Assistant service ${domain}.${service} faalde (${res.status})`);
}

function toLightEntity(s: HaState): LightEntity {
  const a = s.attributes ?? {};
  const modes = Array.isArray(a.supported_color_modes) ? (a.supported_color_modes as string[]) : [];
  const rgbRaw = Array.isArray(a.rgb_color) && a.rgb_color.length === 3 ? a.rgb_color : null;
  const rgbColor: [number, number, number] | null =
    rgbRaw && rgbRaw.every((v) => typeof v === 'number')
      ? [rgbRaw[0] as number, rgbRaw[1] as number, rgbRaw[2] as number]
      : null;

  const isOn = s.state === 'on';
  const available = s.state !== 'unavailable' && s.state !== 'unknown';
  const minKelvin = typeof a.min_color_temp_kelvin === 'number' ? a.min_color_temp_kelvin : 2000;
  const maxKelvin = typeof a.max_color_temp_kelvin === 'number' ? a.max_color_temp_kelvin : 6500;
  const colorTempKelvin = typeof a.color_temp_kelvin === 'number' ? Math.round(a.color_temp_kelvin) : null;

  return {
    entityId: s.entity_id,
    name: typeof a.friendly_name === 'string' && a.friendly_name.trim() ? a.friendly_name.trim() : s.entity_id,
    isOn,
    available,
    brightnessPct: isOn ? brightnessToPct(a.brightness) : null,
    colorTempKelvin: isOn ? colorTempKelvin : null,
    minKelvin,
    maxKelvin,
    rgbColor: isOn ? rgbColor : null,
    supportsColorTemp: modes.includes('color_temp'),
    supportsColor: modes.includes('xy') || modes.includes('rgb') || modes.includes('hs'),
  };
}

const ROOM_ORDER = [
  'living',
  'lounge',
  'keuken',
  'bureau',
  'gang boven',
  'slaapkamer',
  'slaapkamer 2',
  'fitnessruimte',
  'achtertuin',
];

function roomSortRank(name: string): number {
  const idx = ROOM_ORDER.indexOf(name.toLowerCase());
  return idx === -1 ? 99 : idx;
}

function buildSnapshot(allStates: HaState[]): LightsSnapshot {
  const lightStates = allStates.filter((s) => s.entity_id.startsWith('light.'));
  const sceneStates = allStates.filter((s) => s.entity_id.startsWith('scene.'));

  const allScenes: { entityId: string; fullName: string }[] = sceneStates.map((s) => ({
    entityId: s.entity_id,
    fullName:
      typeof s.attributes?.friendly_name === 'string' && s.attributes.friendly_name.trim()
        ? s.attributes.friendly_name.trim()
        : s.entity_id,
  }));

  const scenesForPrefix = (rawPrefix: string): LightScene[] => {
    const p = rawPrefix.trim().toLowerCase() + ' ';
    return allScenes
      .filter((sc) => sc.fullName.toLowerCase().startsWith(p))
      .map((sc) => ({
        entityId: sc.entityId,
        fullName: sc.fullName,
        shortName: shortSceneName(sc.fullName, rawPrefix),
      }))
      .sort((a, b) => a.shortName.localeCompare(b.shortName, 'nl-BE'));
  };

  const zoneStates = lightStates.filter(
    (s) => s.attributes?.is_hue_group === true && s.attributes?.hue_type === 'zone',
  );
  const roomGroupStates = lightStates.filter(
    (s) => s.attributes?.is_hue_group === true && s.attributes?.hue_type === 'room',
  );
  const individualStates = lightStates.filter((s) => s.attributes?.is_hue_group !== true);

  const individualByName = new Map<string, LightEntity>();
  for (const s of individualStates) {
    const ent = toLightEntity(s);
    individualByName.set(ent.name.toLowerCase(), ent);
  }

  const assignedIndividualIds = new Set<string>();

  const rooms: LightRoom[] = roomGroupStates.map((s) => {
    const groupEntity = toLightEntity(s);
    const rawName = groupEntity.name;
    const prettyName = prettifyRoomName(rawName);
    const memberNames = Array.isArray(s.attributes?.lights) ? (s.attributes.lights as string[]) : [];

    const members: LightEntity[] = [];
    for (const mName of memberNames) {
      const found = individualByName.get(String(mName).toLowerCase());
      if (found) {
        members.push(found);
        assignedIndividualIds.add(found.entityId);
      }
    }
    members.sort((a, b) => a.name.localeCompare(b.name, 'nl-BE'));

    return {
      id: groupEntity.entityId,
      name: prettyName,
      icon: roomIcon(prettyName),
      groupEntity: { ...groupEntity, name: prettyName },
      lights: members,
      scenes: scenesForPrefix(rawName),
    };
  });

  // Losse lampen zonder eigen Hue room-group (bv. Lamp Tweede Slaapkamer) ook netjes tonen.
  for (const s of individualStates) {
    const ent = toLightEntity(s);
    if (assignedIndividualIds.has(ent.entityId)) continue;
    const prettyName = prettifyRoomName(ent.name);
    rooms.push({
      id: ent.entityId,
      name: prettyName,
      icon: roomIcon(prettyName),
      groupEntity: ent,
      lights: [],
      scenes: scenesForPrefix(ent.name),
    });
  }

  rooms.sort(
    (a, b) => roomSortRank(a.name) - roomSortRank(b.name) || a.name.localeCompare(b.name, 'nl-BE'),
  );

  const zones: LightZone[] = zoneStates
    .map((s) => {
      const ent = toLightEntity(s);
      const memberNames = Array.isArray(s.attributes?.lights) ? (s.attributes.lights as string[]) : [];
      return {
        entityId: ent.entityId,
        name: prettifyRoomName(ent.name),
        isOn: ent.isOn,
        available: ent.available,
        brightnessPct: ent.brightnessPct,
        memberCount: memberNames.length,
        scenes: scenesForPrefix(ent.name),
      };
    })
    .sort((a, b) => {
      // Beneden eerst, dan Boven
      if (a.name.toLowerCase() === 'beneden') return -1;
      if (b.name.toLowerCase() === 'beneden') return 1;
      return a.name.localeCompare(b.name, 'nl-BE');
    });

  const onCount = rooms.filter((r) => r.groupEntity.isOn).length;

  return {
    updatedAt: new Date().toISOString(),
    onCount,
    totalRoomCount: rooms.length,
    zones,
    rooms,
  };
}

export async function GET() {
  if (!haConfig()) {
    return NextResponse.json({ error: 'Home Assistant is niet geconfigureerd' }, { status: 503 });
  }
  try {
    const allStates = await haGet<HaState[]>('/api/states');
    return NextResponse.json(buildSnapshot(allStates), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Lights fetch failed', error);
    return NextResponse.json({ error: 'Kan lichten niet ophalen uit Home Assistant' }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  if (!haConfig()) {
    return NextResponse.json({ error: 'Home Assistant is niet geconfigureerd' }, { status: 503 });
  }

  let body: {
    action?: unknown;
    entityId?: unknown;
    on?: unknown;
    brightnessPct?: unknown;
    kelvin?: unknown;
    rgb?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Ongeldige JSON-body' }, { status: 400 });
  }

  try {
    // 1. Alles uit (alle zones & kamers)
    if (body.action === 'all_off') {
      await haService('light', 'turn_off', { entity_id: 'all' });
      const allStates = await haGet<HaState[]>('/api/states');
      return NextResponse.json(buildSnapshot(allStates));
    }

    // 2. Hue-scène activeren
    if (body.action === 'scene') {
      if (!isAllowedSceneEntityId(body.entityId)) {
        return NextResponse.json({ error: 'Ongeldige scène' }, { status: 400 });
      }
      await haService('scene', 'turn_on', { entity_id: body.entityId });
      await new Promise((r) => setTimeout(r, 350));
      const allStates = await haGet<HaState[]>('/api/states');
      return NextResponse.json(buildSnapshot(allStates));
    }

    // 3. Lamp / kamer / zone aansturen
    if (!isAllowedLightEntityId(body.entityId)) {
      return NextResponse.json({ error: 'Ongeldig licht-ID' }, { status: 400 });
    }

    if (body.on === false) {
      await haService('light', 'turn_off', { entity_id: body.entityId });
    } else {
      const payload: Record<string, unknown> = { entity_id: body.entityId };
      if (typeof body.brightnessPct === 'number' && Number.isFinite(body.brightnessPct)) {
        payload.brightness = pctToBrightness(body.brightnessPct);
      }
      if (typeof body.kelvin === 'number' && Number.isFinite(body.kelvin)) {
        payload.color_temp_kelvin = Math.max(1800, Math.min(6500, Math.round(body.kelvin)));
      }
      if (
        Array.isArray(body.rgb) &&
        body.rgb.length === 3 &&
        body.rgb.every((n) => typeof n === 'number' && n >= 0 && n <= 255)
      ) {
        payload.rgb_color = body.rgb.map((n) => Math.round(n as number));
      }
      await haService('light', 'turn_on', payload);
    }

    await new Promise((r) => setTimeout(r, 300));
    const allStates = await haGet<HaState[]>('/api/states');
    return NextResponse.json(buildSnapshot(allStates));
  } catch (error) {
    console.error('Light command failed', error);
    return NextResponse.json({ error: 'Licht schakelen in Home Assistant mislukt' }, { status: 502 });
  }
}
