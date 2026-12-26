'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { usePeople } from '@/lib/hooks/usePeople';
import {
  buildUpcoming, comparePeopleByDate, currentCardYear, hasCard, matchesName, type SortMode,
} from '@/lib/people/shared';
import { UpcomingList } from '@/components/people/UpcomingList';
import { PersonCard } from '@/components/people/PersonCard';
import { PersonFormDialog } from '@/components/people/PersonFormDialog';
import { PeopleTabs, type PeopleTab } from '@/components/people/PeopleTabs';
import { GroupsPanel } from '@/components/people/GroupsPanel';
import { HouseholdsPanel } from '@/components/people/HouseholdsPanel';
import { ChristmasCardsPanel } from '@/components/people/ChristmasCardsPanel';

export default function PeoplePage() {
  const {
    loading, people, groups, households, cards, setChristmasCard,
    createPerson, createGroup, renameGroup, deleteGroup,
    createHousehold, updateHousehold, deleteHousehold,
  } = usePeople();
  const [tab, setTab] = useState<PeopleTab>('people');
  const [sort, setSort] = useState<SortMode>('name');
  const [groupFilter, setGroupFilter] = useState<string>('');
  const [householdFilter, setHouseholdFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [personDialog, setPersonDialog] = useState(false);

  const today = useMemo(() => new Date(), []);
  const upcoming = useMemo(() => buildUpcoming(people, today), [people, today]);

  const visible = useMemo(() => {
    const filtered = people.filter(
      (p) =>
        (!groupFilter || p.group_id === groupFilter) &&
        (!householdFilter || p.household_id === householdFilter) &&
        matchesName(p.name, search),
    );
    const sorted = [...filtered];
    if (sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name));
    else sorted.sort((a, b) => comparePeopleByDate(a, b, today));
    return sorted;
  }, [people, groupFilter, householdFilter, search, sort, today]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 py-6 bg-rose-50/40">
      <div className="mx-auto w-full max-w-[780px] space-y-6">
        <header className="flex items-center gap-3">
          <Link href="/" aria-label="Terug" className="text-gray-400 hover:text-gray-600 text-xl">
            ←
          </Link>
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-100 text-xl">
            🎁
          </span>
          <h1 className="text-2xl font-bold text-rose-900">Personen</h1>
        </header>

        <PeopleTabs active={tab} onChange={setTab} />

        {tab === 'overview' && (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Binnenkort</h2>
            <UpcomingList entries={upcoming} />
          </section>
        )}

        {tab === 'people' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-gray-500">
                {people.length === 0 ? 'Nog geen personen.' : `${people.length} personen`}
              </p>
              <Button size="sm" onClick={() => setPersonDialog(true)}>
                + Persoon
              </Button>
            </div>

            <section className="space-y-3">
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Zoek op naam…"
                  aria-label="Zoek op naam"
                  className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-10 text-gray-900 focus:outline-none focus:ring-2 focus:ring-rose-500 [&::-webkit-search-cancel-button]:hidden"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Zoekveld leegmaken"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-2 text-lg text-gray-400 hover:text-gray-600"
                  >
                    ×
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortMode)}
                  className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-900"
                >
                  <option value="name">Sorteer op naam</option>
                  <option value="date">Sorteer op datum</option>
                </select>
                <select
                  value={groupFilter}
                  onChange={(e) => setGroupFilter(e.target.value)}
                  className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-900"
                >
                  <option value="">Alle groepen</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                {households.length > 0 && (
                  <select
                    value={householdFilter}
                    onChange={(e) => setHouseholdFilter(e.target.value)}
                    aria-label="Filter op huishouden"
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-900"
                  >
                    <option value="">Alle huishoudens</option>
                    {households.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {visible.length === 0 ? (
                <p className="text-sm text-gray-500 py-6 text-center">
                  {people.length === 0 ? 'Nog geen personen. Voeg er een toe.' : 'Geen personen voor deze filter.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {visible.map((p) => (
                    <PersonCard
                      key={p.id}
                      person={p}
                      household={households.find((h) => h.id === p.household_id) ?? null}
                      today={today}
                      cardReceived={!!p.household_id && hasCard(cards, p.household_id, currentCardYear(today))}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'households' && (
          <HouseholdsPanel
            households={households}
            people={people}
            onCreate={async (input) => (await createHousehold(input)).error}
            onUpdate={updateHousehold}
            onDelete={deleteHousehold}
          />
        )}

        {tab === 'groups' && (
          <GroupsPanel groups={groups} onCreate={createGroup} onRename={renameGroup} onDelete={deleteGroup} />
        )}

        {tab === 'cards' && (
          <ChristmasCardsPanel
            households={households}
            cards={cards}
            people={people}
            today={today}
            onToggle={setChristmasCard}
          />
        )}
      </div>

      <PersonFormDialog
        open={personDialog}
        groups={groups}
        households={households}
        onClose={() => setPersonDialog(false)}
        onSubmit={async (name, groupId, householdId) => {
          await createPerson(name, groupId, householdId);
        }}
      />
    </div>
  );
}
