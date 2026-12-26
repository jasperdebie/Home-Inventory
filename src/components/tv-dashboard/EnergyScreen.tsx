import { EnergyFlowDiagram } from '@/components/energy/EnergyFlowDiagram';
import { BatteryCountdownBanner } from '@/components/energy/BatteryCountdownBanner';
import {
  computeApplianceAdvice,
  computeCarChargingEstimate,
  computeCostSummary,
  computeQuarterPeak,
  computeSelfConsumption,
  describeBatteryPower,
  describeCarCharging,
  formatAmount,
  formatEuro,
  formatPeakTimestamp,
  formatPower,
  formatSafePower,
  socBarColor,
  type AdviceLevel,
  type ApplianceAdvice,
  type CarSnapshot,
  type EnergySnapshot,
  type PeakGuardStatus,
  type QuarterPeakGuard,
  type SolarForecast,
} from '@/lib/energy/shared';

type EnergyTheme = {
  cardPlain: string;
  primary: string;
  strong: string;
  muted: string;
  subtle: string;
  heading: string;
  empty: string;
  track: string;
  red: string;
  amber: string;
  green: string;
};

function Tile({ label, value, sub, accent, t }: { label: string; value: string; sub?: string; accent?: string; t: EnergyTheme }) {
  return (
    <div className={`rounded-2xl px-5 py-4 ${t.cardPlain}`}>
      <div className={`text-base ${t.muted}`}>{label}</div>
      <div className={`mt-0.5 text-3xl font-semibold tabular-nums ${accent ?? t.primary}`}>{value}</div>
      {sub && <div className={`mt-0.5 text-sm ${t.subtle}`}>{sub}</div>}
    </div>
  );
}

function BatteryBarCard({ battery, t }: { battery: EnergySnapshot['battery']; t: EnergyTheme }) {
  const { socPercent, powerW, remainingKWh, capacityKWh, maxDischargeW, efficiencyPercent } = battery;
  const status = describeBatteryPower(powerW);
  const reserveNote = maxDischargeW === 0 ? ' · Piek-reserve' : '';

  return (
    <div className={`rounded-2xl px-6 py-4 ${t.cardPlain}`}>
      <div className="flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <span className={`text-3xl font-semibold tabular-nums ${t.strong}`}>
            {socPercent === null ? '–' : `${Math.round(socPercent)}%`}
          </span>
          <span className={`text-lg font-medium ${t[status.tone]}`}>
            {status.label}
            {reserveNote}
          </span>
        </div>
        {remainingKWh !== null && (
          <span className={`text-base tabular-nums ${t.muted}`}>
            {formatAmount(remainingKWh, 'kWh')}
            {capacityKWh !== null && ` / ${formatAmount(capacityKWh, 'kWh')}`}
          </span>
        )}
      </div>
      {socPercent !== null && (
        <div className={`mt-3 h-3.5 overflow-hidden rounded-full ${t.track}`}>
          <div
            className={`h-full rounded-full transition-all duration-700 ${socBarColor(socPercent)}`}
            style={{ width: `${Math.min(100, Math.max(0, socPercent))}%` }}
          />
        </div>
      )}
      {efficiencyPercent !== null && (
        <div className={`mt-2 text-sm ${t.subtle}`}>
          Rendement {Math.round(efficiencyPercent)}% · vandaag +{formatAmount(battery.chargedTodayKWh, 'kWh')} / −{formatAmount(battery.dischargedTodayKWh, 'kWh')}
        </div>
      )}
    </div>
  );
}

