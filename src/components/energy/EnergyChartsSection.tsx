'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { InfoButton } from '@/components/energy/InfoButton';
import {
  formatAmount,
  formatEuro,
  formatPower,
  type EnergyHistorySnapshot,
  type EnergySnapshot,
} from '@/lib/energy/shared';

type ChartTab = '24h' | '7d' | 'gas';

type Props = {
  history: EnergyHistorySnapshot | null;
  loading: boolean;
  error: string | null;
  climate: EnergySnapshot['climate'];
};

export function EnergyChartsSection({ history, loading, error, climate }: Props) {
  const [tab, setTab] = useState<ChartTab>('24h');
  const [selectedHourIdx, setSelectedHourIdx] = useState<number | null>(null);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);

  const hourly = history?.hourly24h ?? [];
  const daily = history?.daily7d ?? [];

  const activeHour =
    hourly.length > 0 ? hourly[selectedHourIdx !== null && selectedHourIdx < hourly.length ? selectedHourIdx : hourly.length - 1] : null;
  const activeDay =
    daily.length > 0 ? daily[selectedDayIdx !== null && selectedDayIdx < daily.length ? selectedDayIdx : daily.length - 1] : null;

  const maxHourKWh = Math.max(0.5, ...hourly.map((h) => Math.max(h.importKWh, h.pvKWh)));
  const maxDayEur = Math.max(1, ...daily.map((d) => Math.max(0, d.electricityEur) + d.gasEur));
  const maxHourGas = Math.max(0.2, ...hourly.map((h) => h.gasM3));

  const temps24 = hourly.map((h) => h.outdoorTempC).filter((t): t is number => t !== null);
  const minTemp = temps24.length > 0 ? Math.floor(Math.min(...temps24) - 1) : 0;
  const maxTemp = temps24.length > 0 ? Math.ceil(Math.max(...temps24) + 1) : 20;
  const tempSpan = Math.max(2, maxTemp - minTemp);

  const gas24Total = hourly.reduce((s, h) => s + h.gasM3, 0);
  const heatingHours24 = hourly.filter((h) => h.gasM3 >= 0.02).length;
  const weekElectricityEur = daily.reduce((s, d) => s + d.electricityEur, 0);
  const weekGasEur = daily.reduce((s, d) => s + d.gasEur, 0);
  const weekGasM3 = daily.reduce((s, d) => s + d.gasM3, 0);
  const weekPvKWh = daily.reduce((s, d) => s + d.pvKWh, 0);

  // Polyline voor batterij SOC (0–100%) op de 24u-grafiek.
  const socPoints = hourly
    .map((h, i) => {
      if (h.batterySocMean === null) return null;
      const x = ((i + 0.5) / Math.max(1, hourly.length)) * 100;
      const y = 100 - Math.min(100, Math.max(0, h.batterySocMean));
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .filter((p): p is string => p !== null);

  // Polyline voor buitentemperatuur op de Gas-grafiek.
  const tempPoints = hourly
    .map((h, i) => {
      if (h.outdoorTempC === null) return null;
      const x = ((i + 0.5) / Math.max(1, hourly.length)) * 100;
      const y = 100 - ((h.outdoorTempC - minTemp) / tempSpan) * 85 - 7;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .filter((p): p is string => p !== null);

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">📊 Verloop &amp; verwarming</h2>
          <InfoButton infoKey="charts" />
        </div>
        <div className="inline-flex rounded-xl border border-gray-200 bg-white p-0.5 text-xs">
          {(
            [
              { id: '24h', label: '24 uur' },
              { id: '7d', label: '7 dagen' },
              { id: 'gas', label: '🔥 Gas & warmte' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                tab === item.id ? 'bg-amber-500 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <Card className="space-y-4 p-5">
        {loading && !history ? (
          <div className="py-8 text-center text-sm text-gray-400">Historiek laden uit Home Assistant…</div>
        ) : !history ? (
          <div className="py-6 text-center text-sm text-gray-500">{error ?? 'Geen historiek beschikbaar.'}</div>
        ) : tab === '24h' ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-sky-500" />
                  Afname (kWh)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" />
                  Zon (kWh)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3.5 rounded-full bg-emerald-500" />
                  Batterij (%)
                </span>
              </div>
              <span className="tabular-nums text-gray-400">Max {formatAmount(maxHourKWh, 'kWh', 1)}/u</span>
            </div>

            {hourly.length > 0 ? (
              <div className="relative">
                <div className="relative flex h-36 items-end gap-1 pt-2">
                  {/* Batterij SOC overlay-lijn */}
                  {socPoints.length >= 2 && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      <polyline
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="2"
                        vectorEffect="non-scaling-stroke"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={socPoints.join(' ')}
                      />
                    </svg>
                  )}

                  {hourly.map((slot, idx) => {
                    const impPct = slot.importKWh > 0 ? Math.max(4, Math.round((slot.importKWh / maxHourKWh) * 100)) : 0;
                    const pvPct = slot.pvKWh > 0 ? Math.max(4, Math.round((slot.pvKWh / maxHourKWh) * 100)) : 0;
                    const isSelected = activeHour?.ts === slot.ts;
                    return (
                      <button
                        key={slot.ts}
                        type="button"
                        onClick={() => setSelectedHourIdx(idx)}
                        onMouseEnter={() => setSelectedHourIdx(idx)}
                        className={`group flex h-full flex-1 flex-col items-center justify-end rounded-t transition-colors ${
                          isSelected ? 'bg-amber-50/90' : 'hover:bg-gray-50'
                        }`}
                        title={`${slot.label}: afname ${slot.importKWh} kWh, zon ${slot.pvKWh} kWh`}
                      >
                        <div className="flex h-full w-full items-end justify-center gap-0.5 px-0.5">
                          <div
                            className={`w-full rounded-t-xs transition-all ${isSelected ? 'bg-sky-600' : 'bg-sky-400/85'}`}
                            style={{ height: `${impPct}%` }}
                          />
                          {pvPct > 0 && (
                            <div
                              className="w-full rounded-t-xs bg-amber-400 transition-all"
                              style={{ height: `${pvPct}%` }}
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* X-as labels elke 3 uur */}
                <div className="mt-1.5 flex items-center justify-between text-[10px] tabular-nums text-gray-400">
                  {hourly.map((slot, idx) => (
                    <span key={slot.ts} className="flex-1 text-center">
                      {idx % 3 === 0 || idx === hourly.length - 1 ? slot.label : ''}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-gray-400">Nog geen uurlijkse data beschikbaar.</p>
            )}

            {activeHour && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-gray-900">Uur {activeHour.label}</span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums text-gray-600">
                  <span>Afname <strong>{formatAmount(activeHour.importKWh, 'kWh', 2)}</strong></span>
                  {activeHour.pvKWh > 0 && (
                    <span className="text-amber-700">Zon <strong>{formatAmount(activeHour.pvKWh, 'kWh', 2)}</strong></span>
                  )}
                  {activeHour.batterySocMean !== null && (
                    <span className="text-emerald-700">Batterij <strong>{Math.round(activeHour.batterySocMean)}%</strong></span>
                  )}
                  {activeHour.gasM3 > 0 && (
                    <span className="text-orange-700">Gas <strong>{formatAmount(activeHour.gasM3, 'm³', 2)}</strong></span>
                  )}
                  {activeHour.peakW !== null && activeHour.peakW > 0 && (
                    <span>Piek <strong>{formatPower(activeHour.peakW)}</strong></span>
                  )}
                </div>
              </div>
            )}
          </>
        ) : tab === '7d' ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <div className="text-xs text-gray-500">Totaal 7 dagen</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-gray-900">
                  {formatEuro(weekElectricityEur + weekGasEur)}
                </div>
                <div className="text-[11px] text-gray-400">stroom + gas</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Stroom 7d</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-sky-700">
                  {formatEuro(weekElectricityEur)}
                </div>
                <div className="text-[11px] text-gray-400">
                  {formatAmount(daily.reduce((s, d) => s + d.importKWh, 0), 'kWh', 1)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Gas 7d</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-orange-700">
                  {formatEuro(weekGasEur)}
                </div>
                <div className="text-[11px] text-gray-400">{formatAmount(weekGasM3, 'm³', 1)}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Zon 7d</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-amber-600">
                  {formatAmount(weekPvKWh, 'kWh', 1)}
                </div>
                <div className="text-[11px] text-gray-400">opgewekt</div>
              </div>
            </div>

            {daily.length > 0 && (
              <div className="flex h-36 items-end gap-2 pt-4">
                {daily.map((day, idx) => {
                  const elec = Math.max(0, day.electricityEur);
                  const total = elec + day.gasEur;
                  const totalPct = total > 0 ? Math.max(8, Math.round((total / maxDayEur) * 100)) : 4;
                  const elecShare = total > 0 ? (elec / total) * 100 : 100;
                  const isSelected = activeDay?.date === day.date;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setSelectedDayIdx(idx)}
                      onMouseEnter={() => setSelectedDayIdx(idx)}
                      className={`flex h-full flex-1 flex-col items-center justify-end gap-1 rounded-xl p-1 transition-colors ${
                        isSelected ? 'bg-amber-50 ring-1 ring-amber-200' : 'hover:bg-gray-50'
                      }`}
                    >
                      <span className="text-[10px] font-medium tabular-nums text-gray-600">{formatEuro(total)}</span>
                      <div className="flex w-full max-w-[36px] flex-1 items-end">
                        <div
                          className="flex w-full flex-col-reverse overflow-hidden rounded-t-md"
                          style={{ height: `${totalPct}%` }}
                        >
                          <div className="w-full bg-sky-500" style={{ height: `${elecShare}%` }} />
                          <div className="w-full bg-orange-400" style={{ height: `${100 - elecShare}%` }} />
                        </div>
                      </div>
                      <span className={`text-[10px] capitalize ${isSelected ? 'font-bold text-amber-900' : 'text-gray-500'}`}>
                        {day.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-4 text-[11px] text-gray-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-sky-500" />
                Stroom (€)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-orange-400" />
                Gas (€)
              </span>
            </div>

            {activeDay && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 px-3.5 py-2.5 text-xs">
                <span className="font-semibold capitalize text-gray-900">{activeDay.label}</span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums text-gray-600">
                  <span>Stroom <strong>{formatAmount(activeDay.importKWh, 'kWh', 1)}</strong> ({formatEuro(activeDay.electricityEur)})</span>
                  <span>Gas <strong>{formatAmount(activeDay.gasM3, 'm³', 2)}</strong> ({formatEuro(activeDay.gasEur)})</span>
                  {activeDay.pvKWh > 0 && (
                    <span className="text-amber-700">Zon <strong>{formatAmount(activeDay.pvKWh, 'kWh', 2)}</strong></span>
                  )}
                  {activeDay.avgOutdoorTempC !== null && (
                    <span>Buiten <strong>{formatAmount(activeDay.avgOutdoorTempC, '°C', 1)}</strong></span>
                  )}
                  {activeDay.peakW !== null && activeDay.peakW > 0 && (
                    <span>Piek <strong>{formatPower(activeDay.peakW)}</strong></span>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          /* Tab: Gas & verwarming (#5) */
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <div className="text-xs text-gray-500">Binnen (Hal)</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-gray-900">
                  {formatAmount(climate.indoorTempC, '°C', 1)}
                </div>
                <div className="text-[11px] text-gray-400">live sensor</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Buitentemperatuur</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-sky-700">
                  {formatAmount(climate.outdoorTempC, '°C', 1)}
                </div>
                <div className="text-[11px] text-gray-400">
                  {temps24.length > 0 ? `24u: ${Math.round(Math.min(...temps24))}°–${Math.round(Math.max(...temps24))}°` : 'actueel'}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Gas (laatste 24u)</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-orange-700">
                  {formatAmount(gas24Total, 'm³', 2)}
                </div>
                <div className="text-[11px] text-gray-400">{formatEuro(gas24Total * 0.7903)}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Ketel actief</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-gray-900">
                  {heatingHours24} / {hourly.length || 24}u
                </div>
                <div className="text-[11px] text-gray-400">uren met gasverbruik</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-orange-400" />
                  Gas per uur (m³)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3.5 rounded-full bg-sky-500" />
                  Buitentemp (°C)
                </span>
              </div>
              <span className="tabular-nums text-gray-400">Max {formatAmount(maxHourGas, 'm³', 2)}/u</span>
            </div>

            {hourly.length > 0 && (
              <div className="relative">
                <div className="relative flex h-36 items-end gap-1 pt-2">
                  {tempPoints.length >= 2 && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      <polyline
                        fill="none"
                        stroke="#0ea5e9"
                        strokeWidth="2"
                        vectorEffect="non-scaling-stroke"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={tempPoints.join(' ')}
                      />
                    </svg>
                  )}

                  {hourly.map((slot, idx) => {
                    const gasPct = slot.gasM3 > 0 ? Math.max(6, Math.round((slot.gasM3 / maxHourGas) * 100)) : 0;
                    const isSelected = activeHour?.ts === slot.ts;
                    return (
                      <button
                        key={slot.ts}
                        type="button"
                        onClick={() => setSelectedHourIdx(idx)}
                        onMouseEnter={() => setSelectedHourIdx(idx)}
                        className={`flex h-full flex-1 flex-col items-center justify-end rounded-t transition-colors ${
                          isSelected ? 'bg-orange-50' : 'hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex h-full w-full items-end px-0.5">
                          <div
                            className={`w-full rounded-t-xs transition-all ${isSelected ? 'bg-orange-500' : 'bg-orange-400/85'}`}
                            style={{ height: `${gasPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] tabular-nums text-gray-400">
                  {hourly.map((slot, idx) => (
                    <span key={slot.ts} className="flex-1 text-center">
                      {idx % 3 === 0 || idx === hourly.length - 1 ? slot.label : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {activeHour && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-orange-50/70 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-gray-900">Uur {activeHour.label}</span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums text-gray-700">
                  <span>Gas <strong>{formatAmount(activeHour.gasM3, 'm³', 2)}</strong> ({formatEuro(activeHour.gasM3 * 0.7903)})</span>
                  {activeHour.outdoorTempC !== null && (
                    <span className="text-sky-700">Buiten <strong>{formatAmount(activeHour.outdoorTempC, '°C', 1)}</strong></span>
                  )}
                  {activeHour.indoorTempC !== null && (
                    <span>Hal <strong>{formatAmount(activeHour.indoorTempC, '°C', 1)}</strong></span>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
