// Home Assistant-entiteiten voor het Energie-scherm op het TV-dashboard.
// Pas hier aan als een entity_id in Home Assistant verandert.
export const ENERGY_ENTITIES = {
  // HomeWizard P1-meter. Vermogen: positief = afname van het net, negatief = injectie.
  gridPower: 'sensor.p1_meter_power',
  gridAverageDemand: 'sensor.p1_meter_average_demand',
  gridPeakMonth: 'sensor.p1_meter_peak_demand_current_month',
  gridTariff: 'sensor.p1_meter_tariff',
  gridImport: 'sensor.p1_meter_energy_import',
  gridExport: 'sensor.p1_meter_energy_export',
  gas: 'sensor.gas_meter_gas',

  // Marstek Venus E 3.0 (integratie "Marstek Local").
  batterySoc: 'sensor.venuse_3_0_battery_soc',
  batteryRemaining: 'sensor.venuse_3_0_battery_remaining_capacity',
  batteryCapacity: 'sensor.venuse_3_0_battery_capacity',
  // Netto batterijvermogen: positief = ontladen, negatief = laden.
  batteryNetPower: 'sensor.energy_battery_fitnessruimte_venuse_3_0_marstek_discharging_power_fitnessruimte_venuse_3_0_marstek_charging_power_net_power',
  batteryChargingPower: 'sensor.fitnessruimte_venuse_3_0_marstek_charging_power',
  batteryDischargingPower: 'sensor.fitnessruimte_venuse_3_0_marstek_discharging_power',
  batteryCharged: 'sensor.fitnessruimte_venuse_3_0_marstek_charged_energy',
  batteryDischarged: 'sensor.fitnessruimte_venuse_3_0_marstek_discharged_energy',

  // SMA Sunny Boy 1.5 (integratie "SMA Solar").
  pvPower: 'sensor.sn_1930103307_grid_power',
  pvDailyYieldWh: 'sensor.sn_1930103307_daily_yield',
  pvTotalYieldKWh: 'sensor.sn_1930103307_total_yield',
} as const;

export type EnergyEntityKey = keyof typeof ENERGY_ENTITIES;

// Tellers waarvan we het verbruik "vandaag" berekenen (stand nu - stand om middernacht).
export const DAILY_COUNTERS = [
  'gridImport',
  'gridExport',
  'gas',
  'batteryCharged',
  'batteryDischarged',
  'pvTotalYieldKWh',
] as const satisfies readonly EnergyEntityKey[];

// Standaard zonnepanelen-configuratie voor de zonnevoorspelling (Open-Meteo GTI).
// Azimut volgens Open-Meteo: 0 = Zuid, -90 = Oost, 90 = West, 180 = Noord.
export const SOLAR_CONFIG = {
  kwp: 1.5,
  tiltDeg: 35,
  azimuthDeg: 0,
  orientationLabel: 'Zuid',
  // Typische systeemrendementsfactor (omvormer-, kabel- en temperatuurverliezen).
  performanceRatio: 0.86,
} as const;

export type SolarHourEstimate = {
  hour: number;
  label: string;
  watts: number;
};

export type SolarForecast = {
  kwp: number;
  todayTotalKWh: number;
  todayRemainingKWh: number;
  tomorrowTotalKWh: number;
  currentEstW: number;
  peakW: number;
  bestWindow: string | null;
  bestWindowStartHour: number | null;
  hourlyToday: SolarHourEstimate[];
};

export type EnergySnapshot = {
  updatedAt: string;
  grid: {
    powerW: number | null;
    averageDemandW: number | null;
    peakMonthW: number | null;
    tariff: number | null;
    importTodayKWh: number | null;
    exportTodayKWh: number | null;
  };
  gas: {
    todayM3: number | null;
  };
  battery: {
    socPercent: number | null;
    powerW: number | null;
    remainingKWh: number | null;
    capacityKWh: number | null;
    chargedTodayKWh: number | null;
    dischargedTodayKWh: number | null;
  };
  pv: {
    powerW: number | null;
    todayKWh: number | null;
  };
  solar: SolarForecast | null;
};

