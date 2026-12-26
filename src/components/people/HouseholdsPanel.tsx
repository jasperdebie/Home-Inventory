'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HouseholdFormDialog } from '@/components/people/HouseholdFormDialog';
import {
  formatAddress, hasAddress, matchesName,
  type Household, type HouseholdInput, type PersonSummary,
} from '@/lib/people/shared';

interface Props {
  households: Household[];
  people: PersonSummary[];
  onCreate: (input: HouseholdInput) => Promise<string | null>;
  onUpdate: (id: string, input: HouseholdInput) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>;
}

export function HouseholdsPanel({ households, people, onCreate, onUpdate, onDelete }: Props) {
  // 'new' = nieuw huishouden, anders het id van het huishouden dat bewerkt wordt.
  const [target, setTarget] = useState<'new' | string | null>(null);
  const editing = target && target !== 'new' ? households.find((h) => h.id === target) ?? null : null;

  const [search, setSearch] = useState('');

  const membersOf = (id: string) => people.filter((p) => p.household_id === id);

  // Zoeken op naam van het huishouden, het adres of de naam van een bewoner.
  const visible = households.filter((h) =>
    matchesName([h.name, hasAddress(h) ? formatAddress(h) : '', ...membersOf(h.id).map((m) => m.name)].join(' '), search),
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-gray-500">
          {households.length === 0 ? 'Nog geen huishoudens.' : `${households.length} huishoudens`}
        </p>
        <Button size="sm" onClick={() => setTarget('new')}>
          + Huishouden
        </Button>
      </div>

      {households.length > 0 && (
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Zoek op huishouden, adres of bewoner…"
            aria-label="Zoek huishoudens"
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
      )}

      {households.length > 0 && visible.length === 0 && (
        <p className="py-6 text-center text-sm text-gray-500">Geen huishoudens gevonden.</p>
      )}

      {visible.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visible.map((h) => {
            const members = membersOf(h.id);
            return (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => setTarget(h.id)}
                  className="block w-full rounded-xl border border-gray-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-rose-300"
                >
                  <h3 className="truncate font-semibold text-gray-900">{h.name}</h3>
                  <p className="truncate text-sm text-gray-600">
                    {hasAddress(h) ? formatAddress(h) : <span className="text-gray-400">Nog geen adres</span>}
                  </p>
                  <p className="mt-1 truncate text-xs text-gray-500">
                    {members.length > 0 ? members.map((m) => m.name).join(', ') : 'Geen bewoners'}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <HouseholdFormDialog
        open={target !== null}
        initial={editing}
        suggestedName=""
        onClose={() => setTarget(null)}
        onSubmit={editing ? (input) => onUpdate(editing.id, input) : onCreate}
        onDelete={editing ? () => onDelete(editing.id) : undefined}
      />
    </div>
  );
}
