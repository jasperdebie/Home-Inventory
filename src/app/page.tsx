'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useBikeRides } from '@/lib/hooks/useBikeRides';
import { computeYearTotals, formatEuro, todayKey } from '@/lib/bike-rides/shared';

interface AppTile {
  href: string;
  icon: string;
  title: string;
  text: string;
  tile: string;
  h: string;
  p: string;
}

interface AppSection {
  title: string;
  icon: string;
  apps: AppTile[];
}

const APP_SECTIONS: AppSection[] = [
  {
    title: 'Huis & Energie',
    icon: '🏠',
    apps: [
      {
        href: '/energy',
        icon: '⚡',
        title: 'Energiebeheer',
        text: 'Volg je P1-meter, thuisbatterij, gasverbruik en capaciteitstarief.',
        tile: 'border-amber-200 bg-amber-50 hover:bg-amber-100 hover:border-amber-300',
        h: 'text-amber-900',
        p: 'text-amber-700',
      },
      {
        href: '/lights',
        icon: '💡',
        title: 'Lichten',
        text: 'Bedien je Hue-lampen, dimmers, kleuren en scènes per kamer.',
        tile: 'border-amber-300 bg-orange-50/70 hover:bg-orange-100/80 hover:border-amber-400',
        h: 'text-amber-950',
        p: 'text-amber-800',
      },
      {
        href: '/maintenance',
        icon: '🔧',
        title: 'Woningonderhoud',
        text: 'Ketel, filters, tuin, onderhoudslogboek en klusjes-backlog.',
        tile: 'border-slate-300 bg-slate-100 hover:bg-slate-200 hover:border-slate-400',
        h: 'text-slate-900',
        p: 'text-slate-700',
      },
      {
        href: '/tasks',
        icon: '🔁',
        title: 'Taken',
        text: 'Wat er dagelijks, wekelijks of maandelijks moet gebeuren.',
        tile: 'border-teal-200 bg-teal-50 hover:bg-teal-100 hover:border-teal-300',
        h: 'text-teal-900',
        p: 'text-teal-700',
      },
      {
        href: '/home-inventory',
        icon: '🏠',
        title: 'Home Inventory',
        text: 'Voorraad in huis en boodschappenlijst.',
        tile: 'border-blue-200 bg-blue-50 hover:bg-blue-100 hover:border-blue-300',
        h: 'text-blue-900',
        p: 'text-blue-700',
      },
    ],
  },
  {
    title: 'Geld & Beheer',
    icon: '💶',
    apps: [
      {
        href: '/finances',
        icon: '📊',
        title: 'Financiën',
        text: 'Totaaloverzicht van energie, abonnementen, onderhoud & kadobonnen.',
        tile: 'border-violet-200 bg-violet-50 hover:bg-violet-100 hover:border-violet-300',
        h: 'text-violet-900',
        p: 'text-violet-700',
      },
      {
        href: '/invoices',
        icon: '🧾',
        title: 'Facturen',
        text: 'Bewaar facturen en volg je garanties op.',
        tile: 'border-indigo-200 bg-indigo-50 hover:bg-indigo-100 hover:border-indigo-300',
        h: 'text-indigo-900',
        p: 'text-indigo-700',
      },
      {
        href: '/subscriptions',
        icon: '💳',
        title: 'Abonnementen',
        text: 'Terugkerende kosten, maand-/jaartotaal en opzegwaarschuwingen.',
        tile: 'border-lime-200 bg-lime-50 hover:bg-lime-100 hover:border-lime-300',
        h: 'text-lime-900',
        p: 'text-lime-700',
      },
      {
        href: '/vouchers',
        icon: '🎟️',
        title: 'Kadobonnen',
        text: 'Restbedrag, boncodes, QR-foto’s en melding 30 dagen vóór vervaldatum.',
        tile: 'border-yellow-300 bg-yellow-50 hover:bg-yellow-100 hover:border-yellow-400',
        h: 'text-yellow-900',
        p: 'text-yellow-800',
      },
      {
        href: '/bike-allowance',
        icon: '🚲',
        title: 'Fietsvergoeding',
        text: 'Gefietste kilometers en vergoeding per persoon, maand en jaar.',
        tile: 'border-green-200 bg-green-50 hover:bg-green-100 hover:border-green-300',
        h: 'text-green-900',
        p: 'text-green-700',
      },
    ],
  },
  {
    title: 'Keuken & Eten',
    icon: '🍽️',
    apps: [
      {
        href: '/restaurants',
        icon: '🍷',
        title: 'Restaurants',
        text: 'Verlanglijst, bezochte restaurants, kaart, scores en gerechtfoto’s.',
        tile: 'border-pink-200 bg-pink-50 hover:bg-pink-100 hover:border-pink-300',
        h: 'text-pink-900',
        p: 'text-pink-700',
      },
      {
        href: '/spirits',
        icon: '🥃',
        title: 'Whisky & Rum',
        text: 'Flessen in de kast, al gedronken en verlanglijst met foto’s en prijzen.',
        tile: 'border-amber-300 bg-amber-50 hover:bg-amber-100 hover:border-amber-400',
        h: 'text-amber-950',
        p: 'text-amber-800',
      },
      {
        href: '/cookbook',
        icon: '🍳',
        title: 'Mijn kookboek',
        text: 'Beheer je persoonlijke receptenverzameling.',
        tile: 'border-orange-200 bg-orange-50 hover:bg-orange-100 hover:border-orange-300',
        h: 'text-orange-900',
        p: 'text-orange-700',
      },
      {
        href: '/food-diary',
        icon: '🍽️',
        title: 'Eetdagboek',
        text: 'Houd bij wat je eet.',
        tile: 'border-purple-200 bg-purple-50 hover:bg-purple-100 hover:border-purple-300',
        h: 'text-purple-900',
        p: 'text-purple-700',
      },
    ],
  },
  {
    title: 'Samen & Vrije tijd',
    icon: '✨',
    apps: [
      {
        href: '/garmin',
        icon: '⌚',
        title: 'Garmin',
        text: 'Vergelijk stappen, slaap, herstel en sportactiviteiten met elkaar.',
        tile: 'border-sky-200 bg-sky-50 hover:bg-sky-100 hover:border-sky-300',
        h: 'text-sky-900',
        p: 'text-sky-700',
      },
      {
        href: '/people',
        icon: '🎁',
        title: 'Personen',
        text: 'Onthoud verjaardagen, cadeaus en wat je wil vragen of meenemen.',
        tile: 'border-rose-200 bg-rose-50 hover:bg-rose-100 hover:border-rose-300',
        h: 'text-rose-900',
        p: 'text-rose-700',
      },
      {
        href: '/travel-videos',
        icon: '🎬',
        title: 'Reisfilmpjes',
        text: 'Bekijk en download jullie reisvideo’s uit Google Drive met vlotte buffering.',
        tile: 'border-cyan-200 bg-cyan-50 hover:bg-cyan-100 hover:border-cyan-300',
        h: 'text-cyan-900',
        p: 'text-cyan-700',
      },
      {
        href: '/book-library',
        icon: '📚',
        title: 'Book Library',
        text: 'Manage your personal book collection with detailed stats.',
        tile: 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 hover:border-emerald-300',
        h: 'text-emerald-900',
        p: 'text-emerald-700',
      },
    ],
  },
];

