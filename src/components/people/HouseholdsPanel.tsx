'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HouseholdFormDialog } from '@/components/people/HouseholdFormDialog';
import {
  formatAddress, hasAddress,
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

  const membersOf = (id: string) => people.filter((p) => p.household_id === id);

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
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {households.map((h) => {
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