const nl = (value: number, digits: number) =>
  value.toLocaleString('nl-BE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function formatPower(watts: number): string {
  const abs = Math.abs(watts);
  return abs < 1000 ? `${Math.round(abs)} W` : `${nl(abs / 1000, 2)} kW`;
}

export function formatAmount(value: number | null, unit: string, digits = 1): string {
  return value === null ? '–' : `${nl(value, digits)} ${unit}`;
}

// Ondergrens waaronder we vermogen als "in rust" beschouwen.
export const IDLE_THRESHOLD_W = 15;

export type PowerTone = 'muted' | 'amber' | 'green';

export function describeGridPower(powerW: number | null): { label: string; tone: PowerTone; icon: string } {
  if (powerW === null) return { label: 'Niet beschikbaar', tone: 'muted', icon: '⚡' };
  if (powerW > IDLE_THRESHOLD_W) return { label: 'Afname van het net', tone: 'amber', icon: '⚡' };
  if (powerW < -IDLE_THRESHOLD_W) return { label: 'Teruglevering aan het net', tone: 'green', icon: '☀️' };
  return { label: 'In balans', tone: 'muted', icon: '⚡' };
}

export function describeBatteryPower(powerW: number | null): { label: string; tone: PowerTone } {
  if (powerW === null) return { label: 'Vermogen onbekend', tone: 'muted' };
  if (powerW < -IDLE_THRESHOLD_W) return { label: `Laden · ${formatPower(powerW)}`, tone: 'green' };
  if (powerW > IDLE_THRESHOLD_W) return { label: `Ontladen · ${formatPower(powerW)}`, tone: 'amber' };
  return { label: 'Stand-by', tone: 'muted' };
}

export function formatTariff(tariff: number | null): string {
  if (tariff === 1) return 'Dagtarief';
  if (tariff === 2) return 'Nachttarief';
  return '–';
}

export function socBarColor(soc: number): string {
  if (soc <= 15) return 'bg-red-500';
  if (soc <= 40) return 'bg-amber-500';
  return 'bg-emerald-500';
}

// Minimumforfait capaciteitstarief in Vlaanderen (Fluvius): 2,5 kW.
export const MIN_CAPACITY_PEAK_W = 2500;
const QUARTER_SECONDS = 15 * 60;

export type PeakGuardStatus = 'ok' | 'warning' | 'danger' | 'exceeded';

export type QuarterPeakGuard = {
  /** Resterende seconden in het huidige klokkwartier (:00/:15/:30/:45). */
  remainingSeconds: number;
  /** Resterende minuten (naar boven afgerond, 1–15). */
  remainingMinutes: number;
  /** Einde van het huidige kwartier, bv. "12:00". */
  quarterEndLabel: string;
  /** Referentiepiek: max(2500 W, maandpiek). */
  referencePeakW: number;
  /** True als de maandpiek onder het Vlaamse minimum van 2,5 kW zit. */
  usingMinimumFloor: boolean;
  /** Huidige lopende kwartierstand (Fluvius OBIS 1-0:1.4.0). */
  currentDemandW: number;
  /** Voorspelde eindstand van dit kwartier bij gelijkblijvend verbruik. */
  projectedPeakW: number;
  /** Maximaal constant vermogen (W) dat je nog veilig kan trekken in de rest van dit kwartier. */
  maxSafePowerW: number;
  status: PeakGuardStatus;
};

/**
 * Berekent de kwartierpiek-voorspelling voor een Fluvius digitale meter.
 * Op Fluvius-meters (DSMR 5.0 BE) is `average_demand` het cumulatieve kwartier-equivalent:
 * E_verbruikt_in_kwartier / 0.25h. Het start op 0 W bij :00/:15/:30/:45 en loopt op met
 * P_afname * dt / 900s. Teruglevering (powerW < 0) verlaagt de piek niet.
 */
