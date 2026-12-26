'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { InfoButton } from '@/components/energy/InfoButton';
import {
  computeBatteryRoi,
  ENERGY_TARIFFS,
  formatAmount,
  formatEuro,
  formatPower,
  MIN_CAPACITY_PEAK_W,
  type BaseloadSummary,
  type EnergyHistorySnapshot,
  type EnergySnapshot,
} from '@/lib/energy/shared';

type Props = {
  battery: EnergySnapshot['battery'];
  history: EnergyHistorySnapshot | null;
  batteryPurchaseEur: number;
  batteryStartMonth: string;
  onUpdateBatteryPurchaseEur: (value: number) => void;
  onUpdateBatteryStartMonth: (value: string) => void;
  onHistoryMutated: () => void;
};

const BASELOAD_META: Record<BaseloadSummary['rating'], { badge: string; label: string }> = {
  low: { badge: 'bg-emerald-100 text-emerald-800', label: 'Laag sluimerverbruik' },
  normal: { badge: 'bg-amber-100 text-amber-800', label: 'Normaal sluimerverbruik' },
  high: { badge: 'bg-red-100 text-red-700', label: 'Hoog sluimerverbruik' },
};

function formatStartMonth(ym: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return ym;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 15));
  return dt.toLocaleDateString('nl-BE', { month: 'short', year: 'numeric' });
}

