'use client';

import { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { usePerson } from '@/lib/hooks/usePerson';
import { usePeople } from '@/lib/hooks/usePeople';
import { ReminderSection } from '@/components/people/ReminderSection';
import { ReminderFormDialog } from '@/components/people/ReminderFormDialog';
import { GiftIdeaSection } from '@/components/people/GiftIdeaSection';
import { HistorySection } from '@/components/people/HistorySection';
import { HouseholdSection } from '@/components/people/HouseholdSection';
import { currentAge, currentCardYear, hasCard } from '@/lib/people/shared';

function SectionHeader({
  icon, title, sub, badge, tone,
}: { icon: string; title: string; sub: string; badge: string; tone: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-2">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-gray-900">
          <span aria-hidden="true">{icon}</span> {title}
        </h2>
        <p className="text-xs text-gray-500">{sub}</p>
      </div>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{badge}</span>
    </div>
  );
}

export default function PersonDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { toast } = useToast();
  const { groups, households, cards, setChristmasCard, createHousehold, updateHousehold, deleteHousehold } = usePeople();
  const cardYear = currentCardYear(new Date());
  const {
    loading, person, groupName, reminders, giftIdeas, household, housemates, refetch,
    updatePerson, deletePerson,
    addReminder, updateReminder, deleteReminder,
    addGiftIdea, updateGiftIdea, deleteGiftIdea,
  } = usePerson(id);

  const [reminderDialog, setReminderDialog] = useState(false);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!person) {
    return (
      <div className="max-w-lg mx-auto py-12 text-center space-y-4">
        <p className="text-gray-500">Persoon niet gevonden.</p>
        <Link href="/people" className="text-rose-600">
          ← Terug naar personen
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 py-6 bg-rose-50/40">
      <div className="mx-auto w-full max-w-[780px] space-y-6">
        <header className="flex items-center gap-3">
          <Link href="/people" aria-label="Terug" className="text-gray-400 hover:text-gray-600 text-xl">
            ←
          </Link>
          <h1 className="text-2xl font-bold text-rose-900 flex-1 truncate">{person.name}</h1>
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              if (!confirm(`${person.name} verwijderen?`)) return;
              const ok = await deletePerson();
              if (ok) {
                toast(`${person.name} verwijderd`);
                router.push('/people');
              } else {
                toast('Verwijderen mislukt', 'error');
              }
            }}
          >
            Verwijderen
          </Button>
        </header>

        <Card className="space-y-3">
          <SectionHeader
            icon="👤"
            title="Persoon"
            sub={`Gegevens die alleen bij ${person.name} horen.`}
            badge="Alleen deze persoon"
            tone="bg-gray-100 text-gray-700"
          />

          <div>
            <Input
              label="Verjaardag"
              type="date"
              defaultValue={person.birthday ?? ''}
              onBlur={(e) => {
                if ((e.target.value || null) !== person.birthday) {
                  updatePerson({ birthday: e.target.value || null });
                }
              }}
            />
            <label className="mt-1 flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={!person.birthday_has_year}
                onChange={(e) => updatePerson({ birthday_has_year: !e.target.checked })}
                className="accent-rose-500"
              />
              Jaar onbekend
            </label>
            {person.birthday && person.birthday_has_year && (
              <p className="mt-1 text-xs text-gray-400">
                Leeftijd: {currentAge(person.birthday, new Date())} jaar
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notities</label>
            <textarea
              defaultValue={person.notes ?? ''}
              onBlur={(e) => {
                if ((e.target.value.trim() || null) !== person.notes) {
                  updatePerson({ notes: e.target.value });
                }
              }}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
              placeholder="Allergieën, partner, voorkeuren…"
            />
          </div>
        </Card>

        <Card className="space-y-3">
          <SectionHeader
            icon="🏷️"
            title="Groep"
            sub="Categorie om personen te ordenen, bv. familie of vrienden."
            badge="Per persoon"
            tone="bg-sky-100 text-sky-700"
          />
          <div>
            <label htmlFor="group-select" className="sr-only">Groep</label>
            <select
              id="group-select"
              value={person.group_id ?? ''}
              onChange={(e) => updatePerson({ group_id: e.target.value || null })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
            >
              <option value="">Geen groep</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            {groupName && person.group_id && (
              <p className="mt-1 text-xs text-gray-400">Huidige groep: {groupName}</p>
            )}
          </div>
        </Card>

        <Card className="space-y-3">
          <SectionHeader
            icon="🏠"
            title="Huishouden"
            sub="Adres en kerstkaartje zijn gedeeld met iedereen in dit huishouden."
            badge="Gedeeld"
            tone="bg-rose-100 text-rose-700"
          />
          <HouseholdSection
            personName={person.name}
            household={household}
            housemates={housemates}
            households={households}
            cardYear={cardYear}
            cardReceived={household ? hasCard(cards, household.id, cardYear) : false}
            onToggleCard={async (received) => {
              if (!household) return;
              const error = await setChristmasCard(household.id, cardYear, received);
              if (error) toast(error, 'error');
            }}
            onSelect={async (householdId) => {
              const error = await updatePerson({ household_id: householdId });
              if (error) toast(error, 'error');
            }}
            onCreate={async (input) => {
              const { household: created, error } = await createHousehold(input);
              if (error || !created) return error ?? 'Opslaan mislukt';
              const linkError = await updatePerson({ household_id: created.id });
              if (linkError) {
                // Geen leeg huishouden achterlaten als koppelen mislukt.
                await deleteHousehold(created.id);
                return linkError;
              }
              return null;
            }}
            onUpdate={async (input) => {
              if (!household) return 'Geen huishouden gekozen';
              const error = await updateHousehold(household.id, input);
              await refetch();
              return error;
            }}
            onDelete={async () => {
              if (!household) return null;
              const error = await deleteHousehold(household.id);
              await refetch();
              return error;
            }}
          />
        </Card>

        <ReminderSection
          reminders={reminders}
          onToggle={(rid, done) => updateReminder(rid, { done })}
          onDelete={deleteReminder}
          onAdd={() => setReminderDialog(true)}
        />

        <GiftIdeaSection
          giftIdeas={giftIdeas}
          onAdd={addGiftIdea}
          onToggle={(gid, given) => updateGiftIdea(gid, { given })}
          onDelete={deleteGiftIdea}
        />

        <HistorySection
          reminders={reminders}
          giftIdeas={giftIdeas}
          onReopen={(entry) =>
            entry.kind === 'gift'
              ? updateGiftIdea(entry.id, { given: false })
              : updateReminder(entry.id, { done: false })
          }
        />
      </div>

      <ReminderFormDialog
        open={reminderDialog}
        onClose={() => setReminderDialog(false)}
        onSubmit={addReminder}
      />
    </div>
  );
}
