'use client';

export type PeopleTab = 'overview' | 'people' | 'households' | 'groups' | 'cards';

const TABS: { key: PeopleTab; label: string; icon: string }[] = [
  { key: 'overview', label: 'Overzicht', icon: '📅' },
  { key: 'people', label: 'Personen', icon: '👥' },
  { key: 'households', label: 'Huishoudens', icon: '🏠' },
  { key: 'groups', label: 'Groepen', icon: '🏷️' },
  { key: 'cards', label: 'Kerstkaartjes', icon: '🎄' },
];

export function PeopleTabs({ active, onChange }: { active: PeopleTab; onChange: (tab: PeopleTab) => void }) {
  return (
    <div role="tablist" aria-label="Onderdelen" className="-mx-1 flex gap-1 overflow-x-auto border-b border-rose-100 px-1">
      {TABS.map((t) => {
        const selected = t.key === active;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(t.key)}
            className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
              selected
                ? 'border-rose-500 text-rose-700'
                : 'border-transparent text-gray-500 hover:border-rose-200 hover:text-gray-700'
            }`}
          >
            <span aria-hidden>{t.icon}</span>
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
