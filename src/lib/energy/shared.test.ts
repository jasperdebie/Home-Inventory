import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSolarForecast,
  computeApplianceAdvice,
  computeBaseloadSummary,
  computeBatteryRoi,
  computeCarChargingEstimate,
  computeCarCostSplit,
  computeCostSummary,
  computeDayStrategy,
  computeDelayTimerAdvice,
  computeHousePower,
  computePendingBatteryAction,
  computeQuarterPeak,
  computeQuarterPeaksFromFiveMin,
  computeSelfConsumption,
  describeCarCharging,
  describeHouseSources,
  formatEuro,
  formatPeakTimestamp,
  formatSafePower,
  getOfficialCregTariff,
  integrateEvChargingKWh,
  parseHomeWizardPeakTimestamp,
  resolveCarChargingState,
  type EnergySnapshot,
} from './shared.ts';

describe('computeQuarterPeak', () => {
  it('returns null when averageDemandW is missing', () => {
    assert.equal(computeQuarterPeak(new Date('2026-12-24T11:50:00'), null, 1000, 3964), null);
  });

  it('projects end-of-quarter peak accurately from Fluvius cumulative demand', () => {
    // 11:50:39 -> 5m39s (339s) verstreken, 561s resterend in kwartier 11:45–12:00.
    const now = new Date(2026, 11, 24, 11, 50, 39);
    const guard = computeQuarterPeak(now, 627, 2882, 3964);
    assert.ok(guard);
    assert.equal(guard.remainingSeconds, 561);
    assert.equal(guard.remainingMinutes, 10);
    assert.equal(guard.referencePeakW, 3964);
    assert.equal(guard.usingMinimumFloor, false);
    // 627 + 2882 * (561 / 900) = 2423.45 W
    assert.equal(Math.round(guard.projectedPeakW), 2423);
    // (3964 - 627) / (561 / 900) = 5353.48 W
    assert.equal(Math.round(guard.maxSafePowerW), 5353);
    assert.equal(guard.status, 'ok');
  });

  it('flags danger when projected peak exceeds reference peak', () => {
    // 11:52:30 -> halverwege kwartier (450s over). Huidige stand 1800 W + 5000 W * 0.5 = 4300 W > 3964 W.
    const now = new Date(2026, 11, 24, 11, 52, 30);
    const guard = computeQuarterPeak(now, 1800, 5000, 3964);
    assert.ok(guard);
    assert.equal(guard.status, 'danger');
    assert.equal(Math.round(guard.projectedPeakW), 4300);
  });

  it('flags exceeded when current demand already surpasses reference peak', () => {
    const now = new Date(2026, 11, 24, 11, 58, 0);
    const guard = computeQuarterPeak(now, 4100, 500, 3964);
    assert.ok(guard);
    assert.equal(guard.status, 'exceeded');
    assert.equal(guard.maxSafePowerW, 0);
  });

  it('uses 2500 W minimum capacity floor when monthly peak is lower', () => {
    const now = new Date(2026, 11, 24, 11, 45, 0);
    const guard = computeQuarterPeak(now, 0, 2000, 1800);
    assert.ok(guard);
    assert.equal(guard.referencePeakW, 2500);
    assert.equal(guard.usingMinimumFloor, true);
    assert.equal(guard.status, 'ok');
  });

  it('ignores solar export (negative powerW) when projecting peak', () => {
    const now = new Date(2026, 11, 24, 11, 50, 0);
    const guard = computeQuarterPeak(now, 1000, -2500, 3000);
    assert.ok(guard);
    assert.equal(guard.projectedPeakW, 1000);
  });

  it('caps very large safe power readings cleanly', () => {
    assert.equal(formatSafePower(15000), '> 12 kW');
    assert.equal(formatSafePower(Infinity), '> 12 kW');
    assert.equal(formatSafePower(3200), '3,20 kW');
  });

  it('parses and formats HomeWizard monthly peak timestamps', () => {
    const iso = parseHomeWizardPeakTimestamp(261216224500);
    assert.equal(iso, '2026-12-16T22:45:00');
    assert.equal(parseHomeWizardPeakTimestamp('invalid'), null);
    const label = formatPeakTimestamp(iso);
    assert.ok(label && label.includes('16') && label.includes('22:45'));
  });
});

