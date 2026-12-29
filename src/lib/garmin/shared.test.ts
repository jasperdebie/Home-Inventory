import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  activityTypeMeta,
  buildDailyDuelRows,
  buildRecoveryDuelRows,
  compareMetric,
  computeWeeklyActivityStats,
  computeWeeklyScoreboard,
  deriveAthleteName,
  formatDurationMinutes,
  formatPace,
  type GarminAthlete,
} from './shared.ts';

function makeAthlete(id: string, name: string, overrides: Partial<GarminAthlete> = {}): GarminAthlete {
  return {
    id,
    defaultName: name,
    accountLabel: `${name.toLowerCase()}@example.com`,
    lastSynced: '2026-12-29T08:00:00Z',
    daily: {
      steps: 8500,
      stepGoal: 7000,
      yesterdaySteps: 9200,
      weeklyStepAvg: 8456,
      distanceMeters: 6800,
      yesterdayDistanceMeters: 7178,
      weeklyDistanceMetersAvg: 6981,
      activeCalories: 420,
      totalCalories: 2200,
      floorsAscended: 8,
      floorsGoal: 10,
      intensityMinutes: 45,
      intensityGoal: 150,
      activeMinutes: 60,
    },
    recovery: {
      sleepScore: 78,
      sleepQualifier: 'GOOD',
      sleepTotalMinutes: 453,
      sleepNeedMinutes: 480,
      deepSleepMinutes: 83,
      lightSleepMinutes: 310,
      remSleepMinutes: 60,
      awakeMinutes: 20,
      bedtime: '2026-12-28T22:15:00Z',
      wakeTime: '2026-12-29T06:00:00Z',
      bodyBattery: 66,
      bodyBatteryHighest: 78,
      bodyBatteryLowest: 22,
      bodyBatteryCharged: 56,
      bodyBatteryDrained: 12,
      stressAvg: 24,
      stressMax: 61,
      restStressPct: 72,
      restingHr: 58,
      restingHr7dAvg: 60,
      hrvStatus: 'balanced',
      hrvLastNight: 42,
      hrvWeeklyAvg: 40,
      spo2Avg: 96,
    },
    fitness: {
      trainingReadiness: 68,
      trainingStatus: 'productive',
      vo2Max: 44,
      fitnessAge: 31.5,
      chronologicalAge: 36,
      enduranceScore: 4542,
      badges: 410,
      userLevel: 6,
      todayWorkout: 'Tempo',
      nextWorkout: 'Tempo',
      goalEvent: {
        name: 'Halve Marathon Kortrijk',
        date: '2027-04-25',
        daysUntil: 117,
        targetDistanceKm: 21.1,
        eventType: 'running',
      },
    },
    activities: [
      {
        id: '1',
        name: 'Waregem - Base',
        type: 'running',
        startTime: '2026-12-27T09:38:33+00:00',
        distanceMeters: 10541,
        durationSeconds: 4965,
        calories: 859,
        averageHr: 155,
        maxHr: 173,
        elevationGain: 23,
        steps: 13284,
      },
      {
        id: '2',
        name: 'Oude rit',
        type: 'running',
        startTime: '2026-12-10T09:00:00+00:00',
        distanceMeters: 8000,
        durationSeconds: 3600,
        calories: 600,
        averageHr: 150,
        maxHr: 170,
        elevationGain: 15,
        steps: 9500,
      },
    ],
    daily7d: [],
    ...overrides,
  };
}

describe('Garmin shared helpers', () => {
  it('derives clean athlete names from custom HA device names or emails', () => {
    assert.equal(deriveAthleteName('Garmin Sarah', 'sarah@example.com'), 'Sarah');
    assert.equal(deriveAthleteName('Garmin Connect', 'jasper.debie@hotmail.com'), 'Jasper');
    assert.equal(deriveAthleteName(null, 'emma@gmail.com'), 'Emma');
  });

  it('formats durations, running pace and cycling speed cleanly', () => {
    assert.equal(formatDurationMinutes(453), '7u 33m');
    assert.equal(formatDurationMinutes(45), '45 min');
    assert.equal(formatPace(10000, 3000, 'running'), '5:00 /km');
    assert.equal(formatPace(25000, 3600, 'cycling'), '25,0 km/u');
    assert.equal(activityTypeMeta('running').icon, '🏃');
  });

  it('filters and aggregates workouts from the last 7 days only', () => {
    const now = new Date('2026-12-29T15:00:00Z');
    const a = makeAthlete('a', 'Jasper');
    const stats = computeWeeklyActivityStats(a.activities, now);
    assert.equal(stats.workoutCount, 1);
    assert.equal(stats.totalDistanceKm, 10.5);
    assert.equal(stats.totalCalories, 859);
  });

  it('compares higher-is-better and lower-is-better metrics accurately', () => {
    assert.equal(compareMetric(9000, 7500, true), 'a');
    assert.equal(compareMetric(22, 35, false), 'a'); // lower stress wins
    assert.equal(compareMetric(70, 70, true), 'tie');
    assert.equal(compareMetric(null, 50, true), null);
  });

  it('computes head-to-head daily/recovery duels and 7-day scoreboard', () => {
    const now = new Date('2026-12-29T15:00:00Z');
    const jasper = makeAthlete('a', 'Jasper');
    const partner = makeAthlete('b', 'Partner', {
      daily: {
        ...jasper.daily,
        steps: 10200,
        weeklyStepAvg: 9800,
        weeklyDistanceMetersAvg: 7800,
      },
      recovery: {
        ...jasper.recovery,
        sleepScore: 86,
        stressAvg: 18,
        restingHr: 54,
        restingHr7dAvg: 55,
      },
      activities: [],
    });

    const dailyRows = buildDailyDuelRows(jasper, partner);
    assert.equal(dailyRows.find((r) => r.key === 'steps')?.winner, 'b');

    const recRows = buildRecoveryDuelRows(jasper, partner);
    assert.equal(recRows.find((r) => r.key === 'stress')?.winner, 'b');

    const board = computeWeeklyScoreboard(jasper, partner, now);
    // Partner wins weeklySteps, weeklyDistance, sleep7d, rhr7d (4); Jasper wins workoutKm, workoutCount (2).
    assert.equal(board.scoreA, 2);
    assert.equal(board.scoreB, 4);
    assert.equal(board.leader, 'b');
  });
});
