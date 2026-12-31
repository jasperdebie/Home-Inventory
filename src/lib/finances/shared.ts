// Pure aggregatielogica voor het Huishoud-financiën overzicht.
// Combineert bestaande data uit Abonnementen, Energiebeheer, Woningonderhoud, Kadobonnen en Restaurants.
import {
  computeCostTotals,
  isRenewalAlert,
  renewalAlertInfo,
  type Subscription,
} from '../subscriptions/shared.ts';
import type { EnergyHistorySnapshot } from '../energy/shared.ts';
import {
  isMaintenanceAlert,
  maintenanceDueInfo,
  type HouseProject,
  type MaintenanceHome,
  type MaintenanceItem,
} from '../maintenance/shared.ts';
import { computeVoucherTotals, type Voucher } from '../vouchers/shared.ts';
import { visitTotalPrice, type Restaurant } from '../restaurants/shared.ts';

export interface HomeMaintenanceSpend {
  homeId: string | null;
  homeName: string;
  spentYearEur: number;
  openBudgetEur: number;
  openProjectCount: number;
  dueAlertCount: number;
}

export interface EnergyMonthCard {
  monthKey: string;
  label: string;
  electricityEur: number;
  gasEur: number;
  capacityEur: number;
  evReimbursedEur: number;
  grossEur: number;
  netEur: number;
}

