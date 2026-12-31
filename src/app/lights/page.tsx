'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useLights } from '@/lib/hooks/useLights';
import {
  COLOR_PRESETS,
  WHITE_PRESETS,
  type LightEntity,
  type LightRoom,
} from '@/lib/lights/shared';

function BrightnessSlider({
  entity,
  disabled,
  onCommit,
}: {
  entity: LightEntity;
  disabled: boolean;
  onCommit: (pct: number) => void;
}) {
  const [draft, setDraft] = useState<number | null>(null);
  const display = draft ?? entity.brightnessPct ?? (entity.isOn ? 100 : 0);

  const commit = () => {
    if (draft !== null) {
      const val = draft;
      setDraft(null);
      onCommit(val);
    }
  };

  return (
    <div className="flex items-center gap-2.5">
      <span className="text-xs text-gray-400">☀️</span>
      <input
        type="range"
        min={1}
        max={100}
        value={Math.max(1, display)}
        disabled={disabled || !entity.available}
        onChange={(e) => setDraft(Number(e.target.value))}
        onMouseUp={commit}
        onTouchEnd={commit}
        onKeyUp={commit}
        aria-label={`Helderheid ${entity.name}`}
        className="flex-1 accent-amber-500 h-2 cursor-pointer"
      />
      <span className="w-9 text-right text-xs font-semibold text-gray-600 tabular-nums">
        {entity.isOn || draft !== null ? `${display}%` : 'Uit'}
      </span>
    </div>
  );
}

