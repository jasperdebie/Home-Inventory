'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useEnergy } from '@/lib/hooks/useEnergy';
import {
  computeApplianceAdvice,
  computeHousePower,
  computeQuarterPeak,
  computeSelfConsumption,
  describeBatteryPower,
  describeGridPower,
  describeHouseSources,
  formatAmount,
  formatPower,
  formatSafePower,
  formatTariff,
  socBarColor,
  SOLAR_CONFIG,
  type AdviceLevel,
  type PeakGuardStatus,
  type PowerTone,
} from '@/lib/energy/shared';

const TONE_CLASS: Record<PowerTone, string> = {
  muted: 'text-gray-500',
  amber: 'text-amber-700',
  green: 'text-emerald-600',
};

const PEAK_META: Record<
  PeakGuardStatus,
  { badge: string; label: string; bar: string; projBar: string; border: string }
> = {
  ok: {
    badge: 'bg-emerald-100 text-emerald-800',
    label: 'Onder de maandpiek',
    bar: 'bg-emerald-500',
    projBar: 'bg-emerald-200',
    border: '',
  },
  warning: {
    badge: 'bg-amber-100 text-amber-800',
    label: 'Dicht bij maandpiek',
    bar: 'bg-amber-500',
    projBar: 'bg-amber-200',
    border: 'border-amber-300',
  },
  danger: {
    badge: 'bg-red-100 text-red-700',
    label: 'Dreigt boven maandpiek te gaan!',
    bar: 'bg-red-500',
    projBar: 'bg-red-200',
    border: 'border-red-300',
  },
  exceeded: {
    badge: 'bg-red-600 text-white',
    label: 'Nieuwe maandpiek!',
    bar: 'bg-red-600',
    projBar: 'bg-red-200',
    border: 'border-red-400',
  },
};

const ADVICE_STYLE: Record<AdviceLevel, { box: string; title: string; icon: string }> = {
  good: { box: 'bg-emerald-50 border-emerald-200', title: 'text-emerald-900', icon: '✅' },
  wait: { box: 'bg-amber-50 border-amber-200', title: 'text-amber-900', icon: '⏱️' },
  caution: { box: 'bg-red-50 border-red-200', title: 'text-red-900', icon: '⚠️' },
  neutral: { box: 'bg-gray-50 border-gray-200', title: 'text-gray-800', icon: '💡' },
};

function MetricCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card>
      <div className="text-sm text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-gray-400">{sub}</div>}
    </Card>
  );
}