function CarCompactCard({
  car,
  carChargingHome,
  now,
  t,
}: {
  car: CarSnapshot;
  carChargingHome: boolean;
  now: Date;
  t: EnergyTheme;
}) {
  if (car.socPercent === null) return null;
  const status = describeCarCharging(car.charging, car.chargeState, car.chargePowerKw, carChargingHome);
  const eta = computeCarChargingEstimate(car, now);
  const border = carChargingHome || car.charging ? 'border-l-4 border-sky-500' : '';

  return (
    <div className={`rounded-2xl px-6 py-3.5 ${t.cardPlain} ${border}`}>
      <div className="flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <span className="text-xl">🚗</span>
          <span className={`text-2xl font-semibold tabular-nums ${t.strong}`}>{Math.round(car.socPercent)}%</span>
          {car.rangeKm !== null && (
            <span className={`text-lg font-medium tabular-nums ${t.primary}`}>{Math.round(car.rangeKm)} km</span>
          )}
          <span className={`text-base font-medium ${t[status.tone]}`}>{status.label}</span>
        </div>
        <span className={`text-sm tabular-nums ${t.muted}`}>
          {eta ? `Klaar ~${eta.etaLabel}` : car.name}
          {!eta && car.targetSocPercent !== null ? ` · doel ${Math.round(car.targetSocPercent)}%` : ''}
        </span>
      </div>
      <div className={`mt-2.5 h-2 overflow-hidden rounded-full ${t.track}`}>
        <div
          className={`h-full rounded-full transition-all duration-700 ${socBarColor(car.socPercent)}`}
          style={{ width: `${Math.min(100, Math.max(0, car.socPercent))}%` }}
        />
      </div>
    </div>
  );
}

function adviceColor(level: AdviceLevel, t: EnergyTheme): { text: string; border: string; icon: string } {
  switch (level) {
    case 'good':
      return { text: t.green, border: 'border-l-4 border-emerald-500', icon: '✅' };
    case 'wait':
      return { text: t.amber, border: 'border-l-4 border-amber-500', icon: '⏱️' };
    case 'caution':
      return { text: t.red, border: 'border-l-4 border-red-500', icon: '⚠️' };
    default:
      return { text: t.muted, border: '', icon: '💡' };
  }
}

