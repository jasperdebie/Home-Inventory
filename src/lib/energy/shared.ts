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

  // Marstek Venus E 3.0 — primair via bekabelde Modbus TCP (192.168.1.47:502).
  batterySoc: 'sensor.marstek_venus_modbus_battery_soc',
  batteryRemainingKWh: 'sensor.marstek_venus_modbus_stored_energy',
  batteryCapacityKWh: 'sensor.marstek_venus_modbus_battery_total_energy',
  // AC-vermogen op Modbus TCP: negatief = laden, positief = ontladen.
  batteryNetPower: 'sensor.marstek_venus_modbus_ac_power',
  batteryChargedDaily: 'sensor.marstek_venus_modbus_daily_charging_energy',
  batteryDischargedDaily: 'sensor.marstek_venus_modbus_daily_discharging_energy',
  batteryTotalChargedKWh: 'sensor.marstek_venus_modbus_total_charging_energy',
  batteryTotalDischargedKWh: 'sensor.marstek_venus_modbus_total_discharging_energy',
  batteryEfficiency: 'sensor.marstek_venus_modbus_round_trip_efficiency_total',
  batteryMode: 'select.marstek_venus_modbus_user_work_mode',
  batteryModbusControl: 'switch.marstek_venus_modbus_rs485_control_mode',
  batteryForceMode: 'select.marstek_venus_modbus_force_mode',
  batterySetChargePower: 'number.marstek_venus_modbus_set_charge_power',
  batteryMaxDischargePower: 'number.marstek_venus_modbus_max_discharge_power',
  batteryBufferActive: 'input_boolean.marstek_piekbuffer_actief',

  // SMA Sunny Boy 1.5 (integratie "SMA Solar").
  pvPower: 'sensor.sn_1930103307_grid_power',
  pvDailyYieldWh: 'sensor.sn_1930103307_daily_yield',
  pvTotalYieldKWh: 'sensor.sn_1930103307_total_yield',

  // Handmatige / automatische schakelaar voor thuisladen bedrijfswagen (VW ID.7).
  carChargingHome: 'input_boolean.auto_aan_het_opladen',

  // Volkswagen ID.7 Tourer Pro (integratie "VW Group EU Data Act").
  carIntegrationStatus: 'sensor.parking_id_7_tourer_pro_integration_status',
  carBatterySoc: 'sensor.parking_id_7_tourer_pro_battery',
  carRangeKm: 'sensor.parking_id_7_tourer_pro_electric_range',
  carEnergyKWh: 'sensor.parking_id_7_tourer_pro_battery_energy',
  carCapacityKWh: 'sensor.parking_id_7_tourer_pro_battery_capacity',
  carTargetSoc: 'sensor.parking_id_7_tourer_pro_target_charge_level',
  carChargePowerKw: 'sensor.parking_id_7_tourer_pro_charge_power',
  carChargeState: 'sensor.parking_id_7_tourer_pro_charge_state',
  carChargeType: 'sensor.parking_id_7_tourer_pro_charge_type',
  carCharging: 'binary_sensor.parking_id_7_tourer_pro_charging',
  carLocked: 'binary_sensor.parking_id_7_tourer_pro_vehicle_locked',
  carMileageKm: 'sensor.parking_id_7_tourer_pro_mileage',
  carOutsideTempC: 'sensor.parking_id_7_tourer_pro_outside_temperature',
  carLastUpdated: 'sensor.parking_id_7_tourer_pro_last_vehicle_update',
  carMinutesSinceSnapshot: 'sensor.parking_id_7_tourer_pro_minutes_since_last_snapshot',

  // Temperatuur & klimaat voor gas-/verwarmingsinzicht.
  indoorTempC: 'sensor.hal_temperature',
  weatherHome: 'weather.forecast_home',

  // Blijvende HA-helpers voor maandpiek-archief & ID.7 maandtotalen.
  archivedMonthlyPeaks: 'input_text.energie_maandpieken',
  archivedEvMonthlyKWh: 'input_text.energie_id7_maand_kwh',
} as const;

export type EnergyEntityKey = keyof typeof ENERGY_ENTITIES;