describe('buildSolarForecast', () => {
  it('computes daily totals, remaining kWh and best 2-hour window', () => {
    const times = [
      '2026-12-24T10:00',
      '2026-12-24T11:00',
      '2026-12-24T12:00',
      '2026-12-24T13:00',
      '2026-12-24T14:00',
      '2026-12-25T12:00',
    ];
    // 1.5 kWp * 0.86 = 1.29 W per (W/m2)
    const gti = [100, 200, 400, 350, 150, 200];
    const f = buildSolarForecast(times, gti, '2026-12-24', '2026-12-25', 12, 30, 1.5, 0.86);

    assert.equal(f.peakW, Math.round(400 * 1.29)); // 516 W
    assert.equal(f.currentEstW, 516);
    assert.equal(f.bestWindow, '12:00–14:00');
    assert.equal(f.bestWindowStartHour, 12);
    assert.equal(f.hourlyToday.length, 5);
    // Remaining at 12:30 = 50% of 12h (258) + 13h (452) + 14h (194) = 904 Wh
    assert.ok(f.todayRemainingKWh > 0.85 && f.todayRemainingKWh < 0.95);
    assert.ok(f.tomorrowTotalKWh > 0.25 && f.tomorrowTotalKWh < 0.27);
  });
});

describe('computeApplianceAdvice', () => {
  const baseSnapshot: EnergySnapshot = {
    updatedAt: '2026-12-24T11:00:00.000Z',
    grid: {
      powerW: 200,
      averageDemandW: 100,
      peakMonthW: 3964,
      peakMonthAt: '2026-12-16T22:45:00',
      tariff: 1,
      importTodayKWh: 3,
      exportTodayKWh: 0,
    },
    gas: { todayM3: 0.5 },
    climate: { indoorTempC: 19.8, outdoorTempC: 10 },
    battery: {
      socPercent: 50,
      powerW: 0,
      remainingKWh: 2.5,
      capacityKWh: 5.12,
      chargedTodayKWh: 0,
      dischargedTodayKWh: 0,
      totalChargedKWh: 681.33,
      totalDischargedKWh: 518.54,
      maxDischargeW: 800,
      operatingMode: 'Auto',
      efficiencyPercent: 76.2,
      bufferChargingActive: false,
      pendingAction: null,
    },
    pv: {
      powerW: 200,
      todayKWh: 1.0,
    },
    solar: {
      kwp: 1.5,
      todayTotalKWh: 2.2,
      todayRemainingKWh: 1.8,
      tomorrowTotalKWh: 0.3,
      currentEstW: 250,
      peakW: 500,
      bestWindow: '12:00–14:00',
      bestWindowStartHour: 12,
      hourlyToday: [],
      hourlyTomorrow: [],
    },
    carChargingHome: false,
    car: null,
    automations: [],
  };

  it('prioritizes peak danger over solar availability', () => {
    const guard = computeQuarterPeak(new Date(2026, 11, 24, 11, 52, 0), 2000, 5000, 3964);
    const advice = computeApplianceAdvice({ ...baseSnapshot, grid: { ...baseSnapshot.grid, powerW: -500 } }, guard, 12);
    assert.equal(advice.level, 'caution');
  });

  it('recommends waiting when best solar window is still ahead', () => {
    const guard = computeQuarterPeak(new Date(2026, 11, 24, 10, 5, 0), 100, 200, 3964);
    const advice = computeApplianceAdvice(baseSnapshot, guard, 10);
    assert.equal(advice.level, 'wait');
    assert.match(advice.title, /12:00–14:00/);
  });

  it('recommends running appliances when exporting to the grid', () => {
    const guard = computeQuarterPeak(new Date(2026, 11, 24, 12, 5, 0), 50, -600, 3964);
    const advice = computeApplianceAdvice({ ...baseSnapshot, grid: { ...baseSnapshot.grid, powerW: -600 } }, guard, 12);
    assert.equal(advice.level, 'good');
  });
});

