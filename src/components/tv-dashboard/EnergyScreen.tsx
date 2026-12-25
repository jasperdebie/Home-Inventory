import {
  computeApplianceAdvice,
  computeCostSummary,
  computeHousePower,
  computeQuarterPeak,
  computeSelfConsumption,
  describeBatteryPower,
  describeGridPower,
  describeHouseSources,
  formatAmount,
  formatEuro,
  formatPower,
  formatSafePower,
  formatTariff,
  socBarColor,
  type AdviceLevel,
  type ApplianceAdvice,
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

function Tile({ label, value, sub, t }: { label: string; value: string; sub?: string; t: EnergyTheme }) {
  return (
    <div className={`rounded-2xl px-5 py-4 ${t.cardPlain}`}>
      <div className={`text-lg ${t.muted}`}>{label}</div>
      <div className={`text-3xl font-semibold tabular-nums ${t.primary}`}>{value}</div>
      {sub && <div className={`text-base ${t.subtle}`}>{sub}</div>}
    </div>
  );
}

function GridCard({ powerW, t }: { powerW: number | null; t: EnergyTheme }) {
  const { label, tone, icon } = describeGridPower(powerW);
  return (
    <div className={`flex items-center gap-6 rounded-2xl px-6 py-6 ${t.cardPlain}`}>
      <span className="text-6xl">{icon}</span>
      <div className="min-w-0">
        <div className={`text-6xl font-light tabular-nums ${t.strong}`}>{powerW === null ? '–' : formatPower(powerW)}</div>
        <div className={`text-xl font-medium ${t[tone]}`}>{label}</div>
      </div>
    </div>
  );
}

function BatteryCard({ battery, t }: { battery: EnergySnapshot['battery']; t: EnergyTheme }) {
  const { socPercent, powerW, remainingKWh, capacityKWh } = battery;
  const status = describeBatteryPower(powerW);

  return (
    <div className={`rounded-2xl px-6 py-6 ${t.cardPlain}`}>
      <div className="flex items-center gap-6">
        <span className="text-6xl">🔋</span>
        <div className="min-w-0 flex-1">
          <div className={`text-6xl font-light tabular-nums ${t.strong}`}>
            {socPercent === null ? '–' : `${Math.round(socPercent)}%`}
          </div>
          <div className={`text-xl font-medium ${t[status.tone]}`}>{status.label}</div>
        </div>
      </div>
      {socPercent !== null ? (
        <>
          <div className={`mt-5 h-4 overflow-hidden rounded-full ${t.track}`}>
            <div
              className={`h-full rounded-full transition-all duration-700 ${socBarColor(socPercent)}`}
              style={{ width: `${Math.min(100, Math.max(0, socPercent))}%` }}
            />
          </div>
          {remainingKWh !== null && (
            <div className={`mt-2 text-lg ${t.muted}`}>
              {formatAmount(remainingKWh, 'kWh')}
              {capacityKWh !== null && ` van ${formatAmount(capacityKWh, 'kWh')}`} beschikbaar
            </div>
          )}
        </>
      ) : (
        <p className={`mt-4 rounded-xl border border-dashed px-4 py-3 text-lg ${t.empty}`}>
          Laadtoestand niet beschikbaar. Controleer de Marstek-integratie in Home Assistant.
        </p>
      )}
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

function SolarCard({
  solar,
  pvTodayKWh,
  advice,
  t,
}: {
  solar: SolarForecast;
  pvTodayKWh: number | null;
  advice: ApplianceAdvice;
  t: EnergyTheme;
}) {
  const style = adviceColor(advice.level, t);
  return (
    <div className={`rounded-2xl px-6 py-5 ${t.cardPlain} ${style.border}`}>
      <div className="flex items-start gap-3">
        <span className="text-2xl">{style.icon}</span>
        <div className="min-w-0">
          <div className={`text-xl font-semibold ${style.text}`}>{advice.title}</div>
          <div className={`text-base ${t.muted}`}>{advice.detail}</div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <div>
          <div className={`text-base ${t.muted}`}>Zon vandaag</div>
          <div className={`text-2xl font-semibold tabular-nums ${t.primary}`}>
            {formatAmount(solar.todayTotalKWh, 'kWh')}
          </div>
          <div className={`text-sm ${t.subtle}`}>
            {pvTodayKWh !== null
              ? `echt ${formatAmount(pvTodayKWh, 'kWh', 2)}`
              : `nog ${formatAmount(solar.todayRemainingKWh, 'kWh')}`}
          </div>
        </div>
        <div>
          <div className={`text-base ${t.muted}`}>Morgen</div>
          <div className={`text-2xl font-semibold tabular-nums ${t.primary}`}>
            {formatAmount(solar.tomorrowTotalKWh, 'kWh')}
          </div>
          <div className={`text-sm ${t.subtle}`}>verwacht</div>
        </div>
        <div>
          <div className={`text-base ${t.muted}`}>Beste uren</div>
          <div className={`text-2xl font-semibold tabular-nums ${t.primary}`}>
            {solar.bestWindow ?? '–'}
          </div>
          {solar.peakW > 0 && <div className={`text-sm ${t.subtle}`}>piek ~{formatPower(solar.peakW)}</div>}
        </div>
      </div>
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
  extraMonthEur,
  t,
}: {
  guard: QuarterPeakGuard;
  peakMonthW: number | null;
  extraMonthEur: number | null;
  t: EnergyTheme;
}) {
  const meta = peakStatusMeta(guard.status, t);
  const currentPct = Math.min(100, (guard.currentDemandW / guard.referencePeakW) * 100);
  const projectedPct = Math.min(100, (guard.projectedPeakW / guard.referencePeakW) * 100);

  return (
    <div className={`rounded-2xl px-6 py-5 ${t.cardPlain} ${meta.border}`}>
      <div className="flex items-baseline justify-between gap-4">
        <div className={`text-xl font-medium ${meta.textClass}`}>{meta.text}</div>
        <div className={`whitespace-nowrap text-lg tabular-nums ${t.muted}`}>
          Nog {guard.remainingMinutes} min (tot {guard.quarterEndLabel})
        </div>
      </div>

      <div className={`relative mt-4 h-4 overflow-hidden rounded-full ${t.track}`}>
        <div
          className={`absolute inset-y-0 left-0 rounded-full transition-all duration-700 ${meta.projBar}`}
          style={{ width: `${projectedPct}%` }}
        />
        <div
          className={`relative h-full rounded-full transition-all duration-700 ${meta.bar}`}
          style={{ width: `${currentPct}%` }}
        />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <div>
          <div className={`text-base ${t.muted}`}>Voorspeld</div>
          <div className={`text-2xl font-semibold tabular-nums ${guard.status === 'danger' || guard.status === 'exceeded' ? t.red : t.primary}`}>
            {formatPower(guard.projectedPeakW)}
          </div>
          <div className={`text-sm ${t.subtle}`}>nu {formatPower(guard.currentDemandW)}</div>
        </div>
        <div>
          <div className={`text-base ${t.muted}`}>Nog veilig</div>
          <div className={`text-2xl font-semibold tabular-nums ${t.primary}`}>
            {guard.maxSafePowerW === 0 ? '0 W' : formatSafePower(guard.maxSafePowerW)}
          </div>
          <div className={`text-sm ${t.subtle}`}>voor rest kwartier</div>
        </div>
        <div>
          <div className={`text-base ${t.muted}`}>{guard.usingMinimumFloor ? 'Grens (min.)' : 'Maandpiek'}</div>
          <div className={`text-2xl font-semibold tabular-nums ${t.primary}`}>
            {formatPower(guard.referencePeakW)}
          </div>
          {guard.usingMinimumFloor && peakMonthW !== null ? (
            <div className={`text-sm ${t.subtle}`}>piek {formatPower(peakMonthW)}</div>
          ) : extraMonthEur !== null && extraMonthEur > 0.05 ? (
            <div className={`text-sm ${t.amber}`}>+{formatEuro(extraMonthEur)}/mnd</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function EnergyScreen({ data, error, t }: { data: EnergySnapshot | null; error: string | null; t: EnergyTheme }) {
  if (!data) {
    return (
      <p className={`rounded-2xl border border-dashed px-6 py-8 text-xl ${t.empty}`}>
        {error ?? 'Energiegegevens laden…'}
      </p>
    );
  }

  const { grid, gas, battery, pv, solar } = data;
  const measuredAt = new Date(data.updatedAt);
  const updated = measuredAt.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const peakGuard = computeQuarterPeak(measuredAt, grid.averageDemandW, grid.powerW, grid.peakMonthW);
  const advice = computeApplianceAdvice(data, peakGuard, measuredAt.getHours());
  const costs = computeCostSummary(data);
  const batteryOnline = battery.socPercent !== null;
  const housePowerW = computeHousePower(grid.powerW, pv.powerW, battery.powerW, batteryOnline);
  const houseSources = describeHouseSources(grid.powerW, pv.powerW, battery.powerW, batteryOnline);
  const selfConsumption = computeSelfConsumption(pv.todayKWh, grid.exportTodayKWh);

  return (
    <div className="grid grid-cols-1 content-start gap-8 landscape:grid-cols-2">
      <div>
        <h2 className={`mb-4 text-2xl font-semibold ${t.heading}`}>🏠 Nu</h2>
        <div className="space-y-3">
          <GridCard powerW={grid.powerW} t={t} />
          <div className="grid grid-cols-2 gap-3">
            <Tile
              label="☀️ Zonnepanelen"
              value={pv.powerW === null ? '0 W' : formatPower(pv.powerW)}
              sub={pv.todayKWh !== null ? `${formatAmount(pv.todayKWh, 'kWh', 2)} vandaag` : undefined}
              t={t}
            />
            <Tile
              label="🏡 Totaal verbruik huis"
              value={housePowerW === null ? '–' : formatPower(housePowerW)}
              sub={houseSources}
              t={t}
            />
          </div>
          <BatteryCard battery={battery} t={t} />
        </div>

        {solar && (
          <>
            <h2 className={`mt-8 mb-4 text-2xl font-semibold ${t.heading}`}>☀️ Zonnevoorspelling</h2>
            <SolarCard solar={solar} pvTodayKWh={pv.todayKWh} advice={advice} t={t} />
          </>
        )}
      </div>

      <div>
        <h2 className={`mb-4 text-2xl font-semibold ${t.heading}`}>📈 Kwartierpiek-bewaker</h2>
        {peakGuard ? (
          <PeakGuardCard
            guard={peakGuard}
            peakMonthW={grid.peakMonthW}
            extraMonthEur={costs.capacityMonthExtraEur}
            t={t}
          />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Tile label="Piek deze maand" value={grid.peakMonthW === null ? '–' : formatPower(grid.peakMonthW)} t={t} />
            <Tile label="Huidig kwartier" value="–" t={t} />
          </div>
        )}

        <h2 className={`mt-8 mb-4 text-2xl font-semibold ${t.heading}`}>📅 Vandaag</h2>
        <div className="grid grid-cols-2 gap-3">
          <Tile
            label="Zon opgewekt"
            value={formatAmount(pv.todayKWh, 'kWh', 2)}
            sub={selfConsumption ? `${selfConsumption.percent}% zelf gebruikt` : undefined}
            t={t}
          />
          <Tile
            label="Afgenomen"
            value={formatAmount(grid.importTodayKWh, 'kWh')}
            sub={costs.electricityTodayEur !== null ? formatEuro(costs.electricityTodayEur) : undefined}
            t={t}
          />
          <Tile label="Teruggeleverd" value={formatAmount(grid.exportTodayKWh, 'kWh')} t={t} />
          <Tile label="Batterij geladen" value={formatAmount(battery.chargedTodayKWh, 'kWh')} t={t} />
          <Tile label="Batterij ontladen" value={formatAmount(battery.dischargedTodayKWh, 'kWh')} t={t} />
          <Tile
            label="Gas"
            value={formatAmount(gas.todayM3, 'm³', 2)}
            sub={costs.gasTodayEur !== null ? `${formatEuro(costs.gasTodayEur)} · ${formatTariff(grid.tariff)}` : formatTariff(grid.tariff)}
            t={t}
          />
        </div>

        <p className={`mt-6 text-base ${error ? t.red : t.subtle}`}>
          {error ? `⚠️ ${error} · laatste gegevens van ${updated}` : `Bijgewerkt om ${updated}`}
        </p>
      </div>
    </div>
  );
}