function SolarCompactCard({
  solar,
  pvTodayKWh,
  advice,
  currentHour,
  t,
}: {
  solar: SolarForecast;
  pvTodayKWh: number | null;
  advice: ApplianceAdvice;
  currentHour: number;
  t: EnergyTheme;
}) {
  const style = adviceColor(advice.level, t);
  const maxW = Math.max(solar.peakW, 100);
  return (
    <div className={`rounded-2xl px-6 py-4 ${t.cardPlain} ${style.border}`}>
      <div className="flex items-start gap-3">
        <span className="text-xl">{style.icon}</span>
        <div className="min-w-0">
          <div className={`text-lg font-semibold ${style.text}`}>{advice.title}</div>
          <div className={`text-sm ${t.muted}`}>{advice.detail}</div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-3">
        <div>
          <div className={`text-sm ${t.muted}`}>Zon vandaag</div>
          <div className={`text-xl font-semibold tabular-nums ${t.primary}`}>{formatAmount(solar.todayTotalKWh, 'kWh')}</div>
          <div className={`text-xs ${t.subtle}`}>
            {pvTodayKWh !== null ? `echt ${formatAmount(pvTodayKWh, 'kWh', 2)}` : `nog ${formatAmount(solar.todayRemainingKWh, 'kWh')}`}
          </div>
        </div>
        <div>
          <div className={`text-sm ${t.muted}`}>Morgen</div>
          <div className={`text-xl font-semibold tabular-nums ${t.primary}`}>{formatAmount(solar.tomorrowTotalKWh, 'kWh')}</div>
          <div className={`text-xs ${t.subtle}`}>verwacht</div>
        </div>
        <div>
          <div className={`text-sm ${t.muted}`}>Beste uren</div>
          <div className={`text-xl font-semibold tabular-nums ${t.primary}`}>{solar.bestWindow ?? '–'}</div>
          {solar.peakW > 0 && <div className={`text-xs ${t.subtle}`}>piek ~{formatPower(solar.peakW)}</div>}
        </div>
      </div>

      {solar.hourlyToday.length > 0 && (
        <div className="mt-3 flex h-12 items-end gap-1.5">
          {solar.hourlyToday.map((slot) => {
            const pct = Math.max(12, Math.round((slot.watts / maxW) * 100));
            const isNow = slot.hour === currentHour;
            return (
              <div key={slot.hour} className="flex h-full flex-1 flex-col items-center justify-end gap-0.5">
                <div className="flex w-full flex-1 items-end">
                  <div
                    className={`w-full rounded-t ${isNow ? 'bg-amber-400' : 'bg-amber-500/45'}`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className={`text-[10px] tabular-nums ${isNow ? t.amber : t.subtle}`}>{slot.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function peakStatusMeta(status: PeakGuardStatus, t: EnergyTheme) {
  switch (status) {
    case 'exceeded':
      return { text: 'Nieuwe maandpiek!', textClass: t.red, bar: 'bg-red-500', projBar: 'bg-red-500/40', border: 'border-l-4 border-red-500' };
    case 'danger':
      return { text: 'Dreigt boven maandpiek te gaan!', textClass: t.red, bar: 'bg-red-500', projBar: 'bg-red-500/40', border: 'border-l-4 border-red-500' };
    case 'warning':
      return { text: 'Dicht bij maandpiek', textClass: t.amber, bar: 'bg-amber-500', projBar: 'bg-amber-500/40', border: 'border-l-4 border-amber-500' };
    default:
      return { text: 'Onder de maandpiek', textClass: t.green, bar: 'bg-emerald-500', projBar: 'bg-emerald-500/35', border: '' };
  }
}

function PeakGuardCard({
  guard,
  peakMonthW,
  peakMonthAt,
  extraMonthEur,
  t,
}: {
  guard: QuarterPeakGuard;
  peakMonthW: number | null;
  peakMonthAt: string | null;
  extraMonthEur: number | null;
  t: EnergyTheme;
}) {
  const meta = peakStatusMeta(guard.status, t);
  const currentPct = Math.min(100, (guard.currentDemandW / guard.referencePeakW) * 100);
  const projectedPct = Math.min(100, (guard.projectedPeakW / guard.referencePeakW) * 100);
  const peakAtLabel = formatPeakTimestamp(peakMonthAt);

  return (
    <div className={`rounded-2xl px-6 py-4 ${t.cardPlain} ${meta.border}`}>
      <div className="flex items-baseline justify-between gap-4">
        <div className={`text-lg font-medium ${meta.textClass}`}>📈 {meta.text}</div>
        <div className={`whitespace-nowrap text-base tabular-nums ${t.muted}`}>
          Nog {guard.remainingMinutes} min (tot {guard.quarterEndLabel})
        </div>
      </div>

      <div className={`relative mt-3 h-3.5 overflow-hidden rounded-full ${t.track}`}>
        <div
          className={`absolute inset-y-0 left-0 rounded-full transition-all duration-700 ${meta.projBar}`}
          style={{ width: `${projectedPct}%` }}
        />
        <div
          className={`relative h-full rounded-full transition-all duration-700 ${meta.bar}`}
          style={{ width: `${currentPct}%` }}
        />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-3">
        <div>
          <div className={`text-sm ${t.muted}`}>Voorspeld</div>
          <div className={`text-2xl font-semibold tabular-nums ${guard.status === 'danger' || guard.status === 'exceeded' ? t.red : t.primary}`}>
            {formatPower(guard.projectedPeakW)}
          </div>
          <div className={`text-xs ${t.subtle}`}>nu {formatPower(guard.currentDemandW)}</div>
        </div>
        <div>
          <div className={`text-sm ${t.muted}`}>Nog veilig</div>
          <div className={`text-2xl font-semibold tabular-nums ${t.primary}`}>
            {guard.maxSafePowerW === 0 ? '0 W' : formatSafePower(guard.maxSafePowerW)}
          </div>
          <div className={`text-xs ${t.subtle}`}>rest kwartier</div>
        </div>
        <div>
          <div className={`text-sm ${t.muted}`}>{guard.usingMinimumFloor ? 'Grens (min.)' : 'Maandpiek'}</div>
          <div className={`text-2xl font-semibold tabular-nums ${t.primary}`}>
            {formatPower(guard.referencePeakW)}
          </div>
          {guard.usingMinimumFloor && peakMonthW !== null ? (
            <div className={`text-xs ${t.subtle}`}>
              piek {formatPower(peakMonthW)}
              {peakAtLabel ? ` · ${peakAtLabel}` : ''}
            </div>
          ) : (
            <>
              {peakAtLabel && <div className={`text-xs ${t.subtle}`}>{peakAtLabel}</div>}
              {extraMonthEur !== null && extraMonthEur > 0.05 && (
                <div className={`text-xs ${t.amber}`}>+{formatEuro(extraMonthEur)}/mnd</div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function EnergyScreen({
  data,
  error,
  dark = true,
  t,
}: {
  data: EnergySnapshot | null;
  error: string | null;
  dark?: boolean;
  t: EnergyTheme;
}) {
  if (!data) {
    return (
      <p className={`rounded-2xl border border-dashed px-6 py-8 text-xl ${t.empty}`}>
        {error ?? 'Energiegegevens laden…'}
      </p>
    );
  }

  const { grid, battery, pv, solar } = data;
  const measuredAt = new Date(data.updatedAt);
  const updated = measuredAt.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const peakGuard = computeQuarterPeak(measuredAt, grid.averageDemandW, grid.powerW, grid.peakMonthW);
  const advice = computeApplianceAdvice(data, peakGuard, measuredAt.getHours());
  const costs = computeCostSummary(data);
  const selfConsumption = computeSelfConsumption(pv.todayKWh, grid.exportTodayKWh);

  return (
    <div className="grid grid-cols-1 content-start gap-6 landscape:grid-cols-12">
      {/* Linkerkolom: Live visuele energiestroom (zoals de huis-visualisatie) */}
      <div className="space-y-4 landscape:col-span-7">
        <EnergyFlowDiagram data={data} dark={dark} variant="tv" />
        <BatteryBarCard battery={battery} t={t} />
        <BatteryCountdownBanner action={battery.pendingAction} dark={dark} />
        {data.car && <CarCompactCard car={data.car} carChargingHome={data.carChargingHome} now={measuredAt} t={t} />}
      </div>

      {/* Rechterkolom: Kosten & Zelfconsumptie, Kwartierpiek-bewaker en Zonnevoorspelling */}
      <div className="space-y-4 landscape:col-span-5">
        <div className="grid grid-cols-2 gap-3">
          <Tile
            label="Kosten vandaag"
            value={formatEuro(costs.totalTodayEur)}
            sub={`stroom ${formatAmount(grid.importTodayKWh, 'kWh')} · gas ${formatEuro(costs.gasTodayEur)}`}
            t={t}
          />
          <Tile
            label="Zelf gebruikt"
            value={selfConsumption ? `${selfConsumption.percent}%` : '–'}
            sub={
              costs.solarSavedTodayEur !== null
                ? `${formatEuro(costs.solarSavedTodayEur)} uitgespaard`
                : 'van je zonnestroom'
            }
            accent={selfConsumption ? t.amber : undefined}
            t={t}
          />
        </div>

        {peakGuard ? (
          <PeakGuardCard
            guard={peakGuard}
            peakMonthW={grid.peakMonthW}
            peakMonthAt={grid.peakMonthAt}
            extraMonthEur={costs.capacityMonthExtraEur}
            t={t}
          />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Tile label="Piek deze maand" value={grid.peakMonthW === null ? '–' : formatPower(grid.peakMonthW)} t={t} />
            <Tile label="Huidig kwartier" value="–" t={t} />
          </div>
        )}

        {solar && (
          <SolarCompactCard
            solar={solar}
            pvTodayKWh={pv.todayKWh}
            advice={advice}
            currentHour={measuredAt.getHours()}
            t={t}
          />
        )}

        <p className={`text-sm ${error ? t.red : t.subtle}`}>
          {error ? `⚠️ ${error} · laatste gegevens van ${updated}` : `Bijgewerkt om ${updated}`}
        </p>
      </div>
    </div>
  );
}