export function EnergyMonthlySection({
  battery,
  history,
  batteryPurchaseEur,
  batteryStartMonth,
  onUpdateBatteryPurchaseEur,
  onUpdateBatteryStartMonth,
  onHistoryMutated,
}: Props) {
  const { toast } = useToast();
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceInput, setPriceInput] = useState(String(batteryPurchaseEur));
  const [monthInput, setMonthInput] = useState(batteryStartMonth);

  const [editingPeakMonth, setEditingPeakMonth] = useState<string | null>(null);
  const [peakKwInput, setPeakKwInput] = useState('');
  const [savingPeak, setSavingPeak] = useState(false);

  const [editingEvMonth, setEditingEvMonth] = useState<string | null>(null);
  const [evKwhInput, setEvKwhInput] = useState('');
  const [savingEv, setSavingEv] = useState(false);

  const roi = computeBatteryRoi(
    battery.totalChargedKWh,
    battery.totalDischargedKWh,
    batteryPurchaseEur,
    batteryStartMonth,
  );
  const monthly = history?.monthly ?? [];
  const evMonthly = history?.evMonthly ?? [];
  const baseload = history?.baseload ?? null;

  function saveSettings() {
    const parsed = Number(priceInput.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) {
      onUpdateBatteryPurchaseEur(Math.round(parsed));
    }
    if (/^\d{4}-\d{2}$/.test(monthInput)) {
      onUpdateBatteryStartMonth(monthInput);
    }
    setEditingPrice(false);
  }

  async function saveMonthPeak(monthKey: string) {
    const kw = Number(peakKwInput.replace(',', '.'));
    if (!Number.isFinite(kw) || kw < 0 || kw > 25) {
      toast('Vul een geldige maandpiek in kW in (bv. 3,45)', 'error');
      return;
    }
    setSavingPeak(true);
    try {
      const res = await fetch('/api/energy/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'monthlyPeak', monthKey, peakW: Math.round(kw * 1000) }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast(body.error ?? 'Maandpiek opslaan mislukt', 'error');
      } else {
        toast(`✓ Maandpiek opgeslagen (${kw.toLocaleString('nl-BE', { maximumFractionDigits: 2 })} kW)`);
        setEditingPeakMonth(null);
        onHistoryMutated();
      }
    } catch {
      toast('Geen verbinding met de server', 'error');
    } finally {
      setSavingPeak(false);
    }
  }

  async function saveEvMonth(monthKey: string) {
    const kwh = Number(evKwhInput.replace(',', '.'));
    if (!Number.isFinite(kwh) || kwh < 0 || kwh > 5000) {
      toast('Vul een geldig aantal kWh in', 'error');
      return;
    }
    setSavingEv(true);
    try {
      const res = await fetch('/api/energy/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'evMonthKWh', monthKey, kwh }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast(body.error ?? 'ID.7 maandtotaal opslaan mislukt', 'error');
      } else {
        toast(`✓ ID.7 maandtotaal bijgewerkt (${formatAmount(kwh, 'kWh', 1)})`);
        setEditingEvMonth(null);
        onHistoryMutated();
      }
    } catch {
      toast('Geen verbinding met de server', 'error');
    } finally {
      setSavingEv(false);
    }
  }

  if (!roi && monthly.length === 0 && !baseload && evMonthly.length === 0) return null;

  const capAvgMonthEur =
    history?.rollingPeakAvgW !== null && history?.rollingPeakAvgW !== undefined
      ? (history.rollingPeakAvgW / 1000) * (ENERGY_TARIFFS.capacityPerKwYear / 12)
      : null;

  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          📈 Maandoverzicht, ID.7 CREG &amp; batterij-ROI
        </h2>
        <InfoButton infoKey="monthlyRoi" />
      </div>

      <div className="space-y-3">
        {baseload && (
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">🌙</span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-gray-900">Sluimerverbruik (nachtbasislast)</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${BASELOAD_META[baseload.rating].badge}`}>
                      {BASELOAD_META[baseload.rating].label}
                    </span>
                  </div>
                  <div className="text-xs text-gray-500">
                    Gemeten over {baseload.sampleHours} rustige nachturen (01:00–05:00, excl. autoladen)
                  </div>
                </div>
              </div>
              <div className="flex items-baseline gap-4 tabular-nums">
                <div className="text-right">
                  <div className="text-lg font-bold text-gray-900">~{baseload.watts} W</div>
                  <div className="text-[11px] text-gray-400">continu</div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-gray-900">{formatEuro(baseload.annualEur)}/jr</div>
                  <div className="text-[11px] text-gray-400">
                    ~{baseload.annualKWh.toLocaleString('nl-BE')} kWh · {formatEuro(baseload.monthlyEur)}/mnd
                  </div>
                </div>
              </div>
            </div>
          </Card>
        )}

        {evMonthly.length > 0 && (
          <Card className="space-y-3 p-5">
            <div>
              <div className="text-sm font-semibold text-gray-900">🚗 ID.7 thuisladen per maand (CREG-check)</div>
              <div className="text-xs text-gray-500">
                Vergelijk eenvoudig met je maandelijkse laadpaal-afrekening (Optimile / werkgever) · klik op kWh om exact bij te stellen
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-[11px] text-gray-400">
                    <th className="pb-2 font-medium">Maand</th>
                    <th className="pb-2 text-right font-medium">Thuis geladen</th>
                    <th className="pb-2 text-right font-medium">Eigen kost</th>
                    <th className="pb-2 text-right font-medium">CREG vergoeding</th>
                    <th className="pb-2 text-right font-medium">Netto marge</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 tabular-nums">
                  {evMonthly.map((row) => (
                    <tr key={row.monthKey} className="text-gray-700">
                      <td className="py-2 font-medium capitalize text-gray-900">
                        <div>{row.label}</div>
                        <div className="text-[10px] font-normal text-gray-400">
                          {row.cregQuarterLabel} · {(row.cregRateEur * 100).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} c€
                        </div>
                      </td>
                      <td className="py-2 text-right">
                        {editingEvMonth === row.monthKey ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={evKwhInput}
                              onChange={(e) => setEvKwhInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void saveEvMonth(row.monthKey);
                                if (e.key === 'Escape') setEditingEvMonth(null);
                              }}
                              className="w-16 rounded border border-sky-300 px-1.5 py-0.5 text-right text-xs text-gray-900 focus:border-sky-500 focus:outline-none"
                              aria-label="ID.7 kWh voor deze maand"
                            />
                            <button
                              type="button"
                              disabled={savingEv}
                              onClick={() => void saveEvMonth(row.monthKey)}
                              className="rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                            >
                              OK
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEvKwhInput(String(row.kwh).replace('.', ','));
                              setEditingEvMonth(row.monthKey);
                            }}
                            className="font-medium text-sky-700 hover:underline"
                            title="Klik om het maandtotaal in kWh aan te passen"
                          >
                            {formatAmount(row.kwh, 'kWh', 1)}
                          </button>
                        )}
                      </td>
                      <td className="py-2 text-right">{formatEuro(row.actualCostEur)}</td>
                      <td className="py-2 text-right font-semibold text-emerald-700">+{formatEuro(row.reimbursedEur)}</td>
                      <td className="py-2 text-right font-semibold text-sky-900">
                        {row.marginEur >= 0 ? `+${formatEuro(row.marginEur)}` : formatEuro(row.marginEur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {roi && (
          <Card className="space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-gray-900">🔋 Marstek Venus E opbrengst (totaal)</div>
                <div className="text-xs text-gray-500">
                  {formatAmount(roi.totalDischargedKWh, 'kWh', 0)} ontladen · {formatAmount(roi.totalChargedKWh, 'kWh', 0)} geladen
                  {roi.effectiveEfficiencyPct !== null ? ` · rendement ${roi.effectiveEfficiencyPct}%` : ''}
                </div>
              </div>
              {!editingPrice ? (
                <button
                  type="button"
                  onClick={() => {
                    setPriceInput(String(batteryPurchaseEur));
                    setMonthInput(batteryStartMonth);
                    setEditingPrice(true);
                  }}
                  className="text-xs font-medium text-amber-700 hover:underline"
                >
                  {formatEuro(batteryPurchaseEur)} · sinds {formatStartMonth(batteryStartMonth)} · aanpassen
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-gray-500">€</span>
                  <input
                    type="number"
                    min="100"
                    step="50"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveSettings();
                      if (e.key === 'Escape') setEditingPrice(false);
                    }}
                    className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-xs tabular-nums text-gray-900 focus:border-amber-500 focus:outline-none"
                    aria-label="Aankoopprijs thuisbatterij in euro"
                  />
                  <input
                    type="month"
                    value={monthInput}
                    onChange={(e) => setMonthInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveSettings();
                      if (e.key === 'Escape') setEditingPrice(false);
                    }}
                    className="rounded-lg border border-gray-300 px-2 py-1 text-xs text-gray-900 focus:border-amber-500 focus:outline-none"
                    aria-label="Startmaand thuisbatterij"
                  />
                  <Button size="sm" variant="secondary" onClick={saveSettings}>
                    OK
                  </Button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <div className="text-xs text-gray-500">Netto uitgespaard</div>
                <div className="mt-0.5 text-xl font-bold tabular-nums text-emerald-700">
                  {formatEuro(roi.netSavedEur)}
                </div>
                <div className="text-[11px] text-gray-400">
                  {formatEuro(roi.grossSavedEur)} − {formatEuro(roi.lostExportEur)} inj.
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Terugverdiend</div>
                <div className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                  {roi.paybackPercent.toLocaleString('nl-BE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
                </div>
                <div className="text-[11px] text-gray-400">van {formatEuro(roi.purchasePriceEur)}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Nog terug te verdienen</div>
                <div className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                  {formatEuro(roi.remainingEur)}
                </div>
                <div className="text-[11px] text-gray-400">excl. piekbesparing</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Nog ca. te gaan</div>
                <div className="mt-0.5 text-xl font-bold tabular-nums text-amber-800">
                  {roi.remainingYearsLabel ?? '–'}
                </div>
                <div className="text-[11px] text-gray-400">
                  {roi.annualSavedEur !== null ? `~${formatEuro(roi.annualSavedEur)}/jaar` : 'stel startmaand in'}
                </div>
              </div>
            </div>

            <div className="h-2.5 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-700"
                style={{ width: `${Math.max(2, Math.min(100, roi.paybackPercent))}%` }}
              />
            </div>
          </Card>
        )}

        {monthly.length > 0 && (
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-gray-900">📅 Maandoverzicht ({monthly.length} mnd)</div>
                <div className="text-xs text-gray-500">
                  Klik op een maandpiek om eerdere Fluvius-pieken (in kW) in te vullen · nieuwe maanden worden automatisch bewaard
                </div>
              </div>
              {history?.rollingPeakAvgW !== null && history?.rollingPeakAvgW !== undefined && (
                <div className="rounded-xl bg-amber-50 px-3 py-1.5 text-right">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-amber-800">
                    Gem. piek ({history.rollingPeakMonths} mnd)
                  </div>
                  <div className="text-sm font-bold tabular-nums text-amber-950">
                    {formatPower(history.rollingPeakAvgW)}
                    {capAvgMonthEur !== null ? ` · ${formatEuro(capAvgMonthEur)}/mnd` : ''}
                  </div>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-[11px] text-gray-400">
                    <th className="pb-2 font-medium">Maand</th>
                    <th className="pb-2 text-right font-medium">Stroom</th>
                    <th className="pb-2 text-right font-medium">Gas</th>
                    <th className="pb-2 text-right font-medium">Piek</th>
                    <th className="pb-2 text-right font-medium">Totaal var.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 tabular-nums">
                  {[...monthly].reverse().map((m) => {
                    const totalEur = m.electricityEur + m.gasEur + m.capacityEur;
                    return (
                      <tr key={m.monthKey} className="text-gray-700">
                        <td className="py-2 font-medium capitalize text-gray-900">{m.label}</td>
                        <td className="py-2 text-right">
                          <div>{formatAmount(m.importKWh, 'kWh', 0)}</div>
                          <div className="text-[10px] text-gray-400">{formatEuro(m.electricityEur)}</div>
                        </td>
                        <td className="py-2 text-right">
                          <div>{formatAmount(m.gasM3, 'm³', 1)}</div>
                          <div className="text-[10px] text-gray-400">{formatEuro(m.gasEur)}</div>
                        </td>
                        <td className="py-2 text-right">
                          {editingPeakMonth === m.monthKey ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="text"
                                inputMode="decimal"
                                placeholder="3,50"
                                value={peakKwInput}
                                onChange={(e) => setPeakKwInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void saveMonthPeak(m.monthKey);
                                  if (e.key === 'Escape') setEditingPeakMonth(null);
                                }}
                                className="w-14 rounded border border-amber-300 px-1.5 py-0.5 text-right text-xs text-gray-900 focus:border-amber-500 focus:outline-none"
                                aria-label={`Maandpiek in kW voor ${m.label}`}
                              />
                              <button
                                type="button"
                                disabled={savingPeak}
                                onClick={() => void saveMonthPeak(m.monthKey)}
                                className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                              >
                                OK
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setPeakKwInput(m.peakW !== null ? (m.peakW / 1000).toFixed(2).replace('.', ',') : '');
                                setEditingPeakMonth(m.monthKey);
                              }}
                              className="text-right hover:underline"
                              title="Klik om de Fluvius-maandpiek (in kW) in te vullen of aan te passen"
                            >
                              <div className={m.peakW === null ? 'text-amber-700' : ''}>
                                {m.peakW !== null ? formatPower(m.peakW) : '+ vul in'}
                              </div>
                              <div className="text-[10px] text-gray-400">
                                {m.peakW !== null && m.peakW > MIN_CAPACITY_PEAK_W
                                  ? formatEuro(m.capacityEur)
                                  : 'min. 2,5 kW'}
                              </div>
                            </button>
                          )}
                        </td>
                        <td className="py-2 text-right font-semibold text-gray-900">{formatEuro(totalEur)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </section>
  );
}