describe('PV house power and self-consumption', () => {
  it('computes house power from grid + pv + battery balance', () => {
    // Zon 1000 W, batterij laadt 600 W (-600), net 0 W -> huis gebruikt 400 W.
    assert.equal(computeHousePower(0, 1000, -600), 400);
    // Zon 1200 W, teruglevering 700 W (-700), batterij 0 W -> huis gebruikt 500 W.
    assert.equal(computeHousePower(-700, 1200, 0), 500);
    // Avond: zon 0 W, batterij ontlaadt 481 W, net 0 W -> huis gebruikt 481 W.
    assert.equal(computeHousePower(0, 0, 481), 481);
    assert.equal(computeHousePower(null, 500, 0), null);
    // Batterij offline -> geen foutieve 0 W tonen.
    assert.equal(computeHousePower(-72, 37, 0, false), null);
  });

  it('describes active power sources clearly', () => {
    assert.equal(describeHouseSources(-72, 37, 0, false), 'Wacht op batterijdata');
    assert.equal(describeHouseSources(500, 0, 0, true), 'Volledig van het net');
    assert.equal(describeHouseSources(0, 400, 0, true), 'Volledig uit zonnepanelen');
    assert.equal(describeHouseSources(0, 0, 600, true), 'Volledig uit batterij');
    assert.equal(describeHouseSources(800, 100, 500, true), 'Uit net + zon + batterij');
  });

  it('computes self-consumption percentage safely', () => {
    const sc = computeSelfConsumption(2.23, 0.23);
    assert.ok(sc);
    assert.equal(sc.percent, 90);
    assert.equal(Math.round(sc.selfUsedKWh * 100) / 100, 2.0);
    assert.equal(computeSelfConsumption(0.02, 0), null);
  });
});

describe('computeCostSummary & computeDayStrategy', () => {
  const sample: EnergySnapshot = {
    updatedAt: '2026-12-25T09:00:00.000Z',
    grid: {
      powerW: 500,
      averageDemandW: 300,
      peakMonthW: 3964,
      peakMonthAt: '2026-12-16T22:45:00',
      tariff: 1,
      importTodayKWh: 10,
      exportTodayKWh: 0.5,
    },
    gas: { todayM3: 2 },
    climate: { indoorTempC: 20, outdoorTempC: 9.5 },
    battery: {
      socPercent: 40,
      powerW: 0,
      remainingKWh: 2.0,
      capacityKWh: 5.12,
      chargedTodayKWh: 0,
      dischargedTodayKWh: 0,
      totalChargedKWh: 681.33,
      totalDischargedKWh: 518.54,
      maxDischargeW: 800,
      operatingMode: 'Auto',
      efficiencyPercent: 76.2,
      bufferChargingActive: false,
      pendingAction: null,
    },
    pv: { powerW: 50, todayKWh: 2.5 },
    solar: {
      kwp: 1.5,
      todayTotalKWh: 0.3,
      todayRemainingKWh: 0.3,
      tomorrowTotalKWh: 4.5,
      currentEstW: 20,
      peakW: 60,
      bestWindow: null,
      bestWindowStartHour: null,
      hourlyToday: [],
      hourlyTomorrow: [],
    },
    carChargingHome: false,
    car: null,
    automations: [],
  };

  it('computes daily electricity, gas, solar savings and monthly capacity cost', () => {
    const c = computeCostSummary(sample);
    // 10 * 0.2555 - 0.5 * 0.0244 = 2.5428
    assert.ok(c.electricityTodayEur !== null && Math.abs(c.electricityTodayEur - 2.5428) < 0.001);
    // 2 * 0.7903 = 1.5806
    assert.ok(c.gasTodayEur !== null && Math.abs(c.gasTodayEur - 1.5806) < 0.001);
    // selfUsed = 2.0 * 0.2555 + 0.5 * 0.0244 = 0.5232
    assert.ok(c.solarSavedTodayEur !== null && Math.abs(c.solarSavedTodayEur - 0.5232) < 0.001);
    // extra above 2.5 kW: 1.464 kW * (60.5 / 12) = 7.381
    assert.ok(c.capacityMonthExtraEur !== null && Math.abs(c.capacityMonthExtraEur - 7.381) < 0.01);
    assert.equal(formatEuro(2.5428), '€ 2,54');
  });

  it('recommends peak reserve on cloudy days and solar mode on sunny days', () => {
    const cloudy = computeDayStrategy(sample);
    assert.ok(cloudy);
    assert.equal(cloudy.kind, 'cloudy');
    assert.equal(cloudy.recommendedMaxDischargeW, 0);

    const sunny = computeDayStrategy({
      ...sample,
      solar: { ...sample.solar!, todayTotalKWh: 6.5, bestWindow: '12:00–14:00', bestWindowStartHour: 12 },
    });
    assert.ok(sunny);
    assert.equal(sunny.kind, 'sunny');
    assert.equal(sunny.recommendedMaxDischargeW, 800);
  });
});

