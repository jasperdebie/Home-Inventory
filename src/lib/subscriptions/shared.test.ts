import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceRenewalDate,
  computeCostTotals,
  monthlyAmount,
  renewalAlertInfo,
  sortSubscriptions,
  yearlyAmount,
  type Subscription,
} from './shared.ts';
import { applySubscriptionPatch, parseSubscriptionInput } from './validate.ts';

function sampleSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Telenet Internet',
    provider: 'Telenet',
    category: 'internet_mobile',
    amount_eur: 60,
    billing_cycle: 'monthly',
    owner: 'shared',
    status: 'active',
    renewal_date: null,
    notice_days: 0,
    auto_renew: true,
    manage_url: 'https://www2.telenet.be',
    notes: null,
    created_at: '2026-12-01T12:00:00Z',
    ...overrides,
  };
}

test('monthlyAmount & yearlyAmount convert all billing cycles accurately', () => {
  assert.equal(monthlyAmount({ amount_eur: 12, billing_cycle: 'monthly' }), 12);
  assert.equal(yearlyAmount({ amount_eur: 12, billing_cycle: 'monthly' }), 144);
  assert.equal(monthlyAmount({ amount_eur: 90, billing_cycle: 'quarterly' }), 30);
  assert.equal(yearlyAmount({ amount_eur: 90, billing_cycle: 'quarterly' }), 360);
  assert.equal(monthlyAmount({ amount_eur: 120, billing_cycle: 'semi_annual' }), 20);
  assert.equal(monthlyAmount({ amount_eur: 240, billing_cycle: 'yearly' }), 20);
  assert.equal(yearlyAmount({ amount_eur: 240, billing_cycle: 'yearly' }), 240);
});

test('computeCostTotals splits shared 50/50 and excludes paused or cancelled subscriptions', () => {
  const subs: Subscription[] = [
    sampleSub({ amount_eur: 60, billing_cycle: 'monthly', owner: 'shared', category: 'internet_mobile' }),
    sampleSub({ id: '2', name: 'Spotify', amount_eur: 12, billing_cycle: 'monthly', owner: 'person_1', category: 'streaming' }),
    sampleSub({ id: '3', name: 'Sport', amount_eur: 240, billing_cycle: 'yearly', owner: 'person_2', category: 'sport_health' }),
    sampleSub({ id: '4', name: 'Oud abo', amount_eur: 50, billing_cycle: 'monthly', status: 'cancelled' }),
    sampleSub({ id: '5', name: 'Gepauzeerd', amount_eur: 15, billing_cycle: 'monthly', status: 'paused' }),
  ];

  const totals = computeCostTotals(subs);
  assert.equal(totals.activeCount, 3);
  assert.equal(totals.totalMonthly, 92);
  assert.equal(totals.totalYearly, 1104);
  assert.equal(totals.sharedMonthly, 60);
  assert.equal(totals.person1ShareMonthly, 42); // 12 + 30
  assert.equal(totals.person2ShareMonthly, 50); // 20 + 30
  assert.equal(totals.byCategory[0].category, 'internet_mobile');
});

test('renewalAlertInfo accounts for notice_days and triggers 30-day & 7-day alerts', () => {
  const today = '2026-12-30';

  // Jaarcontract dat verlengt op 2027-03-15 met 60 dagen opzegtermijn => uiterste opzegdatum 2027-01-14 (15 dagen weg => soon)
  const soonSub = sampleSub({ renewal_date: '2027-03-15', notice_days: 60 });
  const soon = renewalAlertInfo(soonSub, today);
  assert.equal(soon.cancelByDate, '2027-01-14');
  assert.equal(soon.daysUntilCancelBy, 15);
  assert.equal(soon.level, 'soon');

  // Urgent binnen 7 dagen
  const urgentSub = sampleSub({ renewal_date: '2027-01-04', notice_days: 0 });
  assert.equal(renewalAlertInfo(urgentSub, today).level, 'urgent');

  // Ver weg (> 30 dagen)
  const okSub = sampleSub({ renewal_date: '2027-06-01', notice_days: 30 });
  assert.equal(renewalAlertInfo(okSub, today).level, 'ok');

  // Opgezegd geeft nooit alert
  const cancelledSub = sampleSub({ renewal_date: '2027-01-04', status: 'cancelled' });
  assert.equal(renewalAlertInfo(cancelledSub, today).level, 'none');
});

test('advanceRenewalDate moves date forward to the next period in the future', () => {
  assert.equal(advanceRenewalDate('2026-12-31', 'yearly', '2026-12-30'), '2027-12-31');
  assert.equal(advanceRenewalDate('2025-11-01', 'yearly', '2026-12-30'), '2027-11-01');
  assert.equal(advanceRenewalDate('2027-01-15', 'quarterly', '2026-12-30'), '2027-04-15');
});

test('parseSubscriptionInput, applySubscriptionPatch & sortSubscriptions validate and sort cleanly', () => {
  const parsed = parseSubscriptionInput({
    name: '  Autoverzekering  ',
    provider: 'Ethias',
    category: 'insurance',
    amount_eur: '720,50',
    billing_cycle: 'yearly',
    owner: 'shared',
    renewal_date: '2027-03-01',
    notice_days: 60,
    manage_url: 'ethias.be/mijn-account',
  });
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.value.name, 'Autoverzekering');
    assert.equal(parsed.value.amount_eur, 720.5);
    assert.equal(parsed.value.manage_url, 'https://ethias.be/mijn-account');
  }

  const badAmount = parseSubscriptionInput({ name: 'Test', amount_eur: -5 });
  assert.equal(badAmount.ok, false);

  const patched = applySubscriptionPatch(sampleSub(), { status: 'paused', amount_eur: 65 });
  assert.equal(patched.ok, true);
  if (patched.ok) {
    assert.equal(patched.value.status, 'paused');
    assert.equal(patched.value.amount_eur, 65);
  }

  const sorted = sortSubscriptions(
    [
      sampleSub({ id: 'a', name: 'Goedkoop', amount_eur: 10 }),
      sampleSub({ id: 'b', name: 'Duur', amount_eur: 100 }),
    ],
    'cost_desc',
    '2026-12-30',
  );
  assert.deepEqual(sorted.map((s) => s.name), ['Duur', 'Goedkoop']);
});