export function computeQuarterPeak(
  now: Date,
  averageDemandW: number | null,
  powerW: number | null,
  peakMonthW: number | null,
): QuarterPeakGuard | null {
  if (averageDemandW === null) return null;

  const minutesInQuarter = now.getMinutes() % 15;
  const elapsedSeconds = minutesInQuarter * 60 + now.getSeconds();
  const remainingSeconds = Math.max(0, QUARTER_SECONDS - elapsedSeconds);
  const remainingMinutes = Math.max(1, Math.ceil(remainingSeconds / 60));

  const quarterEnd = new Date(now.getTime() + remainingSeconds * 1000);
  const quarterEndLabel = quarterEnd.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });

  const usingMinimumFloor = peakMonthW === null || peakMonthW < MIN_CAPACITY_PEAK_W;
  const referencePeakW = Math.max(MIN_CAPACITY_PEAK_W, peakMonthW ?? 0);
  const currentDemandW = Math.max(0, averageDemandW);
  const gridImportW = Math.max(0, powerW ?? 0);

  const remainingFraction = remainingSeconds / QUARTER_SECONDS;
  const projectedPeakW = currentDemandW + gridImportW * remainingFraction;

  const remainingBudgetW = referencePeakW - currentDemandW;
  const maxSafePowerW =
    remainingBudgetW <= 0
      ? 0
      : remainingSeconds === 0
        ? Infinity
        : remainingBudgetW / remainingFraction;

  let status: PeakGuardStatus = 'ok';
  if (currentDemandW > referencePeakW) status = 'exceeded';
  else if (projectedPeakW > referencePeakW) status = 'danger';
  else if (projectedPeakW > referencePeakW * 0.85) status = 'warning';

  return {
    remainingSeconds,
    remainingMinutes,
    quarterEndLabel,
    referencePeakW,
    usingMinimumFloor,
    currentDemandW,
    projectedPeakW,
    maxSafePowerW,
    status,
  };
}

export function formatSafePower(watts: number): string {
  if (!Number.isFinite(watts) || watts > 12000) return '> 12 kW';
  return formatPower(watts);
}

/**
 * Zet uurlijkse Open-Meteo GTI-waarden (W/m², lokale tijd) om naar een zonnevoorspelling.
 */
export function buildSolarForecast(
  times: string[],
  gtiValues: (number | null)[],
  todayDate: string,
  tomorrowDate: string,
  currentHour: number,
  currentMinute: number,
  kwp: number = SOLAR_CONFIG.kwp,
  performanceRatio: number = SOLAR_CONFIG.performanceRatio,
): SolarForecast {
  const hourlyToday: SolarHourEstimate[] = [];
  let todayTotalWh = 0;
  let todayRemainingWh = 0;
  let tomorrowTotalWh = 0;
  let currentEstW = 0;
  let peakW = 0;

  // Per uur (0..23) voor vandaag, om het beste 2-uurs venster te berekenen.
  const todayByHour = new Array<number>(24).fill(0);

  for (let i = 0; i < times.length; i++) {
    const rawTime = times[i];
    const gti = gtiValues[i] ?? 0;
    if (!rawTime || gti <= 0) continue;

    const date = rawTime.slice(0, 10);
    const hour = Number(rawTime.slice(11, 13));
    if (!Number.isFinite(hour) || hour < 0 || hour > 23) continue;

    // GTI in W/m² → verwacht AC-vermogen (W), afgekapt op nominaal vermogen.
    const watts = Math.min(kwp * 1000, Math.round(gti * kwp * performanceRatio));

    if (date === todayDate) {
      todayByHour[hour] = watts;
      todayTotalWh += watts;
      if (watts > peakW) peakW = watts;
      if (hour === currentHour) {
        currentEstW = watts;
        // Resterend deel van het lopende uur meerekenen.
        todayRemainingWh += watts * ((60 - currentMinute) / 60);
      } else if (hour > currentHour) {
        todayRemainingWh += watts;
      }
      if (watts >= 20) {
        hourlyToday.push({ hour, label: `${String(hour).padStart(2, '0')}u`, watts });
      }
    } else if (date === tomorrowDate) {
      tomorrowTotalWh += watts;
    }
  }

  let bestStart: number | null = null;
  let bestPairWh = 0;
  for (let h = 0; h < 23; h++) {
    const pair = todayByHour[h] + todayByHour[h + 1];
    if (pair > bestPairWh) {
      bestPairWh = pair;
      bestStart = h;
    }
  }

  const bestWindow =
    bestStart !== null && bestPairWh >= 150
      ? `${String(bestStart).padStart(2, '0')}:00–${String(bestStart + 2).padStart(2, '0')}:00`
      : null;

  return {
    kwp,
    todayTotalKWh: todayTotalWh / 1000,
    todayRemainingKWh: todayRemainingWh / 1000,
    tomorrowTotalKWh: tomorrowTotalWh / 1000,
    currentEstW,
    peakW,
    bestWindow,
    bestWindowStartHour: bestWindow ? bestStart : null,
    hourlyToday,
  };
}