// Tellers waarvan we het verbruik "vandaag" berekenen (stand nu - stand om middernacht).
export const DAILY_COUNTERS = [
  'gridImport',
  'gridExport',
  'gas',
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

// Exacte tarieven uit factuur 264096157 (Energie.be Vast particulier online 03/26, t.e.m. 31/03/2027).
// Alle afname-, gas- en capaciteitstarieven zijn all-in incl. 6% btw; teruglevering is 0% btw.
export const ENERGY_TARIFFS = {
  contractLabel: 'Energie.be Vast (enkelvoudig)',
  // 11,994 (energie) + 1,103 (GSC) + 0,364 (WKK) + 6,425 (Fluvius) + 4,220 (accijns) = 24,106 c€ × 1,06
  importPerKWh: 0.2555,
  // Gemiddelde terugleveringsvergoeding op de jaarafrekening (0% btw).
  exportPerKWh: 0.0244,
  // 4,334 (energie) + 0,987 (distributie) + 0,156 (transport) + 1,031 (accijns) = 6,508 c€/kWh × 1,06 × 11,456 kWh/m³
  gasPerM3: 0.7903,
  // Fluvius capaciteitstarief: € 57,08/kW/jaar excl. btw × 1,06
  capacityPerKwYear: 60.5,
  // Fallback round-trip verlies als het echte gemeten rendement uit Modbus nog niet bekend is.
  batteryLossPercent: 24,
} as const;

// Officiële maximale forfaitaire CREG-terugbetalingstarieven voor thuisladen bedrijfswagen in Vlaanderen (incl. btw, FOD Financiën).
export const CREG_FLANDERS_QUARTERLY_EUR: Record<string, number> = {
  '2025-Q1': 0.2822,
  '2025-Q2': 0.3194,
  '2025-Q3': 0.3456,
  '2025-Q4': 0.307,
  '2026-Q1': 0.3132,
  '2026-Q2': 0.3191,
  '2026-Q3': 0.3222,
  '2026-Q4': 0.3225,
  '2027-Q1': 0.3616,
};

export function getOfficialCregTariff(date: Date = new Date()): {
  quarterKey: string;
  quarterLabel: string;
  rateEurPerKWh: number;
  isExactMatch: boolean;
} {
  const year = date.getFullYear();
  const quarter = Math.floor(date.getMonth() / 3) + 1;
  const quarterKey = `${year}-Q${quarter}`;
  const exact = CREG_FLANDERS_QUARTERLY_EUR[quarterKey];
  if (exact !== undefined) {
    return {
      quarterKey,
      quarterLabel: `Q${quarter} ${year}`,
      rateEurPerKWh: exact,
      isExactMatch: true,
    };
  }
  // Fallback naar het meest recente bekende kwartaal in de tabel.
  const keys = Object.keys(CREG_FLANDERS_QUARTERLY_EUR).sort();
  const latestKey = keys[keys.length - 1];
  const [ly, lq] = latestKey.split('-');
  return {
    quarterKey: latestKey,
    quarterLabel: `${lq} ${ly}`,
    rateEurPerKWh: CREG_FLANDERS_QUARTERLY_EUR[latestKey],
    isExactMatch: false,
  };
}

export const DEFAULT_CREG_EUR_PER_KWH = CREG_FLANDERS_QUARTERLY_EUR['2026-Q4'];
export const DEFAULT_BATTERY_PURCHASE_EUR = 1300;
export const DEFAULT_BATTERY_START_MONTH = '2026-08';

export type EnergyTariffs = typeof ENERGY_TARIFFS;

export const DISCHARGE_PRESETS = [
  {
    watts: 800,
    label: 'Volledig actief (800 W)',
    shortDesc: 'Max. 800 W · veilig voor stopcontact',
  },
  {
    watts: 400,
    label: 'Rustig ontladen (400 W)',
    shortDesc: 'Max. 400 W · spaart batterij',
  },
  {
    watts: 0,
    label: 'Piek-reserve (0 W)',
    shortDesc: 'Pauzeert ontladen · houdt buffer vast',
  },
] as const;

export const MAX_DISCHARGE_MIN_W = 0;
export const MAX_DISCHARGE_MAX_W = 800;

// Drempels en wachttijden identiek aan de HA-automatisering `energie_piek_ontgrendeling`.
export const RELOCK_BELOW_W = 1200;
export const RELOCK_DELAY_SEC = 30;
export const UNLOCK_ABOVE_W = 2500;
export const UNLOCK_DELAY_SEC = 20;

export type BatteryPendingAction = {
  kind: 'relock' | 'unlock';
  targetAt: string;
  totalSeconds: number;
};

export const ENERGY_AUTOMATIONS = [
  {
    key: 'carChargingProtect',
    entityId: 'automation.energie_thuisbatterij_beschermen_tijdens_autoladen',
    icon: '🚗',
    label: 'Thuisbatterij beschermen tijdens autoladen',
    description: 'Zet de batterij op 0 W bij thuisladen (knop of VW ID.7-vangnet op AC + >1,2 kW) en schakelt automatisch uit na 2 min onder 1 kW.',
  },
  {
    key: 'peakBufferCharge',
    entityId: 'automation.energie_piekbuffer_bijladen_modbus_tcp',
    icon: '🔌',
    label: 'Piekbuffer bijladen op grijze dagen (05:30 & 15:00)',
    description: 'Laadt via Modbus TCP rustig bij op 800 W tot 40% op grijze dagen: om 05:30 bij SOC < 30% (weer) en om 15:00 bij SOC < 25% (< 1,5 kWh zon). Hervat elke 2 min automatisch bij een Marstek-reset, zet bij 40% 0 W Piek-reserve aan en stopt direct bij 40%, > 2,1 kW of autoladen.',
  },
  {
    key: 'peakUnlock',
    entityId: 'automation.energie_automatische_piek_ontgrendeling_marstek',
    icon: '🔋',
    label: 'Automatische piek-ontgrendeling (Modbus)',
    description: 'Houdt op grijze dagen de laatste ~35% vast (0 W), opent na 20s naar 800 W bij > 2,5 kW netafname en vergrendelt na 30s onder 1,2 kW weer terug.',
  },
  {
    key: 'peakAlert',
    entityId: 'automation.energie_piek_waarschuwing_speaker_keukenlamp',
    icon: '🚨',
    label: 'Piek-waarschuwing (speaker & keukenlamp)',
    description: 'Melding op de Huiskamer Nest Mini en flits op de keukenlamp als de voorspelde kwartierpiek boven je maandpiek gaat (07:30–22:30).',
  },
  {
    key: 'morningMode',
    entityId: 'automation.energie_ochtend_stand_batterij_op_basis_van_weer',
    icon: '🌤️',
    label: 'Ochtend-stand via weer (07:30)',
    description: 'Zet om 07:30 via Modbus TCP het ontladen open (800 W) op zonnige dagen, of op Piek-reserve (0 W) op grijze dagen bij lage batterij.',
  },
  {
    key: 'solarReady',
    entityId: 'automation.energie_seintje_bij_gratis_zonnestroom',
    icon: '🧺',
    label: 'Seintje bij gratis zonnestroom',
    description: 'Max. 1×/dag een melding als je batterij > 85% zit en je > 300 W teruglevert (10:00–16:30).',
  },
] as const;

export type EnergyAutomationKey = (typeof ENERGY_AUTOMATIONS)[number]['key'];

export type AutomationStatus = {
  key: EnergyAutomationKey;
  enabled: boolean | null;
  lastTriggered: string | null;
};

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
  hourlyTomorrow: SolarHourEstimate[];
};

