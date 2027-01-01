// Types en pure rekenlogica voor "Fietsvergoeding". Geen imports van '@/...' zodat node:test het kan laden.
import { isDateKey, todayKey } from '../tasks/shared.ts';

export { isDateKey, todayKey };

export type BikePerson = 'person_1' | 'person_2';

export interface BikeRide {
  id: string;
  ride_date: string; // YYYY-MM-DD
  person: BikePerson;
  distance_km: number;
  rate_eur_per_km: number;
  notes: string | null;
  created_at: string;
}

/** Vorig gekend tarief dat als startwaarde in het formulier staat; aanpasbaar per rit. */
export const DEFAULT_RATE_EUR_PER_KM = 0.37;

export const MONTH_LABELS = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
] as const;

export function formatEuro(amount: number, digits = 2): string {
  return `€ ${amount.toLocaleString('nl-BE', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function formatKm(km: number): string {
  return `${km.toLocaleString('nl-BE', { minimumFractionDigits: 0, maximumFractionDigits: 1 })} km`;
}

/** Tarief tonen met 2-4 decimalen, bv. "€ 0,36" of "€ 0,3527". */
export function formatRate(rate: number): string {
  return `€ ${rate.toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

/** Vergoeding voor één rit, afgerond op cent. */
export function rideAmount(ride: Pick<BikeRide, 'distance_km' | 'rate_eur_per_km'>): number {
  return Math.round(ride.distance_km * ride.rate_eur_per_km * 100) / 100;
}

export function rideYear(ride: Pick<BikeRide, 'ride_date'>): number {
  return Number(ride.ride_date.slice(0, 4));
}

/** 0-gebaseerde maand (0 = januari). */
export function rideMonth(ride: Pick<BikeRide, 'ride_date'>): number {
  return Number(ride.ride_date.slice(5, 7)) - 1;
}

export interface PersonTotals {
  km: number;
  amount: number;
  rides: number;
}

export interface PeriodTotals {
  person_1: PersonTotals;
  person_2: PersonTotals;
  total: PersonTotals;
}

function emptyTotals(): PersonTotals {
  return { km: 0, amount: 0, rides: 0 };
}

function emptyPeriod(): PeriodTotals {
  return { person_1: emptyTotals(), person_2: emptyTotals(), total: emptyTotals() };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function addRide(period: PeriodTotals, ride: BikeRide): void {
  const amount = rideAmount(ride);
  for (const bucket of [period[ride.person], period.total]) {
    bucket.km = round2(bucket.km + ride.distance_km);
    bucket.amount = round2(bucket.amount + amount);
    bucket.rides += 1;
  }
}

export function computeTotals(rides: BikeRide[]): PeriodTotals {
  const period = emptyPeriod();
  for (const ride of rides) addRide(period, ride);
  return period;
}

/** Totalen voor één kalenderjaar. */
export function computeYearTotals(rides: BikeRide[], year: number): PeriodTotals {
  return computeTotals(rides.filter((r) => rideYear(r) === year));
}

/** 12 maanden (jan..dec) met totalen per persoon voor het gegeven jaar. */
export function computeMonthlyTotals(rides: BikeRide[], year: number): PeriodTotals[] {
  const months = Array.from({ length: 12 }, emptyPeriod);
  for (const ride of rides) {
    if (rideYear(ride) !== year) continue;
    addRide(months[rideMonth(ride)], ride);
  }
  return months;
}

/** Totalen per jaar, recentste jaar eerst. */
export function computeYearlyOverview(rides: BikeRide[]): { year: number; totals: PeriodTotals }[] {
  const byYear = new Map<number, PeriodTotals>();
  for (const ride of rides) {
    const year = rideYear(ride);
    let period = byYear.get(year);
    if (!period) {
      period = emptyPeriod();
      byYear.set(year, period);
    }
    addRide(period, ride);
  }
  return [...byYear.entries()].sort((a, b) => b[0] - a[0]).map(([year, totals]) => ({ year, totals }));
}

/** Beschikbare jaren (recentste eerst); het huidige jaar staat er altijd bij. */
export function availableYears(rides: BikeRide[], today: string): number[] {
  const years = new Set<number>(rides.map(rideYear));
  years.add(Number(today.slice(0, 4)));
  return [...years].sort((a, b) => b - a);
}

/** Recentste rit eerst; bij gelijke datum de laatst aangemaakte. */
export function sortRides(rides: BikeRide[]): BikeRide[] {
  return [...rides].sort((a, b) => {
    if (a.ride_date !== b.ride_date) return a.ride_date < b.ride_date ? 1 : -1;
    return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0;
  });
}

/** Tarief van de recentste rit, als startwaarde voor een nieuwe rit. */
export function lastUsedRate(rides: BikeRide[]): number {
  const [latest] = sortRides(rides);
  return latest ? latest.rate_eur_per_km : DEFAULT_RATE_EUR_PER_KM;
}