describe('computePendingBatteryAction', () => {
  it('computes remaining 30s relock countdown after dropping below 1200 W', () => {
    const t0 = Date.parse('2026-12-25T17:30:00.000Z');
    const series = [
      { state: '1800.0', last_changed: new Date(t0 - 45_000).toISOString() },
      { state: '1100.0', last_changed: new Date(t0 - 12_000).toISOString() },
      { state: '950.0', last_changed: new Date(t0 - 5_000).toISOString() },
    ];
    const pending = computePendingBatteryAction(series, 'relock', t0);
    assert.ok(pending);
    assert.equal(pending.kind, 'relock');
    assert.equal(pending.totalSeconds, 30);
    assert.equal(pending.targetAt, new Date(t0 + 18_000).toISOString());
  });

  it('returns null when power was already below 1200 W without a recent crossing', () => {
    const t0 = Date.parse('2026-12-25T17:30:00.000Z');
    const series = [
      { state: '450.0', last_changed: new Date(t0 - 120_000).toISOString() },
      { state: '420.0', last_changed: new Date(t0 - 10_000).toISOString() },
    ];
    assert.equal(computePendingBatteryAction(series, 'relock', t0), null);
  });

  it('computes 20s unlock countdown after exceeding 2500 W', () => {
    const t0 = Date.parse('2026-12-25T17:30:00.000Z');
    const series = [
      { state: '1200.0', last_changed: new Date(t0 - 30_000).toISOString() },
      { state: '2850.0', last_changed: new Date(t0 - 8_000).toISOString() },
    ];
    const pending = computePendingBatteryAction(series, 'unlock', t0);
    assert.ok(pending);
    assert.equal(pending.kind, 'unlock');
    assert.equal(pending.totalSeconds, 20);
    assert.equal(pending.targetAt, new Date(t0 + 12_000).toISOString());
  });
});

describe('describeCarCharging', () => {
  it('formats active charging with power, manual home charging, and idle states', () => {
    assert.deepEqual(describeCarCharging(true, 'charge_state_charging', 2.3, true), {
      label: 'Aan het laden · 2,3 kW',
      tone: 'green',
    });
    assert.deepEqual(describeCarCharging(false, 'charge_state_ready_for_charging', 0, true), {
      label: 'Thuisladen actief (handmatig)',
      tone: 'amber',
    });
    assert.deepEqual(describeCarCharging(false, 'charge_state_ready_for_charging', 0, false), {
      label: 'Klaar om te laden',
      tone: 'muted',
    });
    assert.deepEqual(describeCarCharging(false, 'charge_state_charge_purpose_reached', 0, false), {
      label: 'Laaddoel bereikt',
      tone: 'green',
    });
  });
});