export type AdviceLevel = 'good' | 'wait' | 'caution' | 'neutral';

export type ApplianceAdvice = {
  level: AdviceLevel;
  title: string;
  detail: string;
};

export function computeApplianceAdvice(
  snapshot: EnergySnapshot,
  peakGuard: QuarterPeakGuard | null,
  currentHour: number,
): ApplianceAdvice {
  const { grid, battery, pv, solar } = snapshot;

  // 1. Piekgevaar gaat altijd voor op capaciteitstarief.
  if (peakGuard && (peakGuard.status === 'exceeded' || peakGuard.status === 'danger')) {
    return {
      level: 'caution',
      title: 'Even wachten (piekgevaar)',
      detail: `Wacht tot na ${peakGuard.quarterEndLabel} om je maandpiek van ${formatPower(peakGuard.referencePeakW)} niet te verhogen.`,
    };
  }

  // 2. Nu direct zonne-overschot op het net → ideaal moment.
  if (grid.powerW !== null && grid.powerW < -250) {
    return {
      level: 'good',
      title: 'Nu goed moment voor grootverbruikers',
      detail: `Je levert nu ${formatPower(grid.powerW)} terug aan het net.`,
    };
  }

  // 3. Batterij goed gevuld en/of flinke zonneproductie bezig (gemeten of voorspeld).
  const kwp = solar?.kwp ?? SOLAR_CONFIG.kwp;
  const livePvW = pv.powerW ?? 0;
  const strongSunNow = livePvW >= kwp * 300 || (solar !== null && solar.currentEstW >= kwp * 300);
  const batteryHigh = battery.socPercent !== null && battery.socPercent >= 75;
  if (strongSunNow || (batteryHigh && solar !== null && solar.todayRemainingKWh >= 0.4)) {
    const parts: string[] = [];
    if (livePvW >= 150) parts.push(`zonnepanelen leveren nu ${formatPower(livePvW)}`);
    if (battery.socPercent !== null) parts.push(`batterij op ${Math.round(battery.socPercent)}%`);
    if (solar && solar.todayRemainingKWh >= 0.1) parts.push(`nog ${formatAmount(solar.todayRemainingKWh, 'kWh')} zon verwacht`);
    return {
      level: 'good',
      title: 'Goed moment voor wasmachine of vaatwasser',
      detail: parts.length > 0 ? `${parts[0][0].toUpperCase()}${parts[0].slice(1)}${parts.length > 1 ? `, ${parts.slice(1).join(' en ')}` : ''}.` : 'Voldoende zon en buffer beschikbaar.',
    };
  }

  // 4. Beste zonuren komen er vandaag nog aan → adviseer uitstel-timer.
  if (
    solar &&
    solar.bestWindow &&
    solar.bestWindowStartHour !== null &&
    currentHour < solar.bestWindowStartHour &&
    solar.peakW >= solar.kwp * 200
  ) {
    return {
      level: 'wait',
      title: `Beste zon rond ${solar.bestWindow}`,
      detail: `Verwachte piek ~${formatPower(solar.peakW)} (${formatAmount(solar.todayTotalKWh, 'kWh')} vandaag). Ideaal voor een uitstel-timer.`,
    };
  }

  // 5. Weinig zon meer vandaag → spreid verbruik.
  if (solar && solar.todayRemainingKWh < 0.4) {
    const tomorrowHint =
      solar.tomorrowTotalKWh >= solar.kwp * 1.2
        ? ` Morgen wordt zonniger (${formatAmount(solar.tomorrowTotalKWh, 'kWh')}).`
        : '';
    return {
      level: 'neutral',
      title: 'Weinig zon — spreid grote toestellen',
      detail: `Nog ${formatAmount(solar.todayRemainingKWh, 'kWh')} zon vandaag.${tomorrowHint}`,
    };
  }

  return {
    level: 'neutral',
    title: 'Normaal verbruik mogelijk',
    detail: solar
      ? `Nog ${formatAmount(solar.todayRemainingKWh, 'kWh')} zon verwacht vandaag.`
      : 'Houd de kwartierpiek in de gaten bij grote toestellen.',
  };
}