export type CarSnapshot = {
  name: string;
  socPercent: number | null;
  rangeKm: number | null;
  energyKWh: number | null;
  capacityKWh: number | null;
  targetSocPercent: number | null;
  charging: boolean;
  chargePowerKw: number | null;
  chargeState: string | null;
  chargeType: string | null;
  locked: boolean | null;
  mileageKm: number | null;
  outsideTempC: number | null;
  lastUpdated: string | null;
  minutesAgo: number | null;
  status: string | null;
  chargedTodayKWh: number | null;
};

export type EnergySnapshot = {
  updatedAt: string;
  grid: {
    powerW: number | null;
    averageDemandW: number | null;
    peakMonthW: number | null;
    peakMonthAt: string | null;
    tariff: number | null;
    importTodayKWh: number | null;
    exportTodayKWh: number | null;
  };
  gas: {
    todayM3: number | null;
  };
  climate: {
    indoorTempC: number | null;
    outdoorTempC: number | null;
  };
  battery: {
    socPercent: number | null;
    powerW: number | null;
    remainingKWh: number | null;
    capacityKWh: number | null;
    chargedTodayKWh: number | null;
    dischargedTodayKWh: number | null;
    totalChargedKWh: number | null;
    totalDischargedKWh: number | null;
    maxDischargeW: number | null;
    operatingMode: string | null;
    efficiencyPercent: number | null;
    bufferChargingActive: boolean;
    pendingAction: BatteryPendingAction | null;
  };
  pv: {
    powerW: number | null;
    todayKWh: number | null;
  };
  solar: SolarForecast | null;
  carChargingHome: boolean;
  car: CarSnapshot | null;
  automations: AutomationStatus[];
};

export type HourlyHistoryPoint = {
  ts: string;
  label: string;
  importKWh: number;
  exportKWh: number;
  pvKWh: number;
  gasM3: number;
  batterySocMean: number | null;
  outdoorTempC: number | null;
  indoorTempC: number | null;
  peakW: number | null;
};

export type DailyHistoryPoint = {
  date: string;
  label: string;
  importKWh: number;
  exportKWh: number;
  pvKWh: number;
  gasM3: number;
  peakW: number | null;
  avgOutdoorTempC: number | null;
  electricityEur: number;
  gasEur: number;
};

export type MonthlyHistoryPoint = {
  monthKey: string;
  label: string;
  importKWh: number;
  exportKWh: number;
  pvKWh: number | null;
  gasM3: number;
  peakW: number | null;
  billedPeakW: number;
  electricityEur: number;
  gasEur: number;
  capacityEur: number;
};

export type PeakEvent = {
  ts: string;
  label: string;
  watts: number;
};

export type BaseloadSummary = {
  watts: number;
  annualKWh: number;
  annualEur: number;
  monthlyEur: number;
  sampleHours: number;
  rating: 'low' | 'normal' | 'high';
};

export type EvMonthlySummary = {
  monthKey: string;
  label: string;
  kwh: number;
  cregRateEur: number;
  cregQuarterLabel: string;
  actualCostEur: number;
  reimbursedEur: number;
  marginEur: number;
};