describe('ID.7 charging ETA, CREG split, EV kWh integration & battery ROI', () => {
  it('estimates remaining charging time and ETA accurately', () => {
    const now = new Date(2026, 11, 26, 11, 0, 0);
    const est = computeCarChargingEstimate(
      {
        name: 'VW ID.7 Tourer Pro',
        socPercent: 69,
        rangeKm: 282,
        energyKWh: 48.5,
        capacityKWh: 75.4,
        targetSocPercent: 100,
        charging: true,
        chargePowerKw: 1.6,
        chargeState: 'charge_state_charging_hv_battery',
        chargeType: 'charge_type_ac',
        locked: true,
        mileageKm: 50266,
        outsideTempC: 11.5,
        lastUpdated: null,
        minutesAgo: 5,
        status: 'ok',
        chargedTodayKWh: 17.6,
      },
      now,
      0.9,
    );
    assert.ok(est);
    // 31% of 75.4 = 23.374 kWh battery -> / 0.9 = 25.971 kWh grid -> / 1.6 = 16.23h
    assert.ok(est.remainingBatteryKWh > 23.3 && est.remainingBatteryKWh < 23.45);
    assert.ok(est.hoursRemaining > 16.1 && est.hoursRemaining < 16.35);
    assert.match(est.etaLabel, /morgen/);
  });

  it('splits today electricity cost into private house vs employer CREG reimbursement', () => {
    const split = computeCarCostSplit(
      {
        updatedAt: '2026-12-26T11:00:00.000Z',
        grid: {
          powerW: 2000,
          averageDemandW: 1500,
          peakMonthW: 3964,
          peakMonthAt: null,
          tariff: 1,
          importTodayKWh: 25,
          exportTodayKWh: 0,
        },
        gas: { todayM3: 1 },
        climate: { indoorTempC: 19.8, outdoorTempC: 10 },
        battery: {
          socPercent: 23,
          powerW: 0,
          remainingKWh: 1.2,
          capacityKWh: 5.12,
          chargedTodayKWh: 0,
          dischargedTodayKWh: 0,
          totalChargedKWh: 681.33,
          totalDischargedKWh: 518.54,
          maxDischargeW: 0,
          operatingMode: 'Auto',
          efficiencyPercent: 76,
          bufferChargingActive: false,
          pendingAction: null,
        },
        pv: { powerW: 0, todayKWh: 0 },
        solar: null,
        carChargingHome: true,
        car: {
          name: 'VW ID.7 Tourer Pro',
          socPercent: 69,
          rangeKm: 282,
          energyKWh: 48.5,
          capacityKWh: 75.4,
          targetSocPercent: 100,
          charging: true,
          chargePowerKw: 1.6,
          chargeState: 'charge_state_charging_hv_battery',
          chargeType: 'charge_type_ac',
          locked: true,
          mileageKm: 50266,
          outsideTempC: 11.5,
          lastUpdated: null,
          minutesAgo: 5,
          status: 'ok',
          chargedTodayKWh: 17.6,
        },
        automations: [],
      },
      0.31,
    );
    assert.ok(split);
    assert.equal(Math.round(split.privateKWh * 10) / 10, 7.4);
    assert.ok(Math.abs(split.evReimbursedEur - 17.6 * 0.31) < 0.01);
    assert.ok(split.evMarginEur > 0);
  });

  it('computes lifetime battery ROI, payback percentage and remaining years', () => {
    const roi = computeBatteryRoi(681.33, 518.54, 1300, '2026-08', new Date('2026-12-26T10:00:00Z'));
    assert.ok(roi);
    // 518.54 * 0.2555 - 681.33 * 0.0244 = 132.487 - 16.624 = 115.86
    assert.ok(Math.abs(roi.netSavedEur - 115.86) < 0.05);
    assert.equal(roi.effectiveEfficiencyPct, 76);
    assert.ok(roi.paybackPercent > 8.8 && roi.paybackPercent < 9.1);
    assert.ok(roi.annualSavedEur !== null && roi.annualSavedEur > 250 && roi.annualSavedEur < 330);
    assert.ok(roi.remainingYears !== null && roi.remainingYears > 3.5 && roi.remainingYears < 4.8);
    assert.ok(roi.remainingYearsLabel && roi.remainingYearsLabel.includes('jaar'));
  });

  it('integrates EV home charging kWh from HA boolean and power history', () => {
    const t0 = Date.parse('2026-12-26T00:00:00.000Z');
    const now = t0 + 10 * 3_600_000; // 10 hours later
    const homeSeries = [
      { state: 'on', last_changed: new Date(t0 - 3_600_000).toISOString() },
      { state: 'off', last_changed: new Date(t0 + 5 * 3_600_000).toISOString() },
    ];
    const powerSeries = [{ state: '1.6', last_changed: new Date(t0 - 3_600_000).toISOString() }];
    // 5 hours at 1.6 kW = 8.0 kWh
    assert.equal(integrateEvChargingKWh(homeSeries, powerSeries, t0, now), 8);
  });

  it('selects the exact official Flanders CREG quarterly tariff for a given date', () => {
    const q4 = getOfficialCregTariff(new Date(2026, 11, 26));
    assert.equal(q4.quarterKey, '2026-Q4');
    assert.equal(q4.rateEurPerKWh, 0.3225);
    assert.equal(q4.isExactMatch, true);

    const q1Next = getOfficialCregTariff(new Date(2027, 0, 5));
    assert.equal(q1Next.quarterKey, '2027-Q1');
    assert.equal(q1Next.rateEurPerKWh, 0.3616);
    assert.equal(q1Next.isExactMatch, true);
  });

  it('ignores stale AC charging state once home charging switched off', () => {
    assert.equal(resolveCarChargingState(true, 'charge_type_ac', false, 46), false);
    assert.equal(resolveCarChargingState(true, 'charge_type_ac', true, 46), true);
    assert.equal(resolveCarChargingState(true, 'charge_type_dc', false, 30), true);
    assert.equal(resolveCarChargingState(true, 'charge_type_ac', false, 10), true);
  });
});

