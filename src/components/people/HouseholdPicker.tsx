'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { formatAddress, hasAddress, matchesName, type Household } from '@/lib/people/shared';

interface Props {
  households: Household[];
  value: string | null;
  onChange: (householdId: string | null) => void;
  id?: string;
  className?: string;
  /** Lijst in de flow tonen i.p.v. zwevend (bv. in een <dialog>, dat anders gaat scrollen). */
  inlineList?: boolean;
}

const NONE = '__none__';

/** Doorzoekbare keuzelijst voor een huishouden (op naam of adres). */
export function HouseholdPicker({ households, value, onChange, id, className = '', inlineList = false }: Props) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const selected = households.find((h) => h.id === value) ?? null;

  const options = useMemo(() => {
    const matches = households.filter((h) =>
      matchesName(`${h.name} ${hasAddress(h) ? formatAddress(h) : ''}`, query),
    );
    // "Geen huishouden" alleen tonen als er niet gezocht wordt.
    return query.trim() ? matches : [{ id: NONE } as Household, ...matches];
  }, [households, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const pick = (h: Household) => {
    onChange(h.id === NONE ? null : h.id);
    close();
    inputRef.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      if (open && options[active]) {
        e.preventDefault();
        pick(options[active]);
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    }
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={open ? query : selected?.name ?? ''}
        placeholder={open ? 'Zoek op naam of adres…' : 'Geen huishouden'}
        onFocus={() => {
          setOpen(true);
          setActive(0);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        className="w-full rounded-lg border border-gray-300 py-2 pl-3 pr-8 text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">▼</span>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className={`${inlineList ? 'max-h-48' : 'absolute z-20 max-h-64'} mt-1 w-full overflow-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg`}
        >
          {options.length === 0 ? (
            <li className="px-3 py-2 text-sm text-gray-500">Geen huishoudens gevonden.</li>
          ) : (
            options.map((h, i) => (
              <li
                key={h.id}
                role="option"
                aria-selected={h.id === (value ?? NONE)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(h);
                }}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer px-3 py-2 text-sm ${i === active ? 'bg-rose-50' : ''} ${
                  h.id === (value ?? NONE) ? 'font-semibold text-rose-800' : 'text-gray-900'
                }`}
              >
                {h.id === NONE ? (
                  <span className="text-gray-500">Geen huishouden</span>
                ) : (
                  <>
                    <span className="block truncate">{h.name}</span>
                    {hasAddress(h) && (
                      <span className="block truncate text-xs font-normal text-gray-500">{formatAddress(h)}</span>
                    )}
                  </>
                )}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