export type EnergyHistorySnapshot = {
  generatedAt: string;
  hourly24h: HourlyHistoryPoint[];
  daily7d: DailyHistoryPoint[];
  monthly: MonthlyHistoryPoint[];
  rollingPeakAvgW: number | null;
  rollingPeakMonths: number;
  topPeaks7d: PeakEvent[];
  baseload: BaseloadSummary | null;
  evMonthly: EvMonthlySummary[];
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

export function describeCarCharging(
  charging: boolean,
  chargeState: string | null,
  chargePowerKw: number | null,
  carChargingHome: boolean = false,
): { label: string; tone: PowerTone } {
  if (charging) {
    const powerPart = chargePowerKw !== null && chargePowerKw >= 0.1 ? ` · ${nl(chargePowerKw, 1)} kW` : '';
    return { label: `Aan het laden${powerPart}`, tone: 'green' };
  }
  if (carChargingHome) {
    return { label: 'Thuisladen actief (handmatig)', tone: 'amber' };
  }
  if (chargeState === 'charge_state_ready_for_charging') {
    return { label: 'Klaar om te laden', tone: 'muted' };
  }
  if (chargeState === 'charge_state_charge_purpose_reached' || chargeState === 'charge_state_conservation') {
    return { label: 'Laaddoel bereikt', tone: 'green' };
  }
  if (chargeState === 'charge_state_not_ready_for_charging' || chargeState === 'charge_state_off') {
    return { label: 'Niet aangesloten', tone: 'muted' };
  }
  return { label: 'Niet aan het laden', tone: 'muted' };
}

/**
 * Filtert verouderde VW EU Data Act laadstatussen (> 20 min oud op AC terwijl Thuisladen uitstaat),
 * zodat de app na het uitpluggen niet blijft tonen dat de wagen nog laadt (ook niet als je kookt).
 */
export function resolveCarChargingState(
  rawCharging: boolean,
  chargeType: string | null,
  carChargingHome: boolean,
  minutesAgo: number | null,
): boolean {
  if (!rawCharging) return false;
  if (carChargingHome) return true;
  if (chargeType === 'charge_type_ac' && minutesAgo !== null && minutesAgo > 20) {
    return false;
  }
  return true;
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
 * Parset HomeWizard P1 `montly_power_peak_timestamp` (formaat YYMMDDHHMMSS, bv. 261216224500)
 * naar lokale ISO-datumtijd ("2026-12-16T22:45:00").
 */
export function parseHomeWizardPeakTimestamp(raw: number | string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!/^\d{12}$/.test(s)) return null;
  const yy = Number(s.slice(0, 2));
  const mm = Number(s.slice(2, 4));
  const dd = Number(s.slice(4, 6));
  const hh = Number(s.slice(6, 8));
  const mi = Number(s.slice(8, 10));
  const ss = Number(s.slice(10, 12));
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || hh > 23 || mi > 59 || ss > 59) return null;
  return `20${String(yy).padStart(2, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}T${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

/**
 * Formatteert het maandpiek-tijdstip compact in nl-BE, bv. "16 dec 22:45".
 */
export function formatPeakTimestamp(localIso: string | null): string | null {
  if (!localIso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(localIso);
  if (!match) return null;
  const [, y, m, d, hh, mi] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  const dayLabel = date.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' });
  return `${dayLabel} ${hh}:${mi}`;
}

/**
 * Bepaalt op basis van de recente P1-geschiedenis (laatste ~2 min) wanneer de HA-drempel
 * (< 600 W voor relock of > 1500 W voor unlock) werd overschreden, en wanneer de timer afloopt.
 */
export function computePendingBatteryAction(
  series: { state: string; last_changed?: string; lu?: number }[],
  kind: 'relock' | 'unlock',
  nowMs: number,
): BatteryPendingAction | null {
  const delaySec = kind === 'relock' ? RELOCK_DELAY_SEC : UNLOCK_DELAY_SEC;
  const matches = (w: number) => (kind === 'relock' ? w < RELOCK_BELOW_W : w > UNLOCK_ABOVE_W);

  const points: { watts: number; tsMs: number }[] = [];
  for (const item of series) {
    const w = Number(item.state);
    if (!Number.isFinite(w)) continue;
    const tsMs =
      typeof item.lu === 'number'
        ? item.lu * 1000
        : item.last_changed
          ? Date.parse(item.last_changed)
          : NaN;
    if (Number.isFinite(tsMs)) points.push({ watts: w, tsMs });
  }
  if (points.length === 0) return null;
  if (!matches(points[points.length - 1].watts)) return null;

  // Loop terug om de laatste echte overgang naar de matching-toestand te vinden.
  let enteredAtMs: number | null = null;
  let sawOpposite = false;
  for (let i = points.length - 1; i >= 0; i--) {
    if (matches(points[i].watts)) {
      enteredAtMs = points[i].tsMs;
    } else {
      sawOpposite = true;
      break;
    }
  }
  // Alleen tonen als de waarde daadwerkelijk recent over de drempel ging (HA triggert alleen bij overgang).
  if (!sawOpposite || enteredAtMs === null) return null;

  const targetMs = enteredAtMs + delaySec * 1000;
  // Verberg zodra de timer ruim verlopen is (HA heeft dan al geschakeld of voorwaarden klopten niet).
  if (nowMs > targetMs + 6000) return null;

  return {
    kind,
    targetAt: new Date(targetMs).toISOString(),
    totalSeconds: delaySec,
  };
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
  const hourlyTomorrow: SolarHourEstimate[] = [];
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
      if (watts >= 20) {
        hourlyTomorrow.push({ hour, label: `${String(hour).padStart(2, '0')}u`, watts });
      }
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
    hourlyTomorrow,
  };
}

export type DelayTimerAdvice = {
  action: 'now' | 'delay';
  delayHours: number;
  startLabel: string;
  windowLabel: string;
  expectedSolarKWh: number;
  estimatedSaveEur: number;
  headline: string;
  detail: string;
};

/**
 * Berekent enkel een compact uitstel-timer advies wanneer uitstellen VANDAAG écht zin heeft:
 * bij een beter zonnevenster later vandaag (+>=0,25 kWh), piekgevaar, actief thuisladen of kookpiek (17u–19u).
 * Geeft null terug als nu starten gewoon prima is (bv. op een rustige grijze namiddag).
 */
export function computeDelayTimerAdvice(
  snapshot: EnergySnapshot,
  peakGuard: QuarterPeakGuard | null,
  now: Date,
  tariffs: EnergyTariffs = ENERGY_TARIFFS,
): DelayTimerAdvice | null {
  const { solar } = snapshot;
  if (!solar) return null;

  const currentHour = now.getHours();
  const todayW = new Array<number>(24).fill(0);
  for (const s of solar.hourlyToday) if (s.hour >= 0 && s.hour < 24) todayW[s.hour] = s.watts;

  const peakBusyNow = peakGuard !== null && (peakGuard.status === 'danger' || peakGuard.status === 'exceeded');
  const carBusyNow = snapshot.carChargingHome;
  const cookingHourNow = currentHour === 17 || currentHour === 18;
  const applianceCycleKWh = 1.5;
  const spreadPerKWh = tariffs.importPerKWh - tariffs.exportPerKWh;

  const solarForHour = (h: number) =>
    Math.min(applianceCycleKWh, ((todayW[h] ?? 0) + (todayW[h + 1] ?? 0)) / 1000);
  const nowSolarKWh = solarForHour(currentHour);

  // 1. Kijk of er vandaag (t.e.m. 21:00) nog een duidelijk beter zonnevenster aankomt.
  let bestSolarHour: number | null = null;
  let bestSolarKWh = nowSolarKWh;
  for (let h = currentHour + 1; h <= 16; h++) {
    const kwh = solarForHour(h);
    if (kwh > bestSolarKWh + 0.05) {
      bestSolarKWh = kwh;
      bestSolarHour = h;
    }
  }

  let chosenHour: number | null = null;
  let reason = '';

  if (bestSolarHour !== null && bestSolarKWh - nowSolarKWh >= 0.25) {
    chosenHour = bestSolarHour;
    const estSave = Math.round(bestSolarKWh * spreadPerKWh * 100) / 100;
    reason = `~${formatAmount(bestSolarKWh, 'kWh', 2)} zon (~${formatEuro(estSave)} voordeel)`;
  } else if (peakBusyNow) {
    chosenHour = Math.min(22, currentHour + 1);
    reason = 'na dit piekkwartier';
  } else if (cookingHourNow) {
    chosenHour = 19;
    reason = 'na de kookpiek';
  } else if (carBusyNow && currentHour < 21) {
    chosenHour = Math.min(22, currentHour + 2);
    reason = 'buiten het thuisladen';
  }

  if (chosenHour === null || chosenHour <= currentHour) return null;

  const delayHours = chosenHour - currentHour;
  const hh = String(chosenHour).padStart(2, '0');
  const hhEnd = String((chosenHour + 2) % 24).padStart(2, '0');
  const expectedSolarKWh = Math.round(solarForHour(chosenHour) * 100) / 100;
  const estimatedSaveEur = Math.round(expectedSolarKWh * spreadPerKWh * 100) / 100;

  return {
    action: 'delay',
    delayHours,
    startLabel: `${hh}:00`,
    windowLabel: `${hh}:00–${hhEnd}:00`,
    expectedSolarKWh,
    estimatedSaveEur,
    headline: `Uitstel-timer: +${delayHours}u (${hh}:00)`,
    detail: reason,
  };
}

/**
 * Berekent het nachtelijke sluimerverbruik (basislast) uit 7 dagen uurlijks P1-vermogen (01:00–05:00),
 * waarbij laadnachten (>= 900 W) automatisch worden uitgefilterd.
 */
export function computeBaseloadSummary(
  nightMeanWatts: number[],
  tariffs: EnergyTariffs = ENERGY_TARIFFS,
): BaseloadSummary | null {
  const quiet = nightMeanWatts.filter((w) => Number.isFinite(w) && w >= 15 && w < 900).sort((a, b) => a - b);
  if (quiet.length < 3) return null;

  // 25e percentiel geeft de echte rustige basislast zonder koelkast-/ketelpiekjes.
  const idx = Math.floor((quiet.length - 1) * 0.25);
  const watts = Math.max(10, Math.round(quiet[idx] / 5) * 5);
  const annualKWh = Math.round((watts / 1000) * 8760);
  const annualEur = Math.round(annualKWh * tariffs.importPerKWh * 100) / 100;
  const monthlyEur = Math.round((annualEur / 12) * 100) / 100;
  const rating: BaseloadSummary['rating'] = watts < 150 ? 'low' : watts <= 300 ? 'normal' : 'high';

  return {
    watts,
    annualKWh,
    annualEur,
    monthlyEur,
    sampleHours: quiet.length,
    rating,
  };
}

/**
 * Groepeert 5-minuten P1-gemiddelden naar exacte Fluvius 15-minuten kwartieren (:00/:15/:30/:45)
 * en geeft de top piekmomenten én hoogste dagpieken terug.
 */
export function computeQuarterPeaksFromFiveMin(
  series: { start: number; mean?: number | null }[],
  formatLabel: (tsMs: number) => string,
  dayKeyFn: (tsMs: number) => string,
  limit: number = 5,
): { topPeaks: PeakEvent[]; dailyPeakByDate: Map<string, number> } {
  const quarterBuckets = new Map<number, number[]>();
  for (const entry of series) {
    if (typeof entry.mean !== 'number' || !Number.isFinite(entry.mean)) continue;
    const qStart = Math.floor(entry.start / 900_000) * 900_000;
    const arr = quarterBuckets.get(qStart) ?? [];
    // Teruglevering (negatief vermogen) compenseert geen afnamepiek bij Fluvius.
    arr.push(Math.max(0, entry.mean));
    quarterBuckets.set(qStart, arr);
  }

  const quarters: { tsMs: number; watts: number }[] = [];
  const dailyPeakByDate = new Map<string, number>();

  for (const [qStart, vals] of quarterBuckets.entries()) {
    if (vals.length === 0) continue;
    const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    if (avg <= 0) continue;
    quarters.push({ tsMs: qStart, watts: avg });
    const dk = dayKeyFn(qStart);
    const prev = dailyPeakByDate.get(dk) ?? 0;
    if (avg > prev) dailyPeakByDate.set(dk, avg);
  }

  quarters.sort((a, b) => b.watts - a.watts);
  const topPeaks: PeakEvent[] = quarters.slice(0, limit).map((q) => ({
    ts: new Date(q.tsMs).toISOString(),
    label: formatLabel(q.tsMs),
    watts: q.watts,
  }));

  return { topPeaks, dailyPeakByDate };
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

export function formatEuro(amount: number | null): string {
  if (amount === null) return '–';
  const sign = amount < 0 ? '-' : '';
  return `${sign}€ ${nl(Math.abs(amount), 2)}`;
}

export type EnergyCostSummary = {
  electricityTodayEur: number | null;
  gasTodayEur: number | null;
  totalTodayEur: number | null;
  solarSavedTodayEur: number | null;
  capacityMonthBaseEur: number;
  capacityMonthTotalEur: number | null;
  capacityMonthExtraEur: number | null;
  capacityPerKwMonthEur: number;
};

/**
 * Berekent variabele dagkosten, directe zonnebesparing vandaag en maandelijkse capaciteitstarief-impact.
 */
export function computeCostSummary(
  snapshot: EnergySnapshot,
  tariffs: EnergyTariffs = ENERGY_TARIFFS,
): EnergyCostSummary {
  const { grid, gas, pv } = snapshot;

  const electricityTodayEur =
    grid.importTodayKWh !== null
      ? grid.importTodayKWh * tariffs.importPerKWh - Math.max(0, grid.exportTodayKWh ?? 0) * tariffs.exportPerKWh
      : null;
  const gasTodayEur = gas.todayM3 !== null ? gas.todayM3 * tariffs.gasPerM3 : null;
  const totalTodayEur =
    electricityTodayEur !== null || gasTodayEur !== null
      ? (electricityTodayEur ?? 0) + (gasTodayEur ?? 0)
      : null;

  let solarSavedTodayEur: number | null = null;
  if (pv.todayKWh !== null) {
    const exported = Math.max(0, grid.exportTodayKWh ?? 0);
    const selfUsed = Math.max(0, pv.todayKWh - exported);
    solarSavedTodayEur = selfUsed * tariffs.importPerKWh + Math.min(pv.todayKWh, exported) * tariffs.exportPerKWh;
  }

  const capacityPerKwMonthEur = tariffs.capacityPerKwYear / 12;
  const capacityMonthBaseEur = (MIN_CAPACITY_PEAK_W / 1000) * capacityPerKwMonthEur;
  let capacityMonthTotalEur: number | null = null;
  let capacityMonthExtraEur: number | null = null;
  if (grid.peakMonthW !== null) {
    const billedKw = Math.max(MIN_CAPACITY_PEAK_W, grid.peakMonthW) / 1000;
    const extraKw = Math.max(0, grid.peakMonthW - MIN_CAPACITY_PEAK_W) / 1000;
    capacityMonthTotalEur = billedKw * capacityPerKwMonthEur;
    capacityMonthExtraEur = extraKw * capacityPerKwMonthEur;
  }

  return {
    electricityTodayEur,
    gasTodayEur,
    totalTodayEur,
    solarSavedTodayEur,
    capacityMonthBaseEur,
    capacityMonthTotalEur,
    capacityMonthExtraEur,
    capacityPerKwMonthEur,
  };
}

export type DayStrategyKind = 'cloudy' | 'mixed' | 'sunny';

export type DayStrategy = {
  kind: DayStrategyKind;
  headline: string;
  recommendedMaxDischargeW: 0 | 800;
  recommendedLabel: string;
  tips: string[];
};

/**
 * Slimme dagstrategie voor een 1,5 kWp + 5,12 kWh Marstek (Modbus TCP, max. 800 W) + vast enkelvoudig contract in Vlaanderen.
 */
export function computeDayStrategy(
  snapshot: EnergySnapshot,
  tariffs: EnergyTariffs = ENERGY_TARIFFS,
): DayStrategy | null {
  const { solar, battery, grid } = snapshot;
  if (!solar) return null;

  const perKwMonth = formatEuro(tariffs.capacityPerKwYear / 12);
  const lossPct =
    battery.efficiencyPercent !== null && battery.efficiencyPercent > 0 && battery.efficiencyPercent < 100
      ? Math.round(100 - battery.efficiencyPercent)
      : tariffs.batteryLossPercent;
  const reserveActive = battery.maxDischargeW !== null && battery.maxDischargeW === 0;
  const tips: string[] = [];

  if (solar.todayTotalKWh < 1.5) {
    tips.push(
      reserveActive
        ? 'Piek-reserve (0 W ontladen) staat actief — bij > 2,5 kW netafname opent Modbus automatisch naar 800 W om je piek te drukken.'
        : 'Houd op grijze dagen je batterijreserve vast (Piek-reserve 0 W) zodat ze klaarstaat voor kook- of waspieken i.p.v. op sluimerverbruik leeg te lopen.',
    );
    tips.push(
      `Spreid grote toestellen over aparte kwartieren: elke extra kW op je maandpiek kost ${perKwMonth}/maand (${formatEuro(tariffs.capacityPerKwYear)}/jaar).`,
    );
    tips.push(
      `Vast enkelvoudig tarief (${nl(tariffs.importPerKWh * 100, 1)} c€/kWh): je batterij verliest ~${lossPct}% per cyclus — laad alleen een kleine piekbuffer (~40%) bij, niet helemaal vol.`,
    );
    if (solar.tomorrowTotalKWh >= 3.5) {
      tips.push(`Morgen wordt zonniger (~${formatAmount(solar.tomorrowTotalKWh, 'kWh')}): dan mag de batterij weer volledig open (800 W).`);
    }
    return {
      kind: 'cloudy',
      headline: `Grijze dag (~${formatAmount(solar.todayTotalKWh, 'kWh')} zon) — focus op lage pieken`,
      recommendedMaxDischargeW: 0,
      recommendedLabel: 'Piek-reserve (0 W)',
      tips,
    };
  }

  if (solar.todayTotalKWh < 4.0) {
    if (solar.bestWindow) {
      tips.push(
        `Beste zon rond ${solar.bestWindow} (piek ~${formatPower(solar.peakW)}): draai één groot toestel in dat venster om ~${lossPct}% batterijverlies te vermijden.`,
      );
    }
    if (solar.tomorrowTotalKWh < 1.5) {
      tips.push(
        `Morgen wordt grijs (~${formatAmount(solar.tomorrowTotalKWh, 'kWh')} zon): houd vanavond een piek-reserve (~35%) over.`,
      );
    } else {
      tips.push('Batterij mag op Volledig actief (800 W): er komt voldoende zon om bij te laden.');
    }
    if (grid.peakMonthW !== null && grid.peakMonthW > MIN_CAPACITY_PEAK_W) {
      tips.push(`Huidige maandpiek is ${formatPower(grid.peakMonthW)} — vermijd twee verwarmende toestellen in hetzelfde kwartier.`);
    }
    const recommendReserve = solar.tomorrowTotalKWh < 1.5 && (battery.socPercent ?? 100) <= 40;
    return {
      kind: 'mixed',
      headline: `Wisselvallige dag (~${formatAmount(solar.todayTotalKWh, 'kWh')} zon) — combineer zon & spreiding`,
      recommendedMaxDischargeW: recommendReserve ? 0 : 800,
      recommendedLabel: recommendReserve ? 'Piek-reserve (0 W)' : 'Volledig actief (800 W)',
      tips,
    };
  }

  // Zonnige dag (>= 4 kWh)
  tips.push(
    solar.bestWindow
      ? `Draai wasmachine en vaatwasser rechtstreeks tussen ${solar.bestWindow}: direct op zon verbruiken spaart ~${lossPct}% batterijverlies uit.`
      : `Draai grote toestellen overdag rechtstreeks op de zon om ~${lossPct}% batterijverlies te vermijden.`,
  );
  tips.push('Zet de batterij op Volledig actief (800 W) zodat er maximale ruimte is voor alle zonnestroom.');
  tips.push('Zet grote toestellen wel na elkaar (niet tegelijk), zodat bewolking geen onverwachte kwartierpiek veroorzaakt.');

  return {
    kind: 'sunny',
    headline: `Zonnige dag (~${formatAmount(solar.todayTotalKWh, 'kWh')} zon) — maximaliseer direct gebruik`,
    recommendedMaxDischargeW: 800,
    recommendedLabel: 'Volledig actief (800 W)',
    tips,
  };
}

export type CarChargingEstimate = {
  remainingBatteryKWh: number;
  remainingGridKWh: number;
  hoursRemaining: number;
  durationLabel: string;
  etaLabel: string;
};

/**
 * Schat de resterende laadtijd en het verwachte klaar-om-tijdstip van de ID.7 op basis van
 * huidige SOC, laaddoel, capaciteit en AC-laadvermogen (~90% AC→DC laadrendement).
 */
export function computeCarChargingEstimate(
  car: CarSnapshot | null,
  now: Date,
  acEfficiency: number = 0.9,
): CarChargingEstimate | null {
  if (!car || !car.charging) return null;
  if (car.socPercent === null || car.targetSocPercent === null || car.capacityKWh === null) return null;
  if (car.chargePowerKw === null || car.chargePowerKw < 0.2) return null;

  const remainingSoc = Math.max(0, car.targetSocPercent - car.socPercent);
  if (remainingSoc <= 0) return null;

  const remainingBatteryKWh = (remainingSoc / 100) * car.capacityKWh;
  const remainingGridKWh = remainingBatteryKWh / Math.max(0.5, acEfficiency);
  const hoursRemaining = remainingGridKWh / car.chargePowerKw;

  const totalMinutes = Math.max(1, Math.round(hoursRemaining * 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const durationLabel = h > 0 ? `${h}u ${String(m).padStart(2, '0')}m` : `${m} min`;

  const eta = new Date(now.getTime() + totalMinutes * 60_000);
  const sameDay =
    eta.getFullYear() === now.getFullYear() &&
    eta.getMonth() === now.getMonth() &&
    eta.getDate() === now.getDate();
  const timeStr = eta.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
  const etaLabel = sameDay ? timeStr : `morgen ${timeStr}`;

  return {
    remainingBatteryKWh,
    remainingGridKWh,
    hoursRemaining,
    durationLabel,
    etaLabel,
  };
}

export type CarCostSplit = {
  evKWh: number;
  privateKWh: number;
  evActualCostEur: number;
  evReimbursedEur: number;
  evMarginEur: number;
  privateElectricityEur: number;
  netAfterReimbursementEur: number;
};

/**
 * Splitst de elektriciteitskost vandaag in privé-huisverbruik vs. thuisladen bedrijfswagen (CREG-vergoeding).
 */
export function computeCarCostSplit(
  snapshot: EnergySnapshot,
  cregPerKWh: number = DEFAULT_CREG_EUR_PER_KWH,
  tariffs: EnergyTariffs = ENERGY_TARIFFS,
): CarCostSplit | null {
  const rawEvKWh = snapshot.car?.chargedTodayKWh ?? 0;
  const importKWh = snapshot.grid.importTodayKWh;
  if (importKWh === null || rawEvKWh < 0.05) return null;

  const evKWh = Math.min(rawEvKWh, Math.max(0, importKWh));
  const privateKWh = Math.max(0, importKWh - evKWh);
  const exported = Math.max(0, snapshot.grid.exportTodayKWh ?? 0);

  const evActualCostEur = evKWh * tariffs.importPerKWh;
  const evReimbursedEur = evKWh * cregPerKWh;
  const evMarginEur = evReimbursedEur - evActualCostEur;
  const privateElectricityEur = privateKWh * tariffs.importPerKWh - exported * tariffs.exportPerKWh;
  const netAfterReimbursementEur = privateElectricityEur - evMarginEur;

  return {
    evKWh,
    privateKWh,
    evActualCostEur,
    evReimbursedEur,
    evMarginEur,
    privateElectricityEur,
    netAfterReimbursementEur,
  };
}

export type BatteryRoiSummary = {
  totalChargedKWh: number;
  totalDischargedKWh: number;
  grossSavedEur: number;
  lostExportEur: number;
  netSavedEur: number;
  effectiveEfficiencyPct: number | null;
  purchasePriceEur: number;
  paybackPercent: number;
  remainingEur: number;
  annualSavedEur: number | null;
  remainingYears: number | null;
  remainingYearsLabel: string | null;
};

/**
 * Berekent de totale netto besparing en terugverdientijd (ROI) van de thuisbatterij sinds ingebruikname.
 */
export function computeBatteryRoi(
  totalChargedKWh: number | null,
  totalDischargedKWh: number | null,
  purchasePriceEur: number = DEFAULT_BATTERY_PURCHASE_EUR,
  startMonth: string = DEFAULT_BATTERY_START_MONTH,
  now: Date = new Date(),
  tariffs: EnergyTariffs = ENERGY_TARIFFS,
): BatteryRoiSummary | null {
  if (totalDischargedKWh === null || totalDischargedKWh <= 0) return null;
  const charged =
    totalChargedKWh !== null && totalChargedKWh > 0
      ? totalChargedKWh
      : totalDischargedKWh / (1 - tariffs.batteryLossPercent / 100);

  const grossSavedEur = totalDischargedKWh * tariffs.importPerKWh;
  const lostExportEur = charged * tariffs.exportPerKWh;
  const netSavedEur = Math.max(0, grossSavedEur - lostExportEur);
  const effectiveEfficiencyPct = charged > 0 ? Math.min(100, Math.round((totalDischargedKWh / charged) * 100)) : null;
  const safePrice = Math.max(0, purchasePriceEur);
  const paybackPercent = safePrice > 0 ? Math.min(100, (netSavedEur / safePrice) * 100) : 0;
  const remainingEur = Math.max(0, safePrice - netSavedEur);

  let annualSavedEur: number | null = null;
  let remainingYears: number | null = null;
  let remainingYearsLabel: string | null = null;

  const match = /^(\d{4})-(\d{2})$/.exec(startMonth.trim());
  if (match && netSavedEur > 0) {
    const startMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, 1);
    const daysInService = (now.getTime() - startMs) / 86_400_000;
    if (daysInService >= 14) {
      annualSavedEur = (netSavedEur / daysInService) * 365.25;
      if (remainingEur <= 0) {
        remainingYears = 0;
        remainingYearsLabel = 'Terugverdiend!';
      } else if (annualSavedEur > 1) {
        remainingYears = remainingEur / annualSavedEur;
        if (remainingYears < 1) {
          remainingYearsLabel = `~${Math.max(1, Math.round(remainingYears * 12))} mnd`;
        } else {
          remainingYearsLabel = `~${nl(remainingYears, 1)} jaar`;
        }
      }
    }
  }

  return {
    totalChargedKWh: charged,
    totalDischargedKWh,
    grossSavedEur,
    lostExportEur,
    netSavedEur,
    effectiveEfficiencyPct,
    purchasePriceEur: safePrice,
    paybackPercent,
    remainingEur,
    annualSavedEur,
    remainingYears,
    remainingYearsLabel,
  };
}

/**
 * Integreert de AC-kWh die vandaag thuis door de auto zijn geladen op basis van de HA-geschiedenis
 * van `input_boolean.auto_aan_het_opladen` en `sensor.parking_id_7_tourer_pro_charge_power`.
 */
export function integrateEvChargingKWh(
  carHomeSeries: { state: string; last_changed?: string; lu?: number }[],
  chargePowerSeries: { state: string; last_changed?: string; lu?: number }[],
  dayStartMs: number,
  nowMs: number,
  fallbackPowerKw: number = 1.6,
): number {
  if (nowMs <= dayStartMs || carHomeSeries.length === 0) return 0;

  const parseTs = (item: { last_changed?: string; lu?: number }) =>
    typeof item.lu === 'number' ? item.lu * 1000 : item.last_changed ? Date.parse(item.last_changed) : NaN;

  const homeEvents = carHomeSeries
    .map((item) => ({ on: item.state === 'on', ts: parseTs(item) }))
    .filter((e) => Number.isFinite(e.ts))
    .sort((a, b) => a.ts - b.ts);

  const powerEvents = chargePowerSeries
    .map((item) => ({ kw: Number(item.state), ts: parseTs(item) }))
    .filter((e) => Number.isFinite(e.ts) && Number.isFinite(e.kw))
    .sort((a, b) => a.ts - b.ts);

  if (homeEvents.length === 0) return 0;

  const boundaries = new Set<number>([dayStartMs, nowMs]);
  for (const e of homeEvents) if (e.ts > dayStartMs && e.ts < nowMs) boundaries.add(e.ts);
  for (const e of powerEvents) if (e.ts > dayStartMs && e.ts < nowMs) boundaries.add(e.ts);
  const sorted = [...boundaries].sort((a, b) => a - b);

  let totalKWh = 0;
  let hi = 0;
  let pi = 0;
  let homeOn = false;
  let currentKw = 0;

  for (let i = 0; i < sorted.length - 1; i++) {
    const t0 = sorted[i];
    const t1 = sorted[i + 1];
    while (hi < homeEvents.length && homeEvents[hi].ts <= t0) {
      homeOn = homeEvents[hi].on;
      hi++;
    }
    while (pi < powerEvents.length && powerEvents[pi].ts <= t0) {
      currentKw = powerEvents[pi].kw;
      pi++;
    }
    if (homeOn && t1 > t0) {
      const kw = currentKw >= 0.2 ? currentKw : fallbackPowerKw;
      totalKWh += kw * ((t1 - t0) / 3_600_000);
    }
  }

  return Math.round(totalKWh * 100) / 100;
}
