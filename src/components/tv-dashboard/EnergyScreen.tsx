import { formatAmount, formatPower, type EnergySnapshot } from '@/lib/energy/shared';

// Ondergrens waaronder we vermogen als "in rust" beschouwen.
const IDLE_THRESHOLD_W = 15;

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

function socColor(soc: number): string {
  if (soc <= 15) return 'bg-red-500';
  if (soc <= 40) return 'bg-amber-500';
  return 'bg-emerald-500';
}

function GridCard({ powerW, t }: { powerW: number | null; t: EnergyTheme }) {
  let label = 'Niet beschikbaar';
  let color = t.muted;
  let icon = '⚡';
  if (powerW !== null) {
    if (powerW > IDLE_THRESHOLD_W) {
      label = 'Afname van het net';
      color = t.amber;
    } else if (powerW < -IDLE_THRESHOLD_W) {
      label = 'Teruglevering aan het net';
      color = t.green;
      icon = '☀️';
    } else {
      label = 'In balans';
      color = t.muted;
    }
  }
  return (
    <div className={`flex items-center gap-6 rounded-2xl px-6 py-6 ${t.cardPlain}`}>
      <span className="text-6xl">{icon}</span>
      <div className="min-w-0">
        <div className={`text-6xl font-light tabular-nums ${t.strong}`}>{powerW === null ? '–' : formatPower(powerW)}</div>
        <div className={`text-xl font-medium ${color}`}>{label}</div>
      </div>
    </div>
  );
}

function BatteryCard({ battery, t }: { battery: EnergySnapshot['battery']; t: EnergyTheme }) {
  const { socPercent, powerW, remainingKWh, capacityKWh } = battery;
  let status = 'Stand-by';
  let statusColor = t.muted;
  if (powerW !== null && powerW < -IDLE_THRESHOLD_W) {
    status = `Laden · ${formatPower(powerW)}`;
    statusColor = t.green;
  } else if (powerW !== null && powerW > IDLE_THRESHOLD_W) {
    status = `Ontladen · ${formatPower(powerW)}`;
    statusColor = t.amber;
  } else if (powerW === null) {
    status = 'Vermogen onbekend';
  }

  return (
    <div className={`rounded-2xl px-6 py-6 ${t.cardPlain}`}>
      <div className="flex items-center gap-6">
        <span className="text-6xl">🔋</span>
        <div className="min-w-0 flex-1">
          <div className={`text-6xl font-light tabular-nums ${t.strong}`}>
            {socPercent === null ? '–' : `${Math.round(socPercent)}%`}
          </div>
          <div className={`text-xl font-medium ${statusColor}`}>{status}</div>
        </div>
      </div>
      {socPercent !== null ? (
        <>
          <div className={`mt-5 h-4 overflow-hidden rounded-full ${t.track}`}>
            <div
              className={`h-full rounded-full transition-all duration-700 ${socColor(socPercent)}`}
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

export function EnergyScreen({ data, error, t }: { data: EnergySnapshot | null; error: string | null; t: EnergyTheme }) {
  if (!data) {
    return (
      <p className={`rounded-2xl border border-dashed px-6 py-8 text-xl ${t.empty}`}>
        {error ?? 'Energiegegevens laden…'}
      </p>
    );
  }

  const { grid, gas, battery } = data;
  const tariffLabel = grid.tariff === 1 ? 'Dagtarief' : grid.tariff === 2 ? 'Nachttarief' : null;
  const updated = new Date(data.updatedAt).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <div className="grid grid-cols-1 content-start gap-8 landscape:grid-cols-2">
      <div>
        <h2 className={`mb-4 text-2xl font-semibold ${t.heading}`}>🏠 Nu</h2>
        <div className="space-y-3">
          <GridCard powerW={grid.powerW} t={t} />
          <BatteryCard battery={battery} t={t} />
        </div>
      </div>

      <div>
        <h2 className={`mb-4 text-2xl font-semibold ${t.heading}`}>📅 Vandaag</h2>
        <div className="grid grid-cols-2 gap-3">
          <Tile label="Afgenomen" value={formatAmount(grid.importTodayKWh, 'kWh')} t={t} />
          <Tile label="Teruggeleverd" value={formatAmount(grid.exportTodayKWh, 'kWh')} t={t} />
          <Tile label="Batterij geladen" value={formatAmount(battery.chargedTodayKWh, 'kWh')} t={t} />
          <Tile label="Batterij ontladen" value={formatAmount(battery.dischargedTodayKWh, 'kWh')} t={t} />
          <Tile label="Gas" value={formatAmount(gas.todayM3, 'm³', 2)} t={t} />
          <Tile label="Tarief" value={tariffLabel ?? '–'} t={t} />
        </div>

        <h2 className={`mt-8 mb-4 text-2xl font-semibold ${t.heading}`}>📈 Capaciteitstarief</h2>
        <div className="grid grid-cols-2 gap-3">
          <Tile
            label="Piek deze maand"
            value={grid.peakMonthW === null ? '–' : formatPower(grid.peakMonthW)}
            t={t}
          />
          <Tile
            label="Huidig kwartier"
            value={grid.averageDemandW === null ? '–' : formatPower(grid.averageDemandW)}
            sub={grid.averageDemandW !== null && grid.peakMonthW !== null && grid.averageDemandW > grid.peakMonthW ? 'Boven de maandpiek!' : undefined}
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
