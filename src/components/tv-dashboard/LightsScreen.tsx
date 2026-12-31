'use client';

import { useState } from 'react';
import { WHITE_PRESETS, type LightRoom, type LightsSnapshot } from '@/lib/lights/shared';

interface TvTheme {
  card: string;
  cardPlain: string;
  primary: string;
  strong: string;
  muted: string;
  heading: string;
  badge: string;
  empty: string;
}

interface Props {
  data: LightsSnapshot | null;
  error: string | null;
  busyKey: string | null;
  dark: boolean;
  t: TvTheme;
  onToggle: (entityId: string, on: boolean) => void;
  onSetBrightness: (entityId: string, pct: number) => void;
  onSetKelvin: (entityId: string, kelvin: number) => void;
  onScene: (entityId: string) => void;
  onAllOff: () => void;
}

function TvRoomTile({
  room,
  busyKey,
  dark,
  t,
  onToggle,
  onSetBrightness,
  onSetKelvin,
}: {
  room: LightRoom;
  busyKey: string | null;
  dark: boolean;
  t: TvTheme;
  onToggle: (entityId: string, on: boolean) => void;
  onSetBrightness: (entityId: string, pct: number) => void;
  onSetKelvin: (entityId: string, kelvin: number) => void;
}) {
  const g = room.groupEntity;
  const [draft, setDraft] = useState<number | null>(null);
  const displayPct = draft ?? g.brightnessPct ?? (g.isOn ? 100 : 0);
  const isBusy = busyKey === g.entityId;

  const commit = () => {
    if (draft !== null) {
      const val = draft;
      setDraft(null);
      onSetBrightness(g.entityId, val);
    }
  };

  const activeCard = dark
    ? 'border-amber-400/80 bg-amber-950/40'
    : 'border-amber-400 bg-amber-50 shadow-sm';

  return (
    <div
      className={`rounded-2xl border-l-4 p-4 space-y-3 transition-colors ${
        g.isOn ? activeCard : `border-transparent ${t.cardPlain}`
      } ${!g.available ? 'opacity-50' : ''}`}
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={isBusy || !g.available}
          onClick={() => onToggle(g.entityId, !g.isOn)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left"
        >
          <span className="text-3xl shrink-0">{room.icon}</span>
          <span className="min-w-0">
            <span className={`block truncate text-xl font-semibold ${t.primary}`}>{room.name}</span>
            <span className={`block text-sm ${t.muted}`}>
              {!g.available ? 'Niet bereikbaar' : g.isOn ? `Aan · ${displayPct}%` : 'Uit'}
            </span>
          </span>
        </button>

        <button
          type="button"
          disabled={isBusy || !g.available}
          onClick={() => onToggle(g.entityId, !g.isOn)}
          aria-label={`${room.name} schakelen`}
          className={`h-9 w-16 shrink-0 rounded-full transition-colors disabled:opacity-40 ${
            g.isOn ? 'bg-amber-500' : dark ? 'bg-neutral-700' : 'bg-stone-300'
          }`}
        >
          <span
            className={`block h-7 w-7 rounded-full bg-white shadow transition-transform ${
              g.isOn ? 'translate-x-8' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {g.available && (
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={1}
            max={100}
            value={Math.max(1, displayPct)}
            disabled={isBusy}
            onChange={(e) => setDraft(Number(e.target.value))}
            onMouseUp={commit}
            onTouchEnd={commit}
            onKeyUp={commit}
            aria-label={`Helderheid ${room.name}`}
            className="flex-1 accent-amber-500 h-2.5 cursor-pointer"
          />
          {g.supportsColorTemp && (
            <div className="flex items-center gap-1.5 shrink-0">
              {WHITE_PRESETS.slice(1, 4).map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onSetKelvin(g.entityId, p.kelvin)}
                  title={p.label}
                  className="h-6 w-6 rounded-full border border-white/60 shadow-sm"
                  style={{ backgroundColor: p.swatch }}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function LightsScreen({
  data,
  error,
  busyKey,
  dark,
  t,
  onToggle,
  onSetBrightness,
  onSetKelvin,
  onScene,
  onAllOff,
}: Props) {
  if (error && !data) {
    return <p className={`rounded-2xl border border-dashed px-6 py-8 text-xl ${t.empty}`}>{error}</p>;
  }
  if (!data) {
    return <p className={`rounded-2xl border border-dashed px-6 py-8 text-xl ${t.empty}`}>Lichten laden…</p>;
  }

  const benedenZone = data.zones.find((z) => z.name.toLowerCase() === 'beneden');

  return (
    <div className="space-y-5">
      {/* Snelbalk: zones + Alles uit + Beneden-scènes */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {data.zones.map((zone) => (
            <button
              key={zone.entityId}
              type="button"
              disabled={busyKey === zone.entityId || !zone.available}
              onClick={() => onToggle(zone.entityId, !zone.isOn)}
              className={`rounded-2xl px-5 py-3 text-lg font-semibold transition-colors ${
                zone.isOn
                  ? 'bg-amber-500 text-white hover:bg-amber-600'
                  : dark
                    ? 'bg-neutral-900 text-neutral-200 hover:bg-neutral-800'
                    : 'bg-white text-stone-800 hover:bg-stone-50 shadow-sm'
              }`}
            >
              🏠 {zone.name} · {zone.isOn ? 'Aan' : 'Uit'}
            </button>
          ))}
          <button
            type="button"
            disabled={busyKey === 'all_off' || data.onCount === 0}
            onClick={onAllOff}
            className={`rounded-2xl px-5 py-3 text-lg font-semibold transition-colors disabled:opacity-40 ${
              dark
                ? 'bg-neutral-800 text-white hover:bg-neutral-700'
                : 'bg-stone-800 text-white hover:bg-stone-900'
            }`}
          >
            🌙 Alles uit ({data.onCount})
          </button>
        </div>

        {benedenZone && benedenZone.scenes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {benedenZone.scenes.map((sc) => (
              <button
                key={sc.entityId}
                type="button"
                disabled={busyKey === sc.entityId}
                onClick={() => onScene(sc.entityId)}
                className={`rounded-full px-4 py-2 text-base font-medium transition-colors ${
                  dark
                    ? 'bg-neutral-900 text-amber-300 border border-amber-500/30 hover:bg-neutral-800'
                    : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                }`}
              >
                ✨ {sc.shortName}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Kamers grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.rooms.map((room) => (
          <TvRoomTile
            key={room.id}
            room={room}
            busyKey={busyKey}
            dark={dark}
            t={t}
            onToggle={onToggle}
            onSetBrightness={onSetBrightness}
            onSetKelvin={onSetKelvin}
          />
        ))}
      </div>
    </div>
  );
}
