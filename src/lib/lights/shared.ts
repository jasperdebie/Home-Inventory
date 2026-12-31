// Gedeelde types en pure logica voor de module "Lichten" (Home Assistant / Philips Hue).
// Geen @/-imports en geen 'use client': API-routes, componenten én node:test laden dit bestand.

export interface LightEntity {
  entityId: string;
  name: string;
  isOn: boolean;
  available: boolean;
  brightnessPct: number | null; // 0..100
  colorTempKelvin: number | null;
  minKelvin: number;
  maxKelvin: number;
  rgbColor: [number, number, number] | null;
  supportsColorTemp: boolean;
  supportsColor: boolean;
}

export interface LightScene {
  entityId: string;
  fullName: string;
  shortName: string;
}

export interface LightZone {
  entityId: string;
  name: string;
  isOn: boolean;
  available: boolean;
  brightnessPct: number | null;
  memberCount: number;
  scenes: LightScene[];
}

export interface LightRoom {
  id: string;
  name: string;
  icon: string;
  groupEntity: LightEntity;
  lights: LightEntity[];
  scenes: LightScene[];
}

export interface LightsSnapshot {
  updatedAt: string;
  onCount: number;
  totalRoomCount: number;
  zones: LightZone[];
  rooms: LightRoom[];
}

export const WHITE_PRESETS: { label: string; kelvin: number; swatch: string }[] = [
  { label: 'Kaarslicht', kelvin: 2200, swatch: '#ffad5c' },
  { label: 'Warm', kelvin: 2700, swatch: '#ffd199' },
  { label: 'Neutraal', kelvin: 4000, swatch: '#fff0d9' },
  { label: 'Helder', kelvin: 6000, swatch: '#edf6ff' },
];

export const COLOR_PRESETS: { label: string; rgb: [number, number, number]; hex: string }[] = [
  { label: 'Zonsondergang', rgb: [255, 110, 45], hex: '#ff6e2d' },
  { label: 'Roze', rgb: [255, 70, 155], hex: '#ff469b' },
  { label: 'Paars', rgb: [155, 80, 255], hex: '#9b50ff' },
  { label: 'Blauw', rgb: [55, 145, 255], hex: '#3791ff' },
  { label: 'Mint', rgb: [45, 215, 155], hex: '#2dd79b' },
];

const ROOM_NAME_PRETTY: Record<string, string> = {
  'living room': 'Living',
  kitchen: 'Keuken',
};

export function prettifyRoomName(raw: string): string {
  const trimmed = raw.trim();
  const mapped = ROOM_NAME_PRETTY[trimmed.toLowerCase()];
  if (mapped) return mapped;
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : 'Kamer';
}

export function roomIcon(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('living') || n.includes('lounge') || n.includes('woon')) return '🛋️';
  if (n.includes('keuken') || n.includes('kitchen')) return '🍳';
  if (n.includes('bureau') || n.includes('office')) return '💻';
  if (n.includes('slaap') || n.includes('bed')) return '🛏️';
  if (n.includes('gang') || n.includes('hal')) return '🚪';
  if (n.includes('fitness') || n.includes('sport')) return '🏋️';
  if (n.includes('tuin') || n.includes('terras') || n.includes('buiten')) return '🌿';
  if (n.includes('bad')) return '🚿';
  return '💡';
}

export function brightnessToPct(brightness: unknown): number | null {
  if (typeof brightness !== 'number' || !Number.isFinite(brightness)) return null;
  return Math.max(1, Math.min(100, Math.round((brightness / 255) * 100)));
}

export function pctToBrightness(pct: number): number {
  const clamped = Math.max(1, Math.min(100, Math.round(pct)));
  return Math.round((clamped / 100) * 255);
}

/** Stript de kamer- of zonenaam van een Hue-scènenaam (bv. "Bureau Ontspannen" -> "Ontspannen"). */
export function shortSceneName(fullName: string, prefixName: string): string {
  const cleanFull = fullName.trim();
  const cleanPrefix = prefixName.trim();
  if (cleanPrefix && cleanFull.toLowerCase().startsWith(cleanPrefix.toLowerCase() + ' ')) {
    const rest = cleanFull.slice(cleanPrefix.length).trim();
    if (rest) return rest;
  }
  return cleanFull;
}

export function isAllowedLightEntityId(id: unknown): id is string {
  return typeof id === 'string' && /^light\.[a-z0-9_]+$/.test(id);
}

export function isAllowedSceneEntityId(id: unknown): id is string {
  return typeof id === 'string' && /^scene\.[a-z0-9_]+$/.test(id);
}
