'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { EnergyFlowDiagram } from '@/components/energy/EnergyFlowDiagram';
import { BatteryCountdownBanner } from '@/components/energy/BatteryCountdownBanner';
import { InfoButton } from '@/components/energy/InfoButton';
import { EnergyChartsSection } from '@/components/energy/EnergyChartsSection';
import { EnergyMonthlySection } from '@/components/energy/EnergyMonthlySection';
import { useEnergy } from '@/lib/hooks/useEnergy';
import { useEnergyHistory } from '@/lib/hooks/useEnergyHistory';
import {
  computeApplianceAdvice,
  computeCarChargingEstimate,
  computeCarCostSplit,
  computeCostSummary,
  computeDayStrategy,
  computeDelayTimerAdvice,
  computeQuarterPeak,
  DEFAULT_BATTERY_PURCHASE_EUR,
  DEFAULT_BATTERY_START_MONTH,
  describeBatteryPower,
  describeCarCharging,
  DISCHARGE_PRESETS,
  ENERGY_AUTOMATIONS,
  ENERGY_TARIFFS,
  formatAmount,
  formatEuro,
  formatPeakTimestamp,
  formatPower,
  formatSafePower,
  getOfficialCregTariff,
  socBarColor,
  SOLAR_CONFIG,
  type AdviceLevel,
  type DayStrategyKind,
  type EnergyAutomationKey,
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

const STRATEGY_STYLE: Record<DayStrategyKind, { badge: string; icon: string }> = {
  cloudy: { badge: 'bg-slate-100 text-slate-700', icon: '☁️' },
  mixed: { badge: 'bg-amber-100 text-amber-800', icon: '⛅' },
  sunny: { badge: 'bg-emerald-100 text-emerald-800', icon: '☀️' },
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

function formatLastTriggered(iso: string | null): string {
  if (!iso) return 'Nog niet geactiveerd';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Nog niet geactiveerd';
  const today = new Date();
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  const time = date.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `Laatst actief: vandaag ${time}`;
  const day = date.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' });
  return `Laatst actief: ${day} ${time}`;
}

export default function EnergyPage() {
  const { data, error, loading, refreshing, refetch } = useEnergy(true);
  const { data: history, error: historyError, loading: historyLoading, refetch: refetchHistory } = useEnergyHistory(true);
  const { toast } = useToast();
  const [savingDischarge, setSavingDischarge] = useState<number | null>(null);
  const [savingBuffer, setSavingBuffer] = useState(false);
  const [savingCar, setSavingCar] = useState(false);
  const [savingAuto, setSavingAuto] = useState<EnergyAutomationKey | null>(null);
  const [customCregRate, setCustomCregRate] = useState<number | null>(null);
  const [editingCreg, setEditingCreg] = useState(false);
  const [cregInput, setCregInput] = useState('');
  const [batteryPriceEur, setBatteryPriceEur] = useState<number>(DEFAULT_BATTERY_PURCHASE_EUR);
  const [batteryStartMonth, setBatteryStartMonth] = useState<string>(DEFAULT_BATTERY_START_MONTH);

  useEffect(() => {
    try {
      const savedCreg = localStorage.getItem('energy:cregRateCustom');
      if (savedCreg) {
        const n = Number(savedCreg);
        if (Number.isFinite(n) && n > 0 && n < 2) setCustomCregRate(n);
      }
      const savedPrice = localStorage.getItem('energy:batteryPriceEur');
      if (savedPrice) {
        const p = Number(savedPrice);
        if (Number.isFinite(p) && p >= 100) setBatteryPriceEur(Math.round(p));
      }
      const savedStart = localStorage.getItem('energy:batteryStartMonth');
      if (savedStart && /^\d{4}-\d{2}$/.test(savedStart)) {
        setBatteryStartMonth(savedStart);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function updateCustomCregRate(value: number | null) {
    setCustomCregRate(value);
    try {
      if (value === null) localStorage.removeItem('energy:cregRateCustom');
      else localStorage.setItem('energy:cregRateCustom', String(value));
    } catch {
      // ignore
    }
  }

  function updateBatteryPriceEur(value: number) {
    setBatteryPriceEur(value);
    try {
      localStorage.setItem('energy:batteryPriceEur', String(value));
    } catch {
      // ignore
    }
  }

  function updateBatteryStartMonth(value: string) {
    setBatteryStartMonth(value);
    try {
      localStorage.setItem('energy:batteryStartMonth', value);
    } catch {
      // ignore
    }
  }

  function saveCregInput() {
    const parsed = Number(cregInput.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0 && parsed < 2) {
      updateCustomCregRate(Math.round(parsed * 10000) / 10000);
    }
    setEditingCreg(false);
  }

  const measuredAt = data ? new Date(data.updatedAt) : null;
  const officialCreg = getOfficialCregTariff(measuredAt ?? new Date());
  const cregRate = customCregRate ?? officialCreg.rateEurPerKWh;
  const cregRateLabel = `${(cregRate * 100).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} c€/kWh`;
  const batteryStatus = data ? describeBatteryPower(data.battery.powerW) : null;
  const carChargeStatus = data?.car
    ? describeCarCharging(data.car.charging, data.car.chargeState, data.car.chargePowerKw, data.carChargingHome)
    : null;
  const carEstimate = data && measuredAt ? computeCarChargingEstimate(data.car, measuredAt) : null;
  const carCostSplit = data ? computeCarCostSplit(data, cregRate) : null;
  const carUpdatedTime =
    data?.car?.lastUpdated && !Number.isNaN(Date.parse(data.car.lastUpdated))
      ? new Date(data.car.lastUpdated).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })
      : null;
  const updated = measuredAt
    ? measuredAt.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;
  const peakGuard =
    data && measuredAt
      ? computeQuarterPeak(measuredAt, data.grid.averageDemandW, data.grid.powerW, data.grid.peakMonthW)
      : null;
  const advice = data && measuredAt ? computeApplianceAdvice(data, peakGuard, measuredAt.getHours()) : null;
  const delayTimer = data && measuredAt ? computeDelayTimerAdvice(data, peakGuard, measuredAt) : null;
  const costs = data ? computeCostSummary(data) : null;
  const strategy = data ? computeDayStrategy(data) : null;
  const currentHour = measuredAt ? measuredAt.getHours() : -1;
  const peakAtLabel = data ? formatPeakTimestamp(data.grid.peakMonthAt) : null;
  const activeMaxDischargeW =
    data?.battery.maxDischargeW !== null && data?.battery.maxDischargeW !== undefined
      ? Math.round(data.battery.maxDischargeW)
      : null;

  async function applyDischargePreset(maxDischargeW: number, label: string) {
    setSavingDischarge(maxDischargeW);
    try {
      const res = await fetch('/api/energy/battery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maxDischargeW }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast(body.error ?? 'Batterijstand aanpassen mislukt', 'error');
      } else {
        toast(`✓ Batterij op ${label} gezet (${formatPower(maxDischargeW)})`);
        // Korte wachttijd zodat Modbus het register opnieuw inleest.
        setTimeout(() => void refetch(), 2500);
      }
    } catch {
      toast('Geen verbinding met de server', 'error');
    } finally {
      setSavingDischarge(null);
    }
  }

  async function toggleBufferCharge(start: boolean) {
    setSavingBuffer(true);
    try {
      const res = await fetch('/api/energy/battery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bufferCharge: start }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast(body.error ?? 'Piekbuffer schakelen mislukt', 'error');
      } else {
        toast(start ? '🔌 Piekbuffer bijladen gestart (800 W tot 40%)' : '✓ Bijladen gestopt · terug in Auto-modus');
        await refetch();
        setTimeout(() => void refetch(), 5000);
      }
    } catch {
      toast('Geen verbinding met de server', 'error');
    } finally {
      setSavingBuffer(false);
    }
  }

  async function toggleCarCharging(charging: boolean) {
    setSavingCar(true);
    try {
      const res = await fetch('/api/energy/battery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ carChargingHome: charging }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast(body.error ?? 'Auto-laadstatus aanpassen mislukt', 'error');
      } else {
        toast(
          charging
            ? '🚗 Auto aan het opladen · thuisbatterij beschermd (0 W)'
            : '✓ Auto opladen uit · normale batterijsturing hervat',
        );
        setTimeout(() => void refetch(), 1500);
      }
    } catch {
      toast('Geen verbinding met de server', 'error');
    } finally {
      setSavingCar(false);
    }
  }

  async function toggleAutomation(key: EnergyAutomationKey, label: string, enabled: boolean) {
    setSavingAuto(key);
    try {
      const res = await fetch('/api/energy/automations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, enabled }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast(body.error ?? 'Automatisering schakelen mislukt', 'error');
      } else {
        toast(`${enabled ? '✓ Aan:' : 'Uitgezet:'} ${label}`);
        await refetch();
      }
    } catch {
      toast('Geen verbinding met de server', 'error');
    } finally {
      setSavingAuto(null);
    }
  }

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
          <Button
            size="sm"
            variant="secondary"
            disabled={refreshing}
            onClick={() => {
              void refetch();
              void refetchHistory();
            }}
          >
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
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">⚡ Live energiestroom</h2>
                  <InfoButton infoKey="flow" />
                </div>
              </div>
              <EnergyFlowDiagram data={data} variant="app" />

              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🔋</span>
                    <span className="text-lg font-bold tabular-nums text-gray-900">
                      {data.battery.socPercent === null ? '–' : `${Math.round(data.battery.socPercent)}%`}
                    </span>
                    <span className={`text-sm font-medium ${TONE_CLASS[batteryStatus!.tone]}`}>
                      {batteryStatus!.label}
                    </span>
                    {data.battery.operatingMode && (
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                        {data.battery.operatingMode}
                      </span>
                    )}
                    <InfoButton infoKey="homeBattery" />
                  </div>
                  {data.battery.remainingKWh !== null && (
                    <span className="text-xs text-gray-500">
                      {formatAmount(data.battery.remainingKWh, 'kWh')}
                      {data.battery.capacityKWh !== null && ` / ${formatAmount(data.battery.capacityKWh, 'kWh')}`}
                      {data.battery.efficiencyPercent !== null &&
                        ` · rendement ${Math.round(data.battery.efficiencyPercent)}%`}
                    </span>
                  )}
                </div>
                {data.battery.socPercent !== null ? (
                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${socBarColor(data.battery.socPercent)}`}
                      style={{ width: `${Math.min(100, Math.max(0, data.battery.socPercent))}%` }}
                    />
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-gray-500">
                    Laadtoestand niet beschikbaar. Controleer de Marstek Modbus-integratie in Home Assistant.
                  </p>
                )}
              </Card>

              <BatteryCountdownBanner action={data.battery.pendingAction} onComplete={() => void refetch()} />

              <Card
                className={`space-y-3 p-4 ${
                  data.carChargingHome || data.car?.charging ? 'border-sky-300 bg-sky-50/70' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="text-2xl">🚗</span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-gray-900">
                          {data.car?.name ?? 'Auto aan het opladen (thuis)'}
                        </span>
                        <InfoButton infoKey="car" />
                        {data.carChargingHome && (
                          <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                            Thuisladen actief
                          </span>
                        )}
                        {data.car?.locked !== null && data.car?.locked !== undefined && (
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">
                            {data.car.locked ? '🔒 Vergrendeld' : '🔓 Ontgrendeld'}
                          </span>
                        )}
                      </div>
                      {carChargeStatus && (
                        <div className={`mt-0.5 text-xs font-medium ${TONE_CLASS[carChargeStatus.tone]}`}>
                          {carChargeStatus.label}
                          {data.car?.targetSocPercent !== null && data.car?.targetSocPercent !== undefined
                            ? ` · laaddoel ${Math.round(data.car.targetSocPercent)}%`
                            : ''}
                        </div>
                      )}
                      {carEstimate && (
                        <div className="mt-1 inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-sky-100/90 px-2 py-0.5 text-[11px] font-medium text-sky-900">
                          <span>⏱️ Klaar rond {carEstimate.etaLabel}</span>
                          <span className="text-sky-700">
                            (nog {carEstimate.durationLabel} · ~{formatAmount(carEstimate.remainingGridKWh, 'kWh', 1)})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-medium text-gray-600">Thuisladen</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={data.carChargingHome}
                      aria-label="Auto aan het opladen"
                      disabled={savingCar}
                      onClick={() => void toggleCarCharging(!data.carChargingHome)}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-40 ${
                        data.carChargingHome ? 'bg-sky-600' : 'bg-gray-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                          data.carChargingHome ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {data.car && data.car.socPercent !== null && (
                  <div className="space-y-2 border-t border-gray-100/90 pt-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-xl font-bold tabular-nums text-gray-900">
                          {Math.round(data.car.socPercent)}%
                        </span>
                        {data.car.rangeKm !== null && (
                          <span className="text-sm font-medium tabular-nums text-gray-700">
                            {Math.round(data.car.rangeKm)} km bereik
                          </span>
                        )}
                      </div>
                      {data.car.energyKWh !== null && (
                        <span className="text-xs tabular-nums text-gray-500">
                          {formatAmount(data.car.energyKWh, 'kWh')}
                          {data.car.capacityKWh !== null && ` / ${formatAmount(data.car.capacityKWh, 'kWh')}`}
                        </span>
                      )}
                    </div>
                    <div className="relative h-2.5 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${socBarColor(data.car.socPercent)}`}
                        style={{ width: `${Math.min(100, Math.max(0, data.car.socPercent))}%` }}
                      />
                      {data.car.targetSocPercent !== null && data.car.targetSocPercent < 100 && (
                        <div
                          className="absolute inset-y-0 w-0.5 bg-gray-500/70"
                          style={{ left: `${Math.min(100, Math.max(0, data.car.targetSocPercent))}%` }}
                          title={`Laaddoel ${Math.round(data.car.targetSocPercent)}%`}
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-400">
                      <span>
                        {data.car.mileageKm !== null
                          ? `${Math.round(data.car.mileageKm).toLocaleString('nl-BE')} km`
                          : ''}
                        {data.car.mileageKm !== null && data.car.outsideTempC !== null ? ' · ' : ''}
                        {data.car.outsideTempC !== null ? `buiten ${formatAmount(data.car.outsideTempC, '°C')}` : ''}
                      </span>
                      <span>
                        {data.car.chargedTodayKWh !== null && data.car.chargedTodayKWh >= 0.05
                          ? `vandaag ~${formatAmount(data.car.chargedTodayKWh, 'kWh', 1)} thuis geladen · `
                          : ''}
                        {carUpdatedTime
                          ? `VW-meting ${carUpdatedTime}${data.car.minutesAgo !== null ? ` (${data.car.minutesAgo} min geleden)` : ''}`
                          : 'VW EU Data Act (elke 15 min)'}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-xs text-gray-500">
                  {data.carChargingHome
                    ? 'Thuisbatterij gepauzeerd (0 W) zodat ze niet leegloopt in je bedrijfswagen · gaat automatisch uit na 2 min onder 1 kW of zodra VW stopt met laden.'
                    : 'Zet aan zodra je thuis inplugt (directe bescherming op 0 W), of laat het automatische VW-vangnet ingrijpen zodra AC-laden + > 1,2 kW thuisafname gedetecteerd wordt.'}
                </p>
              </Card>
            </section>

            <EnergyChartsSection
              history={history}
              loading={historyLoading}
              error={historyError}
              climate={data.climate}
            />

            {costs && (
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">💰 Kosten &amp; besparing</h2>
                    <InfoButton infoKey="costs" />
                  </div>
                  <span className="text-xs text-gray-400">{ENERGY_TARIFFS.contractLabel}</span>
                </div>
                <Card className="space-y-4 p-5">
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <div>
                      <div className="text-xs text-gray-500">Stroom vandaag</div>
                      <div className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                        {formatEuro(costs.electricityTodayEur)}
                      </div>
                      <div className="text-xs text-gray-400">
                        {formatAmount(data.grid.importTodayKWh, 'kWh')} afname
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">Gas vandaag</div>
                      <div className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                        {formatEuro(costs.gasTodayEur)}
                      </div>
                      <div className="text-xs text-gray-400">
                        {formatAmount(data.gas.todayM3, 'm³', 2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">Zon uitgespaard</div>
                      <div className="mt-0.5 text-xl font-bold tabular-nums text-emerald-700">
                        {formatEuro(costs.solarSavedTodayEur)}
                      </div>
                      <div className="text-xs text-gray-400">
                        {data.pv.todayKWh !== null ? `${formatAmount(data.pv.todayKWh, 'kWh', 2)} opgewekt` : 'vandaag'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">Capaciteit (maand)</div>
                      <div className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                        {costs.capacityMonthTotalEur !== null ? `${formatEuro(costs.capacityMonthTotalEur)}/mnd` : '–'}
                      </div>
                      <div className="text-xs text-amber-700">
                        {costs.capacityMonthExtraEur !== null && costs.capacityMonthExtraEur > 0.05
                          ? `basis ${formatEuro(costs.capacityMonthBaseEur)} + ${formatEuro(costs.capacityMonthExtraEur)} piek`
                          : `minimumforfait (2,5 kW)`}
                      </div>
                    </div>
                  </div>
                  {carCostSplit && (
                    <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-sky-900">🚗 Splitsing privé vs. werkgever (vandaag)</span>
                        {!editingCreg ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setCregInput(cregRate.toFixed(4).replace('.', ','));
                                setEditingCreg(true);
                              }}
                              className="text-[11px] font-medium text-sky-700 hover:underline"
                            >
                              {customCregRate !== null
                                ? `Aangepast: ${cregRateLabel}`
                                : `CREG ${officialCreg.quarterLabel}: ${cregRateLabel}`} · aanpassen
                            </button>
                            {customCregRate !== null && (
                              <button
                                type="button"
                                onClick={() => updateCustomCregRate(null)}
                                className="text-[11px] text-gray-500 hover:text-gray-700 hover:underline"
                              >
                                reset
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-sky-800">€</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={cregInput}
                              onChange={(e) => setCregInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveCregInput();
                                if (e.key === 'Escape') setEditingCreg(false);
                              }}
                              className="w-20 rounded-lg border border-sky-300 bg-white px-2 py-0.5 text-xs tabular-nums text-gray-900 focus:border-sky-500 focus:outline-none"
                              aria-label="CREG-tarief in euro per kWh"
                            />
                            <Button size="sm" variant="secondary" onClick={saveCregInput}>
                              OK
                            </Button>
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                        <div>
                          <div className="text-sky-800/80">Privé (huis)</div>
                          <div className="mt-0.5 text-base font-bold tabular-nums text-gray-900">
                            {formatEuro(carCostSplit.privateElectricityEur)}
                          </div>
                          <div className="text-[11px] text-gray-500">{formatAmount(carCostSplit.privateKWh, 'kWh', 1)}</div>
                        </div>
                        <div>
                          <div className="text-sky-800/80">Stroom auto (kost)</div>
                          <div className="mt-0.5 text-base font-bold tabular-nums text-gray-900">
                            {formatEuro(carCostSplit.evActualCostEur)}
                          </div>
                          <div className="text-[11px] text-gray-500">~{formatAmount(carCostSplit.evKWh, 'kWh', 1)} · eigen tarief</div>
                        </div>
                        <div>
                          <div className="text-sky-800/80">Vergoeding ID.7</div>
                          <div className="mt-0.5 text-base font-bold tabular-nums text-emerald-700">
                            +{formatEuro(carCostSplit.evReimbursedEur)}
                          </div>
                          <div className="text-[11px] text-gray-500">
                            {carCostSplit.evMarginEur > 0.01
                              ? `marge +${formatEuro(carCostSplit.evMarginEur)}`
                              : carCostSplit.evMarginEur < -0.01
                                ? `verschil ${formatEuro(carCostSplit.evMarginEur)}`
                                : 'gelijk aan kostprijs'}
                          </div>
                        </div>
                        <div>
                          <div className="text-sky-800/80">Netto zelf betalen</div>
                          <div className="mt-0.5 text-base font-bold tabular-nums text-sky-950">
                            {formatEuro(carCostSplit.netAfterReimbursementEur)}
                          </div>
                          <div className="text-[11px] text-gray-500">
                            {costs.electricityTodayEur !== null
                              ? `${formatEuro(costs.electricityTodayEur)} − ${formatEuro(carCostSplit.evReimbursedEur)}`
                              : 'na CREG-vergoeding'}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="border-t border-gray-100 pt-3 text-[11px] text-gray-400">
                    All-in incl. 6% btw (factuur Energie.be): 25,6 c€/kWh afname · 2,4 c€/kWh injectie · 79,0 c€/m³ gas · {formatEuro(ENERGY_TARIFFS.capacityPerKwYear)}/kW/jaar ({formatEuro(costs.capacityPerKwMonthEur)}/kW/mnd) · excl. vaste jaarkosten.
                  </div>
                </Card>
              </section>
            )}

            {strategy && (
              <section className="space-y-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">🧠 Slimme dagstrategie</h2>
                  <InfoButton infoKey="strategy" />
                </div>
                <Card className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STRATEGY_STYLE[strategy.kind].badge}`}
                    >
                      <span>{STRATEGY_STYLE[strategy.kind].icon}</span>
                      <span>{strategy.headline}</span>
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-sm text-gray-700">
                    {strategy.tips.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-0.5 text-amber-600">•</span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </section>
            )}

            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">🎛️ Batterij-sturing (Modbus TCP)</h2>
                  <InfoButton infoKey="batteryControl" />
                </div>
                <span className="text-xs text-gray-400">
                  {activeMaxDischargeW !== null ? `Max. ontladen: ${formatPower(activeMaxDischargeW)}` : 'Stand laden…'}
                </span>
              </div>
              <Card className="space-y-3 p-5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {DISCHARGE_PRESETS.map((preset) => {
                    const isActive = activeMaxDischargeW !== null && activeMaxDischargeW === preset.watts;
                    const isRecommended = strategy?.recommendedMaxDischargeW === preset.watts;
                    const busy = savingDischarge !== null;
                    return (
                      <button
                        key={preset.watts}
                        type="button"
                        disabled={busy}
                        onClick={() => void applyDischargePreset(preset.watts, preset.label)}
                        className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors disabled:opacity-50 ${
                          isActive
                            ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-400'
                            : 'border-gray-200 bg-white hover:border-amber-300 hover:bg-amber-50/40'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-gray-900">
                            {savingDischarge === preset.watts ? 'Instellen…' : preset.label}
                          </span>
                          {isActive ? (
                            <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                              Actief
                            </span>
                          ) : isRecommended ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Aanbevolen
                            </span>
                          ) : null}
                        </div>
                        <span className="mt-1 text-xs text-gray-500">{preset.shortDesc}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-gray-500">
                  Op <strong>Piek-reserve (0 W)</strong> pauzeert het ontladen zodat je huidige batterijlading bewaard blijft (zonne-overschot laadt wél nog gewoon bij). Bij &gt; 2,5 kW netafname opent de automatisering na 20s naar <strong>800 W</strong> en vergrendelt na 30s onder 1,2 kW weer terug.
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-gray-900">
                      {data.battery.bufferChargingActive ? '🔌 Piekbuffer is aan het bijladen (800 W)' : '🔌 Piekbuffer handmatig bijladen'}
                    </div>
                    <div className="text-xs text-gray-500">
                      Via Modbus TCP op 800 W — stopt automatisch bij 40% of bij &gt; 2,1 kW netafname.
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={data.battery.bufferChargingActive ? 'danger' : 'secondary'}
                    disabled={savingBuffer}
                    onClick={() => void toggleBufferCharge(!data.battery.bufferChargingActive)}
                  >
                    {savingBuffer
                      ? 'Bezig…'
                      : data.battery.bufferChargingActive
                        ? 'Stop bijladen'
                        : 'Laad nu bij (800 W)'}
                  </Button>
                </div>
              </Card>
            </section>

            <section className="space-y-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">📈 Kwartierpiek-bewaker</h2>
                <InfoButton infoKey="peakGuard" />
              </div>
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
                      {peakGuard.usingMinimumFloor && data.grid.peakMonthW !== null ? (
                        <div className="text-xs text-gray-400">
                          piek {formatPower(data.grid.peakMonthW)}
                          {peakAtLabel ? ` · ${peakAtLabel}` : ''}
                        </div>
                      ) : peakAtLabel ? (
                        <div className="text-xs text-gray-400">behaald {peakAtLabel}</div>
                      ) : null}
                    </div>
                  </div>

                  {history && history.topPeaks7d.length > 0 && (
                    <div className="mt-4 border-t border-gray-100 pt-3.5">
                      <div className="mb-2 flex items-center justify-between text-xs text-gray-500">
                        <span className="font-semibold text-gray-700">⚡ Top 5 kwartierpieken (laatste 7 dagen)</span>
                        <span className="text-[11px] text-gray-400">Fluvius 15-min gemiddelde</span>
                      </div>
                      <div className="space-y-1.5">
                        {history.topPeaks7d.map((p, idx) => {
                          const maxPeak = Math.max(peakGuard.referencePeakW, history.topPeaks7d[0].watts, 2500);
                          const pct = Math.min(100, Math.round((p.watts / maxPeak) * 100));
                          const overFloor = p.watts > 2500;
                          return (
                            <div key={p.ts} className="flex items-center gap-2.5 text-xs">
                              <span className="w-4 text-[11px] font-semibold tabular-nums text-gray-400">
                                {idx + 1}.
                              </span>
                              <span className="w-32 shrink-0 capitalize text-gray-600">{p.label}</span>
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                                <div
                                  className={`h-full rounded-full ${overFloor ? 'bg-amber-500' : 'bg-emerald-400'}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span
                                className={`w-16 shrink-0 text-right font-semibold tabular-nums ${
                                  overFloor ? 'text-amber-800' : 'text-gray-700'
                                }`}
                              >
                                {formatPower(p.watts)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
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
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">☀️ Zonnevoorspelling</h2>
                    <InfoButton infoKey="solarForecast" />
                  </div>
                  <span className="text-xs text-gray-400">
                    {formatAmount(data.solar.kwp, 'kWp')} · {SOLAR_CONFIG.orientationLabel} · {SOLAR_CONFIG.tiltDeg}°
                  </span>
                </div>
                <Card className="space-y-4 p-5">
                  <div className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3 ${ADVICE_STYLE[advice.level].box}`}>
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="text-lg">{ADVICE_STYLE[advice.level].icon}</span>
                      <div className="min-w-0">
                        <div className={`text-sm font-semibold ${ADVICE_STYLE[advice.level].title}`}>{advice.title}</div>
                        <div className="text-xs text-gray-600">{advice.detail}</div>
                      </div>
                    </div>
                    {delayTimer && (
                      <span
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/80 bg-white px-2.5 py-1 text-[11px] font-semibold tabular-nums text-amber-900"
                        title={delayTimer.detail}
                      >
                        ⏱️ {delayTimer.headline}
                      </span>
                    )}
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

            <EnergyMonthlySection
              battery={data.battery}
              history={history}
              batteryPurchaseEur={batteryPriceEur}
              batteryStartMonth={batteryStartMonth}
              onUpdateBatteryPurchaseEur={updateBatteryPriceEur}
              onUpdateBatteryStartMonth={updateBatteryStartMonth}
              onHistoryMutated={() => void refetchHistory()}
            />

            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">🤖 Automatisaties (Home Assistant)</h2>
                  <InfoButton infoKey="automations" />
                </div>
                <span className="text-xs text-gray-400">
                  {data.automations.filter((a) => a.enabled).length} van {ENERGY_AUTOMATIONS.length} actief
                </span>
              </div>
              <Card padding={false}>
                <ul className="divide-y divide-gray-100">
                  {ENERGY_AUTOMATIONS.map((def) => {
                    const status = data.automations.find((a) => a.key === def.key);
                    const enabled = status?.enabled === true;
                    const available = status?.enabled !== null && status?.enabled !== undefined;
                    const busy = savingAuto === def.key;
                    return (
                      <li key={def.key} className="flex items-start justify-between gap-4 px-5 py-4">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="mt-0.5 text-xl">{def.icon}</span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-gray-900">{def.label}</div>
                            <p className="mt-0.5 text-xs text-gray-500">{def.description}</p>
                            <div className="mt-1 text-[11px] text-gray-400">
                              {available ? formatLastTriggered(status?.lastTriggered ?? null) : 'Niet gevonden in Home Assistant'}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`${def.label} ${enabled ? 'uitzetten' : 'aanzetten'}`}
                          disabled={!available || busy}
                          onClick={() => void toggleAutomation(def.key, def.label, !enabled)}
                          className={`relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-40 ${
                            enabled ? 'bg-amber-500' : 'bg-gray-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              enabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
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
