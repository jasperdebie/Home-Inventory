'use client';

import { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { HouseholdPicker } from '@/components/people/HouseholdPicker';
import { BirthdayInput } from '@/components/people/BirthdayInput';
import type { Household, NewPersonInput, PersonGroup } from '@/lib/people/shared';

interface Props {
  open: boolean;
  groups: PersonGroup[];
  households: Household[];
  onClose: () => void;
  onSubmit: (input: NewPersonInput) => Promise<void>;
}

const selectClass =
  'w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-rose-500';

export function PersonFormDialog({ open, groups, households, onClose, onSubmit }: Props) {
  const [name, setName] = useState('');
  const [groupId, setGroupId] = useState('');
  const [householdId, setHouseholdId] = useState('');
  const [birthday, setBirthday] = useState<{ birthday: string | null; birthday_has_year: boolean }>({
    birthday: null,
    birthday_has_year: true,
  });
  const [birthdayValid, setBirthdayValid] = useState(true);
  // Nieuwe key = verjaardagsvelden opnieuw leeg na toevoegen.
  const [formKey, setFormKey] = useState(0);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !birthdayValid) return;
    setSaving(true);
    await onSubmit({
      name: name.trim(),
      group_id: groupId || null,
      household_id: householdId || null,
      ...birthday,
    });
    setSaving(false);
    setName('');
    setGroupId('');
    setHouseholdId('');
    setBirthday({ birthday: null, birthday_has_year: true });
    setBirthdayValid(true);
    setFormKey((k) => k + 1);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} title="Nieuwe persoon">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="Naam" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <BirthdayInput
          key={formKey}
          birthday={birthday.birthday}
          hasYear={birthday.birthday_has_year}
          onSave={setBirthday}
          onValidityChange={setBirthdayValid}
        />
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Groep (optioneel)</label>
          <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={selectClass}>
            <option value="">Geen groep</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="new-person-household" className="block text-sm font-medium text-gray-700 mb-1">
            Huishouden (optioneel)
          </label>
          <HouseholdPicker
            id="new-person-household"
            households={households}
            value={householdId || null}
            onChange={(id) => setHouseholdId(id ?? '')}
            inlineList
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuleren
          </Button>
          <Button type="submit" loading={saving} disabled={!name.trim() || !birthdayValid}>
            Toevoegen
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
