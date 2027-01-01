import assert from 'node:assert/strict';
import test from 'node:test';
import {
  availableYears,
  computeMonthlyTotals,
  computeYearlyOverview,
  computeYearTotals,
  DEFAULT_RATE_EUR_PER_KM,
  lastUsedRate,
  rideAmount,
  sortRides,
  type BikeRide,
} from './shared.ts';
import { applyBikeRidePatch, parseBikeRideInput } from './validate.ts';

function ride(over: Partial<BikeRide> & Pick<BikeRide, 'ride_date'>): BikeRide {
  return {
    id: over.id ?? over.ride_date,
    person: 'person_1',
    distance_km: 10,
    rate_eur_per_km: 0.36,
    notes: null,
    created_at: `${over.ride_date}T08:00:00Z`,
    ...over,
  };
}

const RIDES: BikeRide[] = [
  ride({ ride_date: '2026-01-05', person: 'person_1', distance_km: 12.5, rate_eur_per_km: 0.35 }),
  ride({ ride_date: '2026-01-20', person: 'person_2', distance_km: 8 }),
  ride({ ride_date: '2026-03-02', person: 'person_1', distance_km: 20 }),
  ride({ ride_date: '2025-12-31', person: 'person_2', distance_km: 5 }),
];

test('rideAmount multiplies km by the stored rate and rounds to cents', () => {
  assert.equal(rideAmount({ distance_km: 12.5, rate_eur_per_km: 0.35 }), 4.38); // 4.375 -> 4.38
  assert.equal(rideAmount({ distance_km: 10, rate_eur_per_km: 0.36 }), 3.6);
});

test('computeYearTotals splits per person and only counts the given year', () => {
  const t = computeYearTotals(RIDES, 2026);
  assert.equal(t.person_1.km, 32.5);
  assert.equal(t.person_1.amount, 4.38 + 7.2);
  assert.equal(t.person_2.km, 8);
  assert.equal(t.person_2.amount, 2.88);
  assert.equal(t.total.rides, 3);
  assert.equal(t.total.amount, 4.38 + 7.2 + 2.88);
});

test('computeMonthlyTotals returns 12 months with the rides in the right month', () => {
  const months = computeMonthlyTotals(RIDES, 2026);
  assert.equal(months.length, 12);
  assert.equal(months[0].total.rides, 2);
  assert.equal(months[0].person_1.km, 12.5);
  assert.equal(months[1].total.rides, 0);
  assert.equal(months[2].person_1.km, 20);
  assert.equal(computeMonthlyTotals(RIDES, 2025)[11].person_2.km, 5);
});

test('computeYearlyOverview lists the most recent year first', () => {
  const overview = computeYearlyOverview(RIDES);
  assert.deepEqual(overview.map((o) => o.year), [2026, 2025]);
  assert.equal(overview[1].totals.total.amount, 1.8);
});

test('availableYears always includes the current year', () => {
  assert.deepEqual(availableYears([], '2027-01-01'), [2027]);
  assert.deepEqual(availableYears(RIDES, '2027-01-01'), [2027, 2026, 2025]);
});

test('lastUsedRate follows the most recent ride and falls back to the default', () => {
  assert.equal(lastUsedRate([]), DEFAULT_RATE_EUR_PER_KM);
  const rides = [ride({ ride_date: '2026-01-01', rate_eur_per_km: 0.35 }), ride({ ride_date: '2026-06-01', rate_eur_per_km: 0.37 })];
  assert.equal(lastUsedRate(rides), 0.37);
  assert.equal(sortRides(rides)[0].ride_date, '2026-06-01');
});

test('parseBikeRideInput accepts comma decimals and rejects bad input', () => {
  const ok = parseBikeRideInput({ ride_date: '2026-05-01', person: 'person_2', distance_km: '12,5', rate_eur_per_km: '0,36', notes: ' werk ' });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.value.distance_km, 12.5);
    assert.equal(ok.value.rate_eur_per_km, 0.36);
    assert.equal(ok.value.notes, 'werk');
  }
  assert.equal(parseBikeRideInput({ ride_date: 'nope', person: 'person_1', distance_km: 1, rate_eur_per_km: 0.36 }).ok, false);
  assert.equal(parseBikeRideInput({ ride_date: '2026-05-01', person: 'iemand', distance_km: 1, rate_eur_per_km: 0.36 }).ok, false);
  assert.equal(parseBikeRideInput({ ride_date: '2026-05-01', person: 'person_1', distance_km: 0, rate_eur_per_km: 0.36 }).ok, false);
  assert.equal(parseBikeRideInput({ ride_date: '2026-05-01', person: 'person_1', distance_km: 5, rate_eur_per_km: -1 }).ok, false);
});

test('applyBikeRidePatch merges only the provided fields', () => {
  const patched = applyBikeRidePatch(RIDES[0], { distance_km: 15 });
  assert.ok(patched.ok);
  if (patched.ok) {
    assert.equal(patched.value.distance_km, 15);
    assert.equal(patched.value.rate_eur_per_km, 0.35);
    assert.equal(patched.value.person, 'person_1');
  }
});
