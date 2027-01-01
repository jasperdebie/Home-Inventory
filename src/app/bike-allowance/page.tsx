'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useBikeRides } from '@/lib/hooks/useBikeRides';
import { BikeRideFormDialog } from '@/components/bike-allowance/BikeRideFormDialog';
import { readSubscriptionNames } from '@/lib/subscriptions/client';
import {
  availableYears,
  computeMonthlyTotals,
  computeYearlyOverview,
  computeYearTotals,
  formatEuro,
  formatKm,
  formatRate,
  lastUsedRate,
  MONTH_LABELS,
  rideAmount,
  rideYear,
  sortRides,
  todayKey,
  type BikePerson,
  type BikeRide,
} from '@/lib/bike-rides/shared';

function formatDay(date: string): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

export default function BikeAllowancePage() {
  const { rides, loading, loadError, createRide, updateRide, deleteRide } = useBikeRides();
  const { toast } = useToast();

  const [names] = useState(readSubscriptionNames);
  const today = todayKey();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; ride: BikeRide } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const years = useMemo(() => availableYears(rides, today), [rides, today]);
  const yearTotals = useMemo(() => computeYearTotals(rides, year), [rides, year]);
  const monthly = useMemo(() => computeMonthlyTotals(rides, year), [rides, year]);
  const overview = useMemo(() => computeYearlyOverview(rides), [rides]);
  const yearRides = useMemo(() => sortRides(rides.filter((r) => rideYear(r) === year)), [rides, year]);
  const defaultRate = useMemo(() => lastUsedRate(rides), [rides]);
  const defaultPerson: BikePerson = useMemo(() => sortRides(rides)[0]?.person ?? 'person_1', [rides]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const handleDelete = async (ride: BikeRide) => {
    if (!window.confirm(`Rit van ${formatDay(ride.ride_date)} (${formatKm(ride.distance_km)}) verwijderen?`)) return;
    setBusyId(ride.id);
    const err = await deleteRide(ride.id);
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast('Rit verwijderd');
  };

  const personName = (p: BikePerson) => (p === 'person_1' ? names.person1 : names.person2);

  return (
    <div className="min-h-screen bg-green-50/40 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-5">
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-green-100 text-xl">
              🚲
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-green-950 truncate">Fietsvergoeding</h1>
              <p className="text-xs text-green-800/75 truncate">Kilometers &amp; vergoeding per persoon, maand en jaar</p>
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => setDialog({ mode: 'create' })}
            className="shrink-0 bg-green-600 hover:bg-green-700 active:bg-green-800"
          >
            + Rit
          </Button>
        </header>

        {loadError && (
          <Card>
            <p className="text-sm text-red-700">
              Ritten laden mislukt. Is de databasemigratie <code>043_bike_rides.sql</code> al uitgevoerd?
            </p>
          </Card>
        )}

        {/* Jaarkeuze */}
        <div className="flex flex-wrap gap-2">
          {years.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setYear(y)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                y === year
                  ? 'bg-green-600 text-white'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {y}
            </button>
          ))}
        </div>

        {/* Jaartotalen */}
        <Card className="space-y-4">
          <div className="rounded-xl bg-green-50 border border-green-200 p-3.5">
            <p className="text-xs font-semibold text-green-800">Totale fietsvergoeding {year}</p>
            <p className="text-3xl font-extrabold text-green-950 tabular-nums mt-0.5">
              {formatEuro(yearTotals.total.amount)}
            </p>
            <p className="text-[11px] text-green-700 mt-0.5">
              {formatKm(yearTotals.total.km)} in {yearTotals.total.rides} {yearTotals.total.rides === 1 ? 'rit' : 'ritten'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(['person_1', 'person_2'] as const).map((p) => (
              <div
                key={p}
                className={`rounded-xl border p-3 ${
                  p === 'person_1' ? 'border-sky-200 bg-sky-50/40' : 'border-rose-200 bg-rose-50/40'
                }`}
              >
                <p className={`text-xs font-semibold truncate ${p === 'person_1' ? 'text-sky-800' : 'text-rose-800'}`}>
                  {personName(p)}
                </p>
                <p className="text-xl font-bold text-gray-900 tabular-nums mt-0.5">
                  {formatEuro(yearTotals[p].amount)}
                </p>
                <p className="text-[11px] text-gray-500 tabular-nums">
                  {formatKm(yearTotals[p].km)} · {yearTotals[p].rides} {yearTotals[p].rides === 1 ? 'rit' : 'ritten'}
                </p>
              </div>
            ))}
          </div>
        </Card>

        {/* Per maand */}
        <Card className="space-y-2 overflow-x-auto">
          <h2 className="text-sm font-semibold text-gray-900">Per maand in {year}</h2>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-gray-500">
                <th className="py-1 pr-2 font-semibold">Maand</th>
                <th className="py-1 px-2 font-semibold text-right">{names.person1}</th>
                <th className="py-1 px-2 font-semibold text-right">{names.person2}</th>
                <th className="py-1 pl-2 font-semibold text-right">Totaal</th>
              </tr>
            </thead>
            <tbody>
              {monthly.map((m, i) => {
                const empty = m.total.rides === 0;
                return (
                  <tr key={MONTH_LABELS[i]} className={`border-t border-gray-100 ${empty ? 'text-gray-300' : ''}`}>
                    <td className="py-1.5 pr-2 capitalize">{MONTH_LABELS[i]}</td>
                    <td className="py-1.5 px-2 text-right">
                      {empty ? '—' : m.person_1.rides ? `${formatKm(m.person_1.km)} · ${formatEuro(m.person_1.amount)}` : '—'}
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      {empty ? '—' : m.person_2.rides ? `${formatKm(m.person_2.km)} · ${formatEuro(m.person_2.amount)}` : '—'}
                    </td>
                    <td className="py-1.5 pl-2 text-right font-semibold text-gray-900">
                      {empty ? '—' : formatEuro(m.total.amount)}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t-2 border-gray-300 font-bold text-gray-900">
                <td className="py-2 pr-2">Totaal</td>
                <td className="py-2 px-2 text-right">{formatEuro(yearTotals.person_1.amount)}</td>
                <td className="py-2 px-2 text-right">{formatEuro(yearTotals.person_2.amount)}</td>
                <td className="py-2 pl-2 text-right">{formatEuro(yearTotals.total.amount)}</td>
              </tr>
            </tbody>
          </table>
        </Card>

        {/* Per jaar */}
        {overview.length > 0 && (
          <Card className="space-y-2 overflow-x-auto">
            <h2 className="text-sm font-semibold text-gray-900">Per jaar</h2>
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-gray-500">
                  <th className="py-1 pr-2 font-semibold">Jaar</th>
                  <th className="py-1 px-2 font-semibold text-right">{names.person1}</th>
                  <th className="py-1 px-2 font-semibold text-right">{names.person2}</th>
                  <th className="py-1 pl-2 font-semibold text-right">Totaal</th>
                </tr>
              </thead>
              <tbody>
                {overview.map(({ year: y, totals }) => (
                  <tr key={y} className="border-t border-gray-100">
                    <td className="py-1.5 pr-2 font-medium">{y}</td>
                    <td className="py-1.5 px-2 text-right">
                      {formatKm(totals.person_1.km)} · {formatEuro(totals.person_1.amount)}
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      {formatKm(totals.person_2.km)} · {formatEuro(totals.person_2.amount)}
                    </td>
                    <td className="py-1.5 pl-2 text-right font-semibold text-gray-900">
                      {formatKm(totals.total.km)} · {formatEuro(totals.total.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {/* Ritten */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-gray-900 px-1">Ritten in {year}</h2>
          {yearRides.length === 0 ? (
            <Card className="py-8 text-center space-y-3">
              <p className="text-3xl">🚲</p>
              <p className="text-sm text-gray-500">
                {rides.length === 0 ? 'Nog geen ritten geregistreerd.' : `Geen ritten in ${year}.`}
              </p>
              <Button
                size="sm"
                onClick={() => setDialog({ mode: 'create' })}
                className="bg-green-600 hover:bg-green-700 active:bg-green-800"
              >
                + Rit toevoegen
              </Button>
            </Card>
          ) : (
            yearRides.map((ride) => (
              <Card key={ride.id} className="p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900">
                    {formatDay(ride.ride_date)} · {personName(ride.person)}
                  </p>
                  <p className="text-xs text-gray-500 tabular-nums truncate">
                    {formatKm(ride.distance_km)} × {formatRate(ride.rate_eur_per_km)}/km
                    {ride.notes ? ` · ${ride.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-base font-extrabold text-green-900 tabular-nums mr-1">
                    {formatEuro(rideAmount(ride))}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busyId === ride.id}
                    onClick={() => setDialog({ mode: 'edit', ride })}
                    aria-label="Bewerken"
                    className="px-2"
                  >
                    ✏️
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busyId === ride.id}
                    onClick={() => void handleDelete(ride)}
                    aria-label="Verwijderen"
                    className="px-2 text-red-600 hover:bg-red-50"
                  >
                    🗑
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>

      {dialog && (
        <BikeRideFormDialog
          initial={dialog.mode === 'edit' ? dialog.ride : undefined}
          names={names}
          defaultRate={defaultRate}
          defaultPerson={defaultPerson}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            const err =
              dialog.mode === 'edit' ? await updateRide(dialog.ride.id, input) : await createRide(input);
            if (!err) {
              toast(dialog.mode === 'edit' ? 'Rit bijgewerkt' : 'Rit toegevoegd');
              if (Number(input.ride_date.slice(0, 4)) !== year) setYear(Number(input.ride_date.slice(0, 4)));
            }
            return err;
          }}
        />
      )}
    </div>
  );
}
