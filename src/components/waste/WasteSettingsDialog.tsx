'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import {
  DEFAULT_MORNING_CUTOFF_HOUR,
  daysBetween,
  selectUpcomingWaste,
  wasteDueLabel,
  wasteIcon,
  wasteItemKey,
  type StreetOption,
  type WasteCollection,
  type WasteSettings,
  type WasteSnapshot,
  type ZipcodeOption,
} from '@/lib/waste/shared';

interface Props {
  open: boolean;
  waste: WasteSnapshot | null;
  today: string;
  onClose: () => void;
  onSave: (settings: WasteSettings) => Promise<string | null>;
  onClear: () => Promise<string | null>;
  onToggleAck: (collection: WasteCollection) => Promise<void>;
}

const CUTOFF_HOURS = [7, 8, 9, 10, 11, 12, 13, 14];

export function WasteSettingsDialog({ open, waste, today, onClose, onSave, onClear, onToggleAck }: Props) {
  const initial = waste?.settings ?? null;

  const [zipQuery, setZipQuery] = useState('');
  const [selectedZip, setSelectedZip] = useState<ZipcodeOption | null>(null);
  const [zipOptions, setZipOptions] = useState<ZipcodeOption[]>([]);
  const [zipLoading, setZipLoading] = useState(false);

  const [streetQuery, setStreetQuery] = useState('');
  const [selectedStreet, setSelectedStreet] = useState<StreetOption | null>(null);
  const [streetOptions, setStreetOptions] = useState<StreetOption[]>([]);
  const [streetLoading, setStreetLoading] = useState(false);

  const [houseNumber, setHouseNumber] = useState('');
  const [cutoffHour, setCutoffHour] = useState(DEFAULT_MORNING_CUTOFF_HOUR);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyAck, setBusyAck] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setZipOptions([]);
    setStreetOptions([]);
    if (initial) {
      const z: ZipcodeOption = {
        id: initial.zipcode_id,
        code: initial.postal_code,
        cityName: initial.city_name,
        label: `${initial.postal_code} ${initial.city_name}`,
      };
      setSelectedZip(z);
      setZipQuery(z.label);
      setSelectedStreet({ id: initial.street_id, name: initial.street_name });
      setStreetQuery(initial.street_name);
      setHouseNumber(initial.house_number);
      setCutoffHour(initial.morning_cutoff_hour);
    } else {
      setSelectedZip(null);
      setZipQuery('');
      setSelectedStreet(null);
      setStreetQuery('');
      setHouseNumber('');
      setCutoffHour(DEFAULT_MORNING_CUTOFF_HOUR);
    }
  }, [open, initial]);

  // Live zoeken op postcode / gemeente
  useEffect(() => {
    if (!open) return;
    const q = zipQuery.trim();
    if (selectedZip && q === selectedZip.label) {
      setZipOptions([]);
      return;
    }
    if (q.length < 2) {
      setZipOptions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setZipLoading(true);
      try {
        const res = await fetch(`/api/waste/lookup?type=zipcodes&q=${encodeURIComponent(q)}`);
        if (!cancelled && res.ok) {
          const data = (await res.json()) as { items?: ZipcodeOption[] };
          setZipOptions(data.items ?? []);
        }
      } catch {
        /* netwerkfout */
      } finally {
        if (!cancelled) setZipLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, zipQuery, selectedZip]);

  // Live zoeken op straat binnen gekozen postcode
  useEffect(() => {
    if (!open || !selectedZip) return;
    const q = streetQuery.trim();
    if (selectedStreet && q === selectedStreet.name) {
      setStreetOptions([]);
      return;
    }
    if (q.length < 2) {
      setStreetOptions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setStreetLoading(true);
      try {
        const res = await fetch(
          `/api/waste/lookup?type=streets&zipcodeId=${encodeURIComponent(selectedZip.id)}&q=${encodeURIComponent(q)}`,
        );
        if (!cancelled && res.ok) {
          const data = (await res.json()) as { items?: StreetOption[] };
          setStreetOptions(data.items ?? []);
        }
      } catch {
        /* netwerkfout */
      } finally {
        if (!cancelled) setStreetLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, selectedZip, streetQuery, selectedStreet]);

  const upcoming = selectUpcomingWaste(waste?.collections ?? [], today, 14);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedZip) {
      setError('Kies eerst je postcode uit de suggesties.');
      return;
    }
    if (!selectedStreet) {
      setError('Kies eerst je straat uit de suggesties.');
      return;
    }
    if (!houseNumber.trim()) {
      setError('Vul je huisnummer in.');
      return;
    }

    setSaving(true);
    setError(null);
    const err = await onSave({
      zipcode_id: selectedZip.id,
      postal_code: selectedZip.code,
      city_name: selectedZip.cityName,
      street_id: selectedStreet.id,
      street_name: selectedStreet.name,
      house_number: houseNumber.trim(),
      morning_cutoff_hour: cutoffHour,
    });
    setSaving(false);
    if (err) setError(err);
    else onClose();
  }

  async function handleClear() {
    setSaving(true);
    setError(null);
    const err = await onClear();
    setSaving(false);
    if (err) setError(err);
    else onClose();
  }

  async function handleToggle(c: WasteCollection) {
    const key = wasteItemKey(c);
    setBusyAck(key);
    await onToggleAck(c);
    setBusyAck(null);
  }

  return (
    <Dialog open={open} onClose={onClose} title="🗑️ Afvalkalender (Recycle!)">
      <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
        <p className="text-sm text-gray-600">
          Ophalingen worden automatisch opgehaald via Recycle! (Fost Plus) en verschijnen de dag voordien en op de
          ophaaldag zelf in <span className="font-medium">Te doen</span>.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Postcode */}
          <div className="relative">
            <Input
              label="Postcode of gemeente"
              placeholder="bv. 3000 of Leuven"
              value={zipQuery}
              onChange={(e) => {
                setZipQuery(e.target.value);
                setSelectedZip(null);
                setSelectedStreet(null);
                setStreetQuery('');
                setStreetOptions([]);
              }}
              autoComplete="off"
            />
            {zipLoading && <p className="mt-1 text-xs text-gray-400">Zoeken...</p>}
            {zipOptions.length > 0 && (
              <ul className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-gray-200 bg-white divide-y divide-gray-100 shadow-sm">
                {zipOptions.map((opt) => (
                  <li key={opt.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedZip(opt);
                        setZipQuery(opt.label);
                        setZipOptions([]);
                        setSelectedStreet(null);
                        setStreetQuery('');
                      }}
                      className="w-full px-3 py-2 text-left text-sm text-gray-800 hover:bg-teal-50"
                    >
                      {opt.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Straat */}
          <div className="relative">
            <Input
              label="Straat"
              placeholder={selectedZip ? 'Begin te typen...' : 'Kies eerst een postcode'}
              disabled={!selectedZip}
              value={streetQuery}
              onChange={(e) => {
                setStreetQuery(e.target.value);
                setSelectedStreet(null);
              }}
              autoComplete="off"
            />
            {streetLoading && <p className="mt-1 text-xs text-gray-400">Zoeken...</p>}
            {streetOptions.length > 0 && (
              <ul className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-gray-200 bg-white divide-y divide-gray-100 shadow-sm">
                {streetOptions.map((opt) => (
                  <li key={opt.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStreet(opt);
                        setStreetQuery(opt.name);
                        setStreetOptions([]);
                      }}
                      className="w-full px-3 py-2 text-left text-sm text-gray-800 hover:bg-teal-50"
                    >
                      {opt.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Huisnummer"
              placeholder="bv. 12"
              value={houseNumber}
              onChange={(e) => setHouseNumber(e.target.value)}
            />
            <div>
              <label htmlFor="waste-cutoff" className="block text-sm font-medium text-gray-700 mb-1">
                Ophaaldag tonen tot
              </label>
              <select
                id="waste-cutoff"
                value={cutoffHour}
                onChange={(e) => setCutoffHour(Number(e.target.value))}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {CUTOFF_HOURS.map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
          {waste?.error && !error && <p className="text-sm text-amber-700">{waste.error}</p>}

          <div className="flex items-center justify-between pt-2">
            {initial ? (
              <button
                type="button"
                onClick={handleClear}
                disabled={saving}
                className="text-sm text-red-600 hover:text-red-700 disabled:opacity-50"
              >
                Loskoppelen
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={saving}>
                Sluiten
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Opslaan...' : 'Opslaan'}
              </Button>
            </div>
          </div>
        </form>

        {waste?.configured && (
          <div className="border-t border-gray-200 pt-4 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Komende 14 dagen ({upcoming.length})
            </h3>
            {upcoming.length === 0 ? (
              <p className="text-sm text-gray-500">Geen ophalingen gevonden in de komende 14 dagen.</p>
            ) : (
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
                {upcoming.map((c) => {
                  const key = wasteItemKey(c);
                  const diff = daysBetween(today, c.date);
                  const canToggle = diff === 0 || diff === 1;
                  return (
                    <li key={key} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: c.color ?? '#14b8a6' }}
                      />
                      <span className="text-lg">{wasteIcon(c.fractionName)}</span>
                      <div className="min-w-0 flex-1">
                        <div className={`truncate font-medium ${c.acknowledged ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                          {c.fractionName}
                        </div>
                        <div className="truncate text-xs text-gray-500">
                          {wasteDueLabel(c.date, today, c.exceptionReason)}
                        </div>
                      </div>
                      {canToggle && (
                        <button
                          type="button"
                          disabled={busyAck === key}
                          onClick={() => handleToggle(c)}
                          className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                            c.acknowledged
                              ? 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                              : 'bg-teal-600 text-white hover:bg-teal-700'
                          }`}
                        >
                          {c.acknowledged ? 'Terugzetten' : '✓ Staat buiten'}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