export default function EnergyPage() {
  const { data, error, loading, refreshing, refetch } = useEnergy(true);

  const measuredAt = data ? new Date(data.updatedAt) : null;
  const gridStatus = data ? describeGridPower(data.grid.powerW) : null;
  const batteryStatus = data ? describeBatteryPower(data.battery.powerW) : null;
  const updated = measuredAt
    ? measuredAt.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;
  const peakGuard =
    data && measuredAt
      ? computeQuarterPeak(measuredAt, data.grid.averageDemandW, data.grid.powerW, data.grid.peakMonthW)
      : null;
  const advice = data && measuredAt ? computeApplianceAdvice(data, peakGuard, measuredAt.getHours()) : null;
  const currentHour = measuredAt ? measuredAt.getHours() : -1;
  const batteryOnline = data !== null && data.battery.socPercent !== null;
  const housePowerW = data
    ? computeHousePower(data.grid.powerW, data.pv.powerW, data.battery.powerW, batteryOnline)
    : null;
  const houseSources = data
    ? describeHouseSources(data.grid.powerW, data.pv.powerW, data.battery.powerW, batteryOnline)
    : '';
  const selfConsumption = data ? computeSelfConsumption(data.pv.todayKWh, data.grid.exportTodayKWh) : null;
  const pvActive = data !== null && data.pv.powerW !== null && data.pv.powerW > 0;

  return (
    <div className="min-h-screen bg-amber-50/40 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-6">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-xl">⚡</span>
            <h1 className="text-2xl font-bold text-amber-900">Energiebeheer</h1>
          </div>
          <Button size="sm" variant="secondary" disabled={refreshing} onClick={() => void refetch()}>
            {refreshing ? 'Bezig…' : '↻ Vernieuwen'}
          </Button>
        </header>

        {loading && !data ? (
          <div className="flex justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : !data ? (
          <Card>
            <p className="text-sm text-red-600">{error ?? 'Energiegegevens niet beschikbaar.'}</p>
          </Card>
        ) : (
          <>
            <section className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">🏠 Nu</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Card className="flex items-center gap-4 p-5">
                  <span className="text-4xl">{gridStatus?.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-medium uppercase tracking-wide text-gray-400">Net (P1-meter)</div>
                    <div className="text-3xl font-bold tabular-nums text-gray-900">
                      {data.grid.powerW === null ? '–' : formatPower(data.grid.powerW)}
                    </div>
                    <div className={`text-sm font-medium ${TONE_CLASS[gridStatus!.tone]}`}>{gridStatus!.label}</div>
                  </div>
                </Card>

                <Card className="flex items-center gap-4 p-5">
                  <span className="text-4xl">☀️</span>
                  <div className="min-w-0">
                    <div className="text-xs font-medium uppercase tracking-wide text-gray-400">Zonnepanelen (SMA)</div>
                    <div className="text-3xl font-bold tabular-nums text-gray-900">
                      {data.pv.powerW === null ? '0 W' : formatPower(data.pv.powerW)}
                    </div>
                    <div className={`text-sm font-medium ${pvActive ? 'text-emerald-600' : 'text-gray-500'}`}>
                      {data.pv.todayKWh !== null
                        ? `${formatAmount(data.pv.todayKWh, 'kWh', 2)} vandaag${selfConsumption ? ` · ${selfConsumption.percent}% eigen gebruik` : ''}`
                        : pvActive
                          ? 'Produceert zonnestroom'
                          : 'In rust'}
                    </div>
                  </div>
                </Card>

                <Card className="flex items-center gap-4 p-5">
                  <span className="text-4xl">🏡</span>
                  <div className="min-w-0">
                    <div className="text-xs font-medium uppercase tracking-wide text-gray-400">Totaal verbruik huis</div>
                    <div className="text-3xl font-bold tabular-nums text-gray-900">
                      {housePowerW === null ? '–' : formatPower(housePowerW)}
                    </div>
                    <div className="text-sm text-gray-500">{houseSources}</div>
                  </div>
                </Card>

                <Card className="p-5">
                  <div className="flex items-center gap-4">
                    <span className="text-4xl">🔋</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium uppercase tracking-wide text-gray-400">Thuisbatterij</div>
                      <div className="text-3xl font-bold tabular-nums text-gray-900">
                        {data.battery.socPercent === null ? '–' : `${Math.round(data.battery.socPercent)}%`}
                      </div>
                      <div className={`text-sm font-medium ${TONE_CLASS[batteryStatus!.tone]}`}>
                        {batteryStatus!.label}
                      </div>
                    </div>
                  </div>

                  {data.battery.socPercent !== null ? (
                    <>
                      <div className="mt-4 h-3 overflow-hidden rounded-full bg-gray-100">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${socBarColor(data.battery.socPercent)}`}
                          style={{ width: `${Math.min(100, Math.max(0, data.battery.socPercent))}%` }}
                        />
                      </div>
                      {data.battery.remainingKWh !== null && (
                        <div className="mt-2 text-xs text-gray-500">
                          {formatAmount(data.battery.remainingKWh, 'kWh')}
                          {data.battery.capacityKWh !== null && ` van ${formatAmount(data.battery.capacityKWh, 'kWh')}`} beschikbaar
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="mt-3 rounded-lg border border-dashed border-gray-200 px-3 py-2 text-xs text-gray-500">
                      Laadtoestand niet beschikbaar. Controleer de Marstek-integratie in Home Assistant.
                    </p>
                  )}
                </Card>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">📈 Kwartierpiek-bewaker</h2>
              {peakGuard ? (
                <Card className={`p-5 ${PEAK_META[peakGuard.status].border}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${PEAK_META[peakGuard.status].badge}`}
                    >
                      {PEAK_META[peakGuard.status].label}
                    </span>
                    <span className="text-xs font-medium tabular-nums text-gray-500">
                      Nog {peakGuard.remainingMinutes} min in dit kwartier (tot {peakGuard.quarterEndLabel})
                    </span>
                  </div>

                  <div className="relative mt-4 h-3.5 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`absolute inset-y-0 left-0 rounded-full transition-all duration-700 ${PEAK_META[peakGuard.status].projBar}`}
                      style={{ width: `${Math.min(100, (peakGuard.projectedPeakW / peakGuard.referencePeakW) * 100)}%` }}
                    />
                    <div
                      className={`relative h-full rounded-full transition-all duration-700 ${PEAK_META[peakGuard.status].bar}`}
                      style={{ width: `${Math.min(100, (peakGuard.currentDemandW / peakGuard.referencePeakW) * 100)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-400">
                    <span>Donker = al verbruikt · Licht = verwacht einde kwartier</span>
                    <span>Grens: {formatPower(peakGuard.referencePeakW)}</span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3 border-t border-gray-100 pt-4">
                    <div>
                      <div className="text-xs text-gray-500">Voorspelde piek</div>
                      <div
                        className={`mt-0.5 text-xl font-bold tabular-nums ${
                          peakGuard.status === 'danger' || peakGuard.status === 'exceeded'
                            ? 'text-red-600'
                            : 'text-gray-900'
                        }`}
                      >
                        {formatPower(peakGuard.projectedPeakW)}
                      </div>
                      <div className="text-xs text-gray-400">nu {formatPower(peakGuard.currentDemandW)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">Nog veilig te trekken</div>
                      <div className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                        {peakGuard.maxSafePowerW === 0 ? '0 W' : formatSafePower(peakGuard.maxSafePowerW)}
                      </div>
                      <div className="text-xs text-gray-400">rest van dit kwartier</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">
                        {peakGuard.usingMinimumFloor ? 'Grens (min. forfait)' : 'Maandpiek'}
                      </div>
                      <div className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                        {formatPower(peakGuard.referencePeakW)}
                      </div>
                      {peakGuard.usingMinimumFloor && data.grid.peakMonthW !== null && (
                        <div className="text-xs text-gray-400">huidige piek {formatPower(data.grid.peakMonthW)}</div>
                      )}
                    </div>
                  </div>
                </Card>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <MetricCard
                    label="Piek deze maand"
                    value={data.grid.peakMonthW === null ? '–' : formatPower(data.grid.peakMonthW)}
                  />
                  <MetricCard label="Huidig kwartier" value="–" />
                </div>
              )}
            </section>

            {data.solar && advice && (
              <section className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">☀️ Zonnevoorspelling</h2>
                  <span className="text-xs text-gray-400">
                    {formatAmount(data.solar.kwp, 'kWp')} · {SOLAR_CONFIG.orientationLabel} · {SOLAR_CONFIG.tiltDeg}°
                  </span>
                </div>
                <Card className="space-y-4 p-5">
                  <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${ADVICE_STYLE[advice.level].box}`}>
                    <span className="text-lg">{ADVICE_STYLE[advice.level].icon}</span>
                    <div className="min-w-0">
                      <div className={`text-sm font-semibold ${ADVICE_STYLE[advice.level].title}`}>{advice.title}</div>
                      <div className="text-xs text-gray-600">{advice.detail}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <div className="text-xs text-gray-500">Vandaag verwacht</div>
                      <div className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                        {formatAmount(data.solar.todayTotalKWh, 'kWh')}
                      </div>
                      <div className="text-xs text-gray-400">
                        {data.pv.todayKWh !== null
                          ? `echt ${formatAmount(data.pv.todayKWh, 'kWh', 2)}`
                          : `nog ${formatAmount(data.solar.todayRemainingKWh, 'kWh')}`}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">Morgen verwacht</div>
                      <div className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                        {formatAmount(data.solar.tomorrowTotalKWh, 'kWh')}
                      </div>
                      <div className="text-xs text-gray-400">volle dag</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">Beste uren</div>
                      <div className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                        {data.solar.bestWindow ?? '–'}
                      </div>
                      {data.solar.peakW > 0 && (
                        <div className="text-xs text-gray-400">piek ~{formatPower(data.solar.peakW)}</div>
                      )}
                    </div>
                  </div>

                  {data.solar.hourlyToday.length > 0 && (
                    <div className="border-t border-gray-100 pt-4">
                      <div className="mb-2 flex items-center justify-between text-xs text-gray-400">
                        <span>Verwachte zon per uur (vandaag)</span>
                        <span>
                          {data.pv.powerW !== null
                            ? `nu echt ${formatPower(data.pv.powerW)}`
                            : `nu ~${formatPower(data.solar.currentEstW)}`}
                        </span>
                      </div>
                      <div className="flex h-24 items-end gap-1.5">
                        {data.solar.hourlyToday.map((slot) => {
                          const maxW = Math.max(data.solar!.peakW, 100);
                          const heightPct = Math.max(8, Math.round((slot.watts / maxW) * 100));
                          const isNow = slot.hour === currentHour;
                          const isPast = slot.hour < currentHour;
                          return (
                            <div key={slot.hour} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                              <span className="text-[10px] tabular-nums text-gray-400">{slot.watts}</span>
                              <div className="flex w-full flex-1 items-end">
                                <div
                                  className={`w-full rounded-t-md transition-all ${
                                    isNow ? 'bg-amber-500' : isPast ? 'bg-amber-200/70' : 'bg-amber-300'
                                  }`}
                                  style={{ height: `${heightPct}%` }}
                                  title={`${slot.label}: ~${slot.watts} W`}
                                />
                              </div>
                              <span
                                className={`text-[10px] tabular-nums ${
                                  isNow ? 'font-bold text-amber-800' : 'text-gray-400'
                                }`}
                              >
                                {slot.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </Card>
              </section>
            )}

            <section className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">📅 Vandaag</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <MetricCard
                  label="Zon opgewekt"
                  value={formatAmount(data.pv.todayKWh, 'kWh', 2)}
                  sub={selfConsumption ? `${selfConsumption.percent}% zelf gebruikt` : undefined}
                />
                <MetricCard label="Afgenomen" value={formatAmount(data.grid.importTodayKWh, 'kWh')} />
                <MetricCard label="Teruggeleverd" value={formatAmount(data.grid.exportTodayKWh, 'kWh')} />
                <MetricCard label="Batterij geladen" value={formatAmount(data.battery.chargedTodayKWh, 'kWh')} />
                <MetricCard label="Batterij ontladen" value={formatAmount(data.battery.dischargedTodayKWh, 'kWh')} />
                <MetricCard
                  label="Gas"
                  value={formatAmount(data.gas.todayM3, 'm³', 2)}
                  sub={formatTariff(data.grid.tariff)}
                />
              </div>
            </section>

            <p className={`text-xs ${error ? 'text-red-600' : 'text-gray-400'}`}>
              {error
                ? `⚠️ ${error} · laatste gegevens van ${updated}`
                : `Bijgewerkt om ${updated} · ververst automatisch elke 15 seconden`}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