describe('Delay timer, baseload detector & 7-day top quarter peaks', () => {
  it('recommends delaying only when today still has a better solar window or peak/cooking conflict', () => {
    const morning = new Date(2026, 11, 26, 9, 0, 0);
    const base: EnergySnapshot = {
      updatedAt: morning.toISOString(),
      grid: { powerW: 500, averageDemandW: 300, peakMonthW: 3964, peakMonthAt: null, tariff: 1, importTodayKWh: 10, exportTodayKWh: 0 },
      gas: { todayM3: 1 },
      climate: { indoorTempC: 20, outdoorTempC: 9 },
      battery: {
        socPercent: 25,
        powerW: 0,
        remainingKWh: 1.2,
        capacityKWh: 5.12,
        chargedTodayKWh: 0,
        dischargedTodayKWh: 0,
        totalChargedKWh: 680,
        totalDischargedKWh: 520,
        maxDischargeW: 0,
        operatingMode: 'Auto',
        efficiencyPercent: 76,
        bufferChargingActive: false,
        pendingAction: null,
      },
      pv: { powerW: 30, todayKWh: 0.1 },
      solar: {
        kwp: 1.5,
        todayTotalKWh: 3.2,
        todayRemainingKWh: 3.1,
        tomorrowTotalKWh: 2.5,
        currentEstW: 40,
        peakW: 680,
        bestWindow: '12:00–14:00',
        bestWindowStartHour: 12,
        hourlyToday: [
          { hour: 9, label: '09u', watts: 40 },
          { hour: 12, label: '12u', watts: 680 },
          { hour: 13, label: '13u', watts: 610 },
        ],
        hourlyTomorrow: [],
      },
      carChargingHome: false,
      car: null,
      automations: [],
    };
    const advice = computeDelayTimerAdvice(base, null, morning);
    assert.ok(advice);
    assert.equal(advice.delayHours, 3);
    assert.equal(advice.startLabel, '12:00');

    // Op een rustige grijze namiddag (14:00) zonder beter zonvenster vandaag: null (geen ruis).
    const greyAfternoon = new Date(2026, 11, 26, 14, 0, 0);
    assert.equal(computeDelayTimerAdvice(base, null, greyAfternoon), null);

    // Tijdens kookpiek (17:30): adviseer +2u (19:00).
    const cooking = new Date(2026, 11, 26, 17, 30, 0);
    const cookAdvice = computeDelayTimerAdvice(base, null, cooking);
    assert.ok(cookAdvice);
    assert.equal(cookAdvice.startLabel, '19:00');
  });

  it('computes quiet night baseload while filtering out car-charging nights', () => {
    const nightMeans = [185, 190, 210, 175, 220, 1780, 1810, 195, 180];
    const base = computeBaseloadSummary(nightMeans);
    assert.ok(base);
    assert.equal(base.sampleHours, 7);
    assert.ok(base.watts >= 180 && base.watts <= 195);
    assert.equal(base.rating, 'normal');
    assert.ok(base.annualEur > 350 && base.annualEur < 460);
  });

  it('aggregates 5-minute P1 power stats into exact 15-minute Fluvius quarter peaks', () => {
    const q1 = Date.UTC(2026, 11, 26, 12, 0, 0);
    const q2 = Date.UTC(2026, 11, 26, 12, 15, 0);
    const series = [
      { start: q1, mean: 1200 },
      { start: q1 + 300_000, mean: 1500 },
      { start: q1 + 600_000, mean: 1800 }, // avg 1500 W
      { start: q2, mean: 3000 },
      { start: q2 + 300_000, mean: 3300 },
      { start: q2 + 600_000, mean: 3600 }, // avg 3300 W
    ];
    const { topPeaks, dailyPeakByDate } = computeQuarterPeaksFromFiveMin(
      series,
      (ts) => new Date(ts).toISOString(),
      () => '2026-12-26',
      5,
    );
    assert.equal(topPeaks.length, 2);
    assert.equal(topPeaks[0].watts, 3300);
    assert.equal(topPeaks[1].watts, 1500);
    assert.equal(dailyPeakByDate.get('2026-12-26'), 3300);
  });
});
