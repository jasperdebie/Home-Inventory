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
} as const;

export type EnergyEntityKey = keyof typeof ENERGY_ENTITIES;

// Tellers waarvan we het verbruik "vandaag" berekenen (stand nu - stand om middernacht).
export const DAILY_COUNTERS = ['gridImport', 'gridExport', 'gas', 'batteryCharged', 'batteryDischarged'] as const satisfies readonly EnergyEntityKey[];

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