function RoomCard({
  room,
  busyKey,
  onToggle,
  onSet,
  onScene,
}: {
  room: LightRoom;
  busyKey: string | null;
  onToggle: (entityId: string, on: boolean) => void;
  onSet: (
    entityId: string,
    opts: { brightnessPct?: number; kelvin?: number; rgb?: [number, number, number] },
  ) => void;
  onScene: (entityId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const g = room.groupEntity;
  const isBusy = busyKey === g.entityId;
  const hasMultiple = room.lights.length > 1;
  const glowColor = g.isOn && g.rgbColor ? `rgb(${g.rgbColor.join(',')})` : undefined;

  return (
    <Card
      className={`p-4 space-y-3 transition-colors ${
        g.isOn ? 'border-amber-300 bg-amber-50/40' : ''
      } ${!g.available ? 'opacity-60' : ''}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl border ${
              g.isOn ? 'border-amber-300 bg-amber-100' : 'border-gray-200 bg-gray-100'
            }`}
            style={glowColor ? { boxShadow: `0 0 12px ${glowColor}` } : undefined}
          >
            {room.icon}
          </span>
          <div className="min-w-0">
            <h3 className="font-bold text-gray-900 truncate">{room.name}</h3>
            <p className="text-xs text-gray-500">
              {!g.available
                ? 'Niet bereikbaar (schakelaar uit?)'
                : g.isOn
                  ? `Aan${g.brightnessPct !== null ? ` · ${g.brightnessPct}%` : ''}${g.colorTempKelvin ? ` · ${g.colorTempKelvin}K` : ''}`
                  : 'Uit'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isBusy || !g.available}
          onClick={() => onToggle(g.entityId, !g.isOn)}
          aria-label={`${room.name} ${g.isOn ? 'uitzetten' : 'aanzetten'}`}
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-40 ${
            g.isOn ? 'bg-amber-500' : 'bg-gray-300'
          }`}
        >
          <span
            className={`block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
              g.isOn ? 'translate-x-7' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Dimmer */}
      {g.available && (
        <BrightnessSlider
          entity={g}
          disabled={isBusy}
          onCommit={(pct) => onSet(g.entityId, { brightnessPct: pct })}
        />
      )}

      {/* Wit-tinten & kleurbolletjes */}
      {g.available && (g.supportsColorTemp || g.supportsColor) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {g.supportsColorTemp &&
            WHITE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                disabled={isBusy}
                onClick={() => onSet(g.entityId, { kelvin: p.kelvin })}
                title={`${p.label} (${p.kelvin}K)`}
                className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-medium text-gray-700 hover:border-amber-400"
              >
                <span
                  className="h-3 w-3 rounded-full border border-gray-300"
                  style={{ backgroundColor: p.swatch }}
                />
                {p.label}
              </button>
            ))}
          {g.supportsColor &&
            COLOR_PRESETS.map((c) => (
              <button
                key={c.label}
                type="button"
                disabled={isBusy}
                onClick={() => onSet(g.entityId, { rgb: c.rgb })}
                title={c.label}
                aria-label={`${room.name}: ${c.label}`}
                className="h-6 w-6 rounded-full border-2 border-white shadow-sm hover:scale-110 transition-transform"
                style={{ backgroundColor: c.hex }}
              />
            ))}
        </div>
      )}

      {/* Kamer-scènes */}
      {room.scenes.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-gray-100">
          {room.scenes.map((sc) => (
            <button
              key={sc.entityId}
              type="button"
              disabled={busyKey === sc.entityId}
              onClick={() => onScene(sc.entityId)}
              className="rounded-lg border border-amber-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
            >
              ✨ {sc.shortName}
            </button>
          ))}
        </div>
      )}

      {/* Individuele spots uitklappen (bv. Gang boven: spot 1, 2, 3) */}
      {hasMultiple && (
        <div className="pt-1 border-t border-gray-100">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-medium text-gray-500 hover:text-gray-800"
          >
            💡 {room.lights.length} losse lampen {expanded ? '▴' : '▾'}
          </button>
          {expanded && (
            <div className="mt-2.5 space-y-2.5">
              {room.lights.map((l) => (
                <div key={l.entityId} className="rounded-xl bg-white border border-gray-200 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-800 truncate">{l.name}</span>
                    <button
                      type="button"
                      disabled={busyKey === l.entityId || !l.available}
                      onClick={() => onToggle(l.entityId, !l.isOn)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        l.isOn ? 'bg-amber-500 text-white' : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      {!l.available ? 'Offline' : l.isOn ? 'Aan' : 'Uit'}
                    </button>
                  </div>
                  {l.available && (
                    <BrightnessSlider
                      entity={l}
                      disabled={busyKey === l.entityId}
                      onCommit={(pct) => onSet(l.entityId, { brightnessPct: pct })}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export default function LightsPage() {
  const { data, error, loading, busyKey, refetch, toggleLight, setLight, activateScene, turnAllOff } =
    useLights(true);
  const { toast } = useToast();

  const handleToggle = async (entityId: string, on: boolean) => {
    const err = await toggleLight(entityId, on);
    if (err) toast(err, 'error');
  };

  const handleSet = async (
    entityId: string,
    opts: { brightnessPct?: number; kelvin?: number; rgb?: [number, number, number] },
  ) => {
    const err = await setLight(entityId, opts);
    if (err) toast(err, 'error');
  };

  const handleScene = async (entityId: string) => {
    const err = await activateScene(entityId);
    if (err) toast(err, 'error');
    else toast('Scène geactiveerd');
  };

  const handleAllOff = async () => {
    const err = await turnAllOff();
    if (err) toast(err, 'error');
    else toast('Alle lichten uitgezet');
  };

  const benedenZone = data?.zones.find((z) => z.name.toLowerCase() === 'beneden');

  return (
    <div className="min-h-screen bg-amber-50/30 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-5">
        {/* Header */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-xl">
              💡
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-amber-950 truncate">Lichten</h1>
              <p className="text-xs text-amber-800/80 truncate">
                {data
                  ? data.onCount === 0
                    ? 'Alle kamers staan uit'
                    : `${data.onCount} van ${data.totalRoomCount} kamers branden`
                  : 'Philips Hue via Home Assistant'}
              </p>
            </div>
          </div>

          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            ↻ Vernieuwen
          </Button>
        </header>

        {loading ? (
          <Card className="py-12 flex flex-col items-center gap-3">
            <Spinner size="lg" />
            <p className="text-sm text-gray-500">Lichten ophalen uit Home Assistant…</p>
          </Card>
        ) : error && !data ? (
          <Card className="border-red-200 bg-red-50 space-y-2">
            <p className="text-sm font-semibold text-red-800">Kan lichten niet laden</p>
            <p className="text-xs text-red-700">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              Opnieuw proberen
            </Button>
          </Card>
        ) : data ? (
          <>
            {/* Snelknoppen: Alles uit + Beneden / Boven */}
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-gray-900">⚡ Snelbediening</h2>
                <Button
                  size="sm"
                  disabled={busyKey === 'all_off' || data.onCount === 0}
                  onClick={() => void handleAllOff()}
                  className="bg-slate-800 hover:bg-slate-900 text-xs"
                >
                  🌙 Alles uit
                </Button>
              </div>

              {data.zones.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {data.zones.map((zone) => (
                    <button
                      key={zone.entityId}
                      type="button"
                      disabled={busyKey === zone.entityId || !zone.available}
                      onClick={() => void handleToggle(zone.entityId, !zone.isOn)}
                      className={`rounded-xl border p-3 text-left transition-colors flex items-center justify-between gap-2 ${
                        zone.isOn
                          ? 'border-amber-300 bg-amber-100/70 text-amber-950'
                          : 'border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-sm">🏠 {zone.name}</p>
                        <p className="text-xs opacity-75">
                          {zone.isOn
                            ? `Aan${zone.brightnessPct !== null ? ` · ${zone.brightnessPct}%` : ''}`
                            : 'Uit'}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          zone.isOn ? 'bg-amber-500 text-white' : 'bg-gray-200 text-gray-600'
                        }`}
                      >
                        {zone.isOn ? 'Aan' : 'Uit'}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Sfeerscènes voor Beneden */}
              {benedenZone && benedenZone.scenes.length > 0 && (
                <div className="pt-2 border-t border-gray-100 space-y-1.5">
                  <p className="text-xs font-semibold text-gray-500">✨ Sfeer beneden</p>
                  <div className="flex flex-wrap gap-1.5">
                    {benedenZone.scenes.map((sc) => (
                      <button
                        key={sc.entityId}
                        type="button"
                        disabled={busyKey === sc.entityId}
                        onClick={() => void handleScene(sc.entityId)}
                        className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
                      >
                        {sc.shortName}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            {/* Kamers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.rooms.map((room) => (
                <RoomCard
                  key={room.id}
                  room={room}
                  busyKey={busyKey}
                  onToggle={(id, on) => void handleToggle(id, on)}
                  onSet={(id, opts) => void handleSet(id, opts)}
                  onScene={(id) => void handleScene(id)}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