export interface FinanceSummary {
  year: string;
  subscriptions: {
    activeCount: number;
    householdMonthly: number;
    householdYearly: number;
    totalMonthly: number;
    person1Monthly: number;
    person2Monthly: number;
    thirdPartyMonthly: number;
    thirdPartyShares: { name: string; monthly: number; yearly: number }[];
    renewalAlertCount: number;
    byCategory: { category: Subscription['category']; monthly: number; yearly: number }[];
  };
  energy: {
    available: boolean;
    currentMonth: EnergyMonthCard | null;
    avgMonthlyNetEur: number | null;
    ytdNetEur: number;
    ytdEvReimbursedEur: number;
    recentMonths: EnergyMonthCard[];
  };
  maintenance: {
    spentYearEur: number;
    openProjectsBudgetEur: number;
    openProjectCount: number;
    dueAlertCount: number;
    byHome: HomeMaintenanceSpend[];
  };
  vouchers: {
    activeCount: number;
    expiringCount: number;
    totalRemainingEur: number;
    sharedRemainingEur: number;
    person1RemainingEur: number;
    person2RemainingEur: number;
  };
  restaurants: {
    visitsThisYear: number;
    spentThisYearEur: number;
    visitedTotal: number;
    wishlistTotal: number;
  };
  headline: {
    estimatedMonthlyFixedEur: number;
    estimatedYearlyTotalEur: number;
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function formatEuro(amount: number | null | undefined, digits = 2): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '–';
  return `€ ${amount.toLocaleString('nl-BE', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function buildFinanceSummary(input: {
  today: string;
  subscriptions: Subscription[];
  energyHistory: EnergyHistorySnapshot | null;
  homes: MaintenanceHome[];
  maintenanceItems: MaintenanceItem[];
  houseProjects: HouseProject[];
  vouchers: Voucher[];
  restaurants: Restaurant[];
}): FinanceSummary {
  const { today, subscriptions, energyHistory, homes, maintenanceItems, houseProjects, vouchers, restaurants } = input;
  const year = today.slice(0, 4);
  const currentMonthKey = today.slice(0, 7);

  // 1. Abonnementen
  const subTotals = computeCostTotals(subscriptions);
  const renewalAlertCount = subscriptions.filter((s) => isRenewalAlert(renewalAlertInfo(s, today).level)).length;

  // 2. Energie + ID.7 CREG-vergoeding
  const evByMonth = new Map<string, number>();
  for (const ev of energyHistory?.evMonthly ?? []) {
    evByMonth.set(ev.monthKey, ev.reimbursedEur);
  }

  const allEnergyMonths: EnergyMonthCard[] = (energyHistory?.monthly ?? []).map((m) => {
    const evReimb = evByMonth.get(m.monthKey) ?? 0;
    const gross = m.electricityEur + m.gasEur + m.capacityEur;
    const net = Math.max(0, gross - evReimb);
    return {
      monthKey: m.monthKey,
      label: m.label,
      electricityEur: r2(m.electricityEur),
      gasEur: r2(m.gasEur),
      capacityEur: r2(m.capacityEur),
      evReimbursedEur: r2(evReimb),
      grossEur: r2(gross),
      netEur: r2(net),
    };
  });

  const currentMonthEnergy =
    allEnergyMonths.find((m) => m.monthKey === currentMonthKey) ??
    (allEnergyMonths.length > 0 ? allEnergyMonths[allEnergyMonths.length - 1] : null);
  const recentMonths = allEnergyMonths.slice(-6);
  const ytdEnergyMonths = allEnergyMonths.filter((m) => m.monthKey.startsWith(year));
  const ytdNetEur = r2(ytdEnergyMonths.reduce((s, m) => s + m.netEur, 0));
  const ytdEvReimbursedEur = r2(ytdEnergyMonths.reduce((s, m) => s + m.evReimbursedEur, 0));
  const avgMonthlyNetEur =
    recentMonths.length > 0 ? r2(recentMonths.reduce((s, m) => s + m.netEur, 0) / recentMonths.length) : null;

  // 3. Woningonderhoud & klusjes per woning
  const homeBuckets = new Map<string, HomeMaintenanceSpend>();
  for (const h of homes) {
    homeBuckets.set(h.id, {
      homeId: h.id,
      homeName: h.name,
      spentYearEur: 0,
      openBudgetEur: 0,
      openProjectCount: 0,
      dueAlertCount: 0,
    });
  }

  const getBucket = (homeId: string | null, homeName: string | null): HomeMaintenanceSpend => {
    const key = homeId ?? '__none__';
    let b = homeBuckets.get(key);
    if (!b) {
      b = {
        homeId,
        homeName: homeName ?? 'Algemeen',
        spentYearEur: 0,
        openBudgetEur: 0,
        openProjectCount: 0,
        dueAlertCount: 0,
      };
      homeBuckets.set(key, b);
    }
    return b;
  };

  let maintSpentYear = 0;
  let maintAlerts = 0;
  for (const item of maintenanceItems) {
    const bucket = getBucket(item.home_id, item.home_name);
    if (isMaintenanceAlert(maintenanceDueInfo(item, today).status)) {
      maintAlerts++;
      bucket.dueAlertCount++;
    }
    for (const log of item.logs ?? []) {
      if (log.done_date.startsWith(year) && typeof log.cost_eur === 'number') {
        maintSpentYear += log.cost_eur;
        bucket.spentYearEur += log.cost_eur;
      }
    }
  }

  let openProjectsBudget = 0;
  let openProjectCount = 0;
  for (const p of houseProjects) {
    const bucket = getBucket(p.home_id, p.home_name);
    if (p.status === 'done') {
      if (
        typeof p.actual_cost_eur === 'number' &&
        (p.target_date?.startsWith(year) || p.created_at.startsWith(year))
      ) {
        maintSpentYear += p.actual_cost_eur;
        bucket.spentYearEur += p.actual_cost_eur;
      }
    } else {
      openProjectCount++;
      bucket.openProjectCount++;
      if (typeof p.estimated_cost_eur === 'number') {
        openProjectsBudget += p.estimated_cost_eur;
        bucket.openBudgetEur += p.estimated_cost_eur;
      }
    }
  }

  const byHome = Array.from(homeBuckets.values()).map((b) => ({
    ...b,
    spentYearEur: r2(b.spentYearEur),
    openBudgetEur: r2(b.openBudgetEur),
  }));

  // 4. Kadobonnen
  const voucherTotals = computeVoucherTotals(vouchers, today);

  // 5. Restaurants
  let visitsThisYear = 0;
  let spentThisYearRest = 0;
  let visitedTotal = 0;
  let wishlistTotal = 0;
  for (const r of restaurants) {
    if (r.status === 'visited') visitedTotal++;
    else wishlistTotal++;
    for (const v of r.visits ?? []) {
      if (v.visit_date.startsWith(year)) {
        visitsThisYear++;
        const total = visitTotalPrice(v.dishes ?? []);
        if (total !== null) spentThisYearRest += total;
      }
    }
  }

  const energyMonthlyEst = currentMonthEnergy?.netEur ?? avgMonthlyNetEur ?? 0;
  const estimatedMonthlyFixedEur = r2(subTotals.householdMonthly + energyMonthlyEst);
  const estimatedYearlyTotalEur = r2(
    subTotals.householdYearly + (avgMonthlyNetEur ?? energyMonthlyEst) * 12 + maintSpentYear,
  );

  return {
    year,
    subscriptions: {
      activeCount: subTotals.activeCount,
      householdMonthly: subTotals.householdMonthly,
      householdYearly: subTotals.householdYearly,
      totalMonthly: subTotals.totalMonthly,
      person1Monthly: subTotals.person1ShareMonthly,
      person2Monthly: subTotals.person2ShareMonthly,
      thirdPartyMonthly: subTotals.thirdPartyMonthly,
      thirdPartyShares: subTotals.thirdPartyShares,
      renewalAlertCount,
      byCategory: subTotals.byCategory,
    },
    energy: {
      available: energyHistory !== null && allEnergyMonths.length > 0,
      currentMonth: currentMonthEnergy,
      avgMonthlyNetEur,
      ytdNetEur,
      ytdEvReimbursedEur,
      recentMonths,
    },
    maintenance: {
      spentYearEur: r2(maintSpentYear),
      openProjectsBudgetEur: r2(openProjectsBudget),
      openProjectCount,
      dueAlertCount: maintAlerts,
      byHome,
    },
    vouchers: voucherTotals,
    restaurants: {
      visitsThisYear,
      spentThisYearEur: r2(spentThisYearRest),
      visitedTotal,
      wishlistTotal,
    },
    headline: {
      estimatedMonthlyFixedEur,
      estimatedYearlyTotalEur,
    },
  };
}
