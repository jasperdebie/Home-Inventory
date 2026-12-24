'use client';

import Link from 'next/link';

export default function LandingPage() {
  return (
    <div className="min-h-[calc(100vh-2rem)] flex items-center justify-center">
      <div className="w-full max-w-2xl space-y-6">
        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 text-center">Choose your app</h1>
        <p className="text-center text-gray-600">Select where you want to continue:</p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/home-inventory"
            className="group rounded-2xl border border-blue-200 bg-blue-50 p-8 min-h-48 flex flex-col justify-between transition-all hover:bg-blue-100 hover:border-blue-300"
          >
            <span className="text-4xl">🏠</span>
            <div>
              <h2 className="text-2xl font-semibold text-blue-900">Home Inventory</h2>
              <p className="text-sm text-blue-700 mt-2">Open your current inventory app.</p>
            </div>
          </Link>

          <Link
            href="/book-library"
            className="group rounded-2xl border border-emerald-200 bg-emerald-50 p-8 min-h-48 flex flex-col justify-between transition-all hover:bg-emerald-100 hover:border-emerald-300"
          >
            <span className="text-4xl">📚</span>
            <div>
              <h2 className="text-2xl font-semibold text-emerald-900">Book Library</h2>
              <p className="text-sm text-emerald-700 mt-2">Manage your personal book collection with detailed stats.</p>
            </div>
          </Link>

          <Link
            href="/cookbook"
            className="group rounded-2xl border border-orange-200 bg-orange-50 p-8 min-h-48 flex flex-col justify-between transition-all hover:bg-orange-100 hover:border-orange-300"
          >
            <span className="text-4xl">🍳</span>
            <div>
              <h2 className="text-2xl font-semibold text-orange-900">Mijn kookboek</h2>
              <p className="text-sm text-orange-700 mt-2">Beheer je persoonlijke receptenverzameling.</p>
            </div>
          </Link>

          <Link
            href="/food-diary"
            className="group rounded-2xl border border-purple-200 bg-purple-50 p-8 min-h-48 flex flex-col justify-between transition-all hover:bg-purple-100 hover:border-purple-300"
          >
            <span className="text-4xl">🍽️</span>
            <div>
              <h2 className="text-2xl font-semibold text-purple-900">Eetdagboek</h2>
              <p className="text-sm text-purple-700 mt-2">Houd bij wat je eet.</p>
            </div>
          </Link>

          <Link
            href="/people"
            className="group rounded-2xl border border-rose-200 bg-rose-50 p-8 min-h-48 flex flex-col justify-between transition-all hover:bg-rose-100 hover:border-rose-300"
          >
            <span className="text-4xl">🎁</span>
            <div>
              <h2 className="text-2xl font-semibold text-rose-900">Personen</h2>
              <p className="text-sm text-rose-700 mt-2">
                Onthoud verjaardagen, cadeaus en wat je wil vragen of meenemen.
              </p>
            </div>
          </Link>
          <Link
            href="/tasks"
            className="group rounded-2xl border border-teal-200 bg-teal-50 p-8 min-h-48 flex flex-col justify-between transition-all hover:bg-teal-100 hover:border-teal-300"
          >
            <span className="text-4xl">🔁</span>
            <div>
              <h2 className="text-2xl font-semibold text-teal-900">Taken</h2>
              <p className="text-sm text-teal-700 mt-2">Wat er dagelijks, wekelijks of maandelijks moet gebeuren.</p>
            </div>
          </Link>

          <Link
            href="/energy"
            className="group rounded-2xl border border-amber-200 bg-amber-50 p-8 min-h-48 flex flex-col justify-between transition-all hover:bg-amber-100 hover:border-amber-300"
          >
            <span className="text-4xl">⚡</span>
            <div>
              <h2 className="text-2xl font-semibold text-amber-900">Energiebeheer</h2>
              <p className="text-sm text-amber-700 mt-2">
                Volg je P1-meter, thuisbatterij, gasverbruik en capaciteitstarief.
              </p>
            </div>
          </Link>
        </div>

        <p className="text-center">
          <Link href="/tv-dashboard" className="text-xs text-gray-400 hover:text-gray-600">
            Tv-dashboard
          </Link>
        </p>
      </div>
    </div>
  );
}
