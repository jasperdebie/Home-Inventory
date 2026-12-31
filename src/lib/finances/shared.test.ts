import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFinanceSummary } from './shared.ts';
import type { Subscription } from '../subscriptions/shared.ts';
import type { EnergyHistorySnapshot } from '../energy/shared.ts';
import type { HouseProject, MaintenanceHome, MaintenanceItem } from '../maintenance/shared.ts';
import type { Voucher } from '../vouchers/shared.ts';
import type { Restaurant } from '../restaurants/shared.ts';

test('buildFinanceSummary combines subscriptions, net energy minus CREG, maintenance per home, vouchers and restaurants', () => {
  const subscriptions: Subscription[] = [
    {
      id: 's1',
      name: 'Internet',
      provider: 'Telenet',
      category: 'internet_mobile',
      amount_eur: 60,
      billing_cycle: 'monthly',
      owner: 'shared',
      shared_with: null,
      status: 'active',
      renewal_date: '2027-01-15',
      notice_days: 0,
      auto_renew: true,
      manage_url: null,
      notes: null,
      created_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 's2',
      name: 'Spotify Family',
      provider: 'Spotify',
      category: 'streaming',
      amount_eur: 18,
      billing_cycle: 'monthly',
      owner: 'shared',
      shared_with: 'Thomas',
      status: 'active',
      renewal_date: null,
      notice_days: 0,
      auto_renew: true,
      manage_url: null,
      notes: null,
      created_at: '2026-01-01T00:00:00Z',
    },
  ];

  const energyHistory: EnergyHistorySnapshot = {
    generatedAt: '2026-12-31T08:00:00Z',
    hourly24h: [],
    daily7d: [],
    monthly: [
      {
        monthKey: '2026-12',
        label: 'dec 26',
        importKWh: 400,
        exportKWh: 10,
        pvKWh: 20,
        gasM3: 100,
        peakW: 3200,
        billedPeakW: 3200,
        electricityEur: 100,
        gasEur: 80,
        capacityEur: 16,
      },
    ],
    rollingPeakAvgW: 3200,
    rollingPeakMonths: 1,
    topPeaks7d: [],
    baseload: null,
    evMonthly: [
      {
        monthKey: '2026-12',
        label: 'dec 26',
        kwh: 200,
        cregRateEur: 0.3225,
        cregQuarterLabel: 'Q4 2026',
        actualCostEur: 51.1,
        reimbursedEur: 64.5,
        marginEur: 13.4,
      },
    ],
  };

  const homes: MaintenanceHome[] = [
    { id: 'h1', name: 'Huis', address: null, sort_order: 0, created_at: '2026-01-01T00:00:00Z' },
    { id: 'h2', name: 'Appartement', address: null, sort_order: 1, created_at: '2026-01-01T00:00:00Z' },
  ];

  const maintenanceItems: MaintenanceItem[] = [
    {
      id: 'm1',
      home_id: 'h1',
      home_name: 'Huis',
      title: 'Ketel',
      area: 'heating',
      interval_months: 24,
      last_done_date: '2026-10-01',
      next_due_date: '2028-10-01',
      provider: null,
      estimated_cost_eur: 160,
      notes: null,
      photo_url: null,
      created_at: '2026-01-01T00:00:00Z',
      logs: [
        {
          id: 'l1',
          item_id: 'm1',
          done_date: '2026-10-01',
          provider: null,
          cost_eur: 165,
          invoice_id: null,
          invoice_title: null,
          photo_url: null,
          notes: null,
          created_at: '2026-10-01T00:00:00Z',
        },
      ],
    },
  ];

  const houseProjects: HouseProject[] = [
    {
      id: 'p1',
      home_id: 'h2',
      home_name: 'Appartement',
      title: 'Schilderen',
      area: 'interior',
      status: 'planned',
      priority: 'medium',
      estimated_cost_eur: 400,
      actual_cost_eur: null,
      target_date: null,
      invoice_id: null,
      invoice_title: null,
      notes: null,
      photos: [],
      created_at: '2026-11-01T00:00:00Z',
    },
  ];

  const vouchers: Voucher[] = [
    {
      id: 'v1',
      store: 'Bol.com',
      title: null,
      initial_amount_eur: 100,
      remaining_amount_eur: 75,
      code: null,
      pin: null,
      owner: 'shared',
      received_from: null,
      received_date: null,
      expires_at: '2027-01-10',
      status: 'active',
      notes: null,
      files: [],
      created_at: '2026-12-01T00:00:00Z',
    },
  ];

  const restaurants: Restaurant[] = [
    {
      id: 'r1',
      name: 'Bistro',
      status: 'visited',
      city: 'Gent',
      cuisine: 'Bistro',
      price_range: 2,
      website: null,
      notes: null,
      score_person_1: 8.5,
      score_person_2: 9,
      latitude: null,
      longitude: null,
      created_at: '2026-12-01T00:00:00Z',
      visits: [
        {
          id: 'rv1',
          restaurant_id: 'r1',
          visit_date: '2026-12-20',
          notes: null,
          created_at: '2026-12-20T00:00:00Z',
          dishes: [
            { name: 'Steak', eaten_by: 'person_1', photo_url: null, notes: null, price_eur: 28 },
            { name: 'Pasta', eaten_by: 'person_2', photo_url: null, notes: null, price_eur: 22 },
          ],
        },
      ],
    },
  ];

  const summary = buildFinanceSummary({
    today: '2026-12-31',
    subscriptions,
    energyHistory,
    homes,
    maintenanceItems,
    houseProjects,
    vouchers,
    restaurants,
  });

  assert.equal(summary.subscriptions.householdMonthly, 72); // 60 + 12 (2/3 van 18)
  assert.equal(summary.subscriptions.thirdPartyMonthly, 6);
  assert.equal(summary.subscriptions.renewalAlertCount, 1);

  assert.equal(summary.energy.available, true);
  assert.equal(summary.energy.currentMonth?.grossEur, 196);
  assert.equal(summary.energy.currentMonth?.evReimbursedEur, 64.5);
  assert.equal(summary.energy.currentMonth?.netEur, 131.5);

  assert.equal(summary.maintenance.spentYearEur, 165);
  assert.equal(summary.maintenance.openProjectsBudgetEur, 400);
  assert.equal(summary.maintenance.byHome.find((h) => h.homeName === 'Huis')?.spentYearEur, 165);
  assert.equal(summary.maintenance.byHome.find((h) => h.homeName === 'Appartement')?.openBudgetEur, 400);

  assert.equal(summary.vouchers.totalRemainingEur, 75);
  assert.equal(summary.vouchers.expiringCount, 1);

  assert.equal(summary.restaurants.visitsThisYear, 1);
  assert.equal(summary.restaurants.spentThisYearEur, 50);

  assert.equal(summary.headline.estimatedMonthlyFixedEur, 203.5); // 72 + 131.5
});