export default function LandingPage() {
  const { rides } = useBikeRides();
  const thisYear = Number(todayKey().slice(0, 4));
  const bikeYearTotal = useMemo(() => computeYearTotals(rides, thisYear).total.amount, [rides, thisYear]);

  // Cijfer op een tegel (nu enkel de fietsvergoeding van het huidige jaar); pas na laden tonen.
  const badgeFor = (href: string): string | null =>
    href === '/bike-allowance' && rides.length > 0 ? `${formatEuro(bikeYearTotal)} in ${thisYear}` : null;

  return (
    <div className="min-h-screen px-4 py-8 flex justify-center">
      <div className="w-full max-w-2xl space-y-6">
        <header className="text-center space-y-1">
          <h1 className="text-3xl md:text-4xl font-bold text-gray-900">Choose your app</h1>
          <p className="text-sm text-gray-500">Selecteer waar je verder wil gaan</p>
        </header>

        <div className="space-y-6">
          {APP_SECTIONS.map((section) => (
            <section key={section.title} className="space-y-2.5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500 px-1">
                <span>{section.icon}</span>
                <span>{section.title}</span>
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {section.apps.map((a) => (
                  <Link
                    key={a.href}
                    href={a.href}
                    className={`group rounded-2xl border p-4 min-h-24 flex flex-col justify-between gap-2 transition-all ${a.tile}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-2xl">{a.icon}</span>
                      {badgeFor(a.href) && (
                        <span className="rounded-full bg-white/80 border border-green-300 px-2 py-0.5 text-xs font-bold text-green-900 tabular-nums">
                          {badgeFor(a.href)}
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className={`text-base font-semibold ${a.h}`}>{a.title}</h3>
                      <p className={`text-xs mt-1 line-clamp-2 ${a.p}`}>{a.text}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="text-center pt-2">
          <Link href="/tv-dashboard" className="text-xs text-gray-400 hover:text-gray-600">
            Tv-dashboard
          </Link>
        </p>
      </div>
    </div>
  );
}