/**
 * Echt totaal huisverbruik (W) = netafname/-injectie + zonneproductie + batterij (ontladen +, laden -).
 * Geeft null terug als de batterijdata ontbreekt, zodat er geen foutieve 0 W wordt getoond.
 */
export function computeHousePower(
  gridPowerW: number | null,
  pvPowerW: number | null,
  batteryPowerW: number | null,
  batteryOnline: boolean = true,
): number | null {
  if (gridPowerW === null || !batteryOnline || batteryPowerW === null) return null;
  const total = gridPowerW + Math.max(0, pvPowerW ?? 0) + batteryPowerW;
  return Math.max(0, Math.round(total));
}

/**
 * Korte uitleg onder "Totaal verbruik huis": waar komt de stroom nu vandaan?
 */
export function describeHouseSources(
  gridPowerW: number | null,
  pvPowerW: number | null,
  batteryPowerW: number | null,
  batteryOnline: boolean = true,
): string {
  if (!batteryOnline || batteryPowerW === null) return 'Wacht op batterijdata';
  if (gridPowerW === null) return 'Niet beschikbaar';

  const sources: string[] = [];
  if (gridPowerW > IDLE_THRESHOLD_W) sources.push('net');
  if (pvPowerW !== null && pvPowerW > IDLE_THRESHOLD_W) sources.push('zon');
  if (batteryPowerW > IDLE_THRESHOLD_W) sources.push('batterij');

  if (sources.length === 0) return 'Zon · batterij · net';
  if (sources.length === 1) {
    if (sources[0] === 'net') return 'Volledig van het net';
    if (sources[0] === 'zon') return 'Volledig uit zonnepanelen';
    return 'Volledig uit batterij';
  }
  return `Uit ${sources.join(' + ')}`;
}

/**
 * Zelfconsumptie vandaag: welk deel van de opgewekte zonnestroom zelf gebruikt of opgeslagen is.
 */
export function computeSelfConsumption(
  pvTodayKWh: number | null,
  exportTodayKWh: number | null,
): { percent: number; selfUsedKWh: number } | null {
  if (pvTodayKWh === null || exportTodayKWh === null || pvTodayKWh < 0.05) return null;
  const selfUsedKWh = Math.max(0, pvTodayKWh - Math.max(0, exportTodayKWh));
  const percent = Math.min(100, Math.round((selfUsedKWh / pvTodayKWh) * 100));
  return { percent, selfUsedKWh };
}
