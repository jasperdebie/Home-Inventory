'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import type { TravelVideo } from '@/lib/travel-videos/shared';
import type { TravelVideoMetaInput } from '@/lib/travel-videos/validate';

interface Props {
  video: TravelVideo;
  onClose: () => void;
  onSave: (input: TravelVideoMetaInput) => Promise<string | null>;
}

export function VideoMetaDialog({ video, onClose, onSave }: Props) {
  const [title, setTitle] = useState(video.customTitle ?? '');
  const [tripDate, setTripDate] = useState(video.tripDate ?? '');
  const [location, setLocation] = useState(video.location ?? '');
  const [description, setDescription] = useState(video.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const err = await onSave({
      title: title.trim() || null,
      trip_date: tripDate || null,
      location: location.trim() || null,
      description: description.trim() || null,
    });
    setSaving(false);
    if (err) {
      setError(err);
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-gray-200 my-auto">
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-gray-900">Filmpje bewerken</h2>
              <p className="text-xs text-gray-500 truncate">{video.fileName}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 text-xl leading-none px-1"
              aria-label="Sluiten"
            >
              ×
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Eigen titel (leeg = bestandsnaam)</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={video.title}
              autoFocus
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-cyan-600 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Reisdatum</span>
              <input
                type="date"
                value={tripDate}
                onChange={(e) => setTripDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-cyan-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Locatie / land</span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="bv. Dolomieten, Italië"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-cyan-600 focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Korte beschrijving</span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="bv. Onze wandeling naar Seceda met zonsopgang…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-cyan-600 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              Annuleren
            </Button>
            <Button type="submit" loading={saving} className="bg-cyan-600 hover:bg-cyan-700 active:bg-cyan-800">
              Opslaan
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
