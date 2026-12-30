'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  formatBytes,
  formatDurationMs,
  formatLongDate,
  resolutionBadge,
  type TravelVideo,
} from '@/lib/travel-videos/shared';

interface Props {
  video: TravelVideo;
  onClose: () => void;
  onEdit: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}

export function VideoPlayerModal({ video, onClose, onEdit, onPrev, onNext }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [isBuffering, setIsBuffering] = useState(true);
  const [prewarming, setPrewarming] = useState(false);
  const [prewarmed, setPrewarmed] = useState(false);
  const [playError, setPlayError] = useState<string | null>(null);

  const streamUrl = `/api/travel-videos/${video.id}/stream`;
  const downloadUrl = `/api/travel-videos/${video.id}/stream?download=1`;
  const posterUrl = video.hasThumbnail ? `/api/travel-videos/${video.id}/thumb` : undefined;
  const resBadge = resolutionBadge(video.width, video.height);

  // Warm de server-schijfcache stilzwijgend op zodra de modal opent.
  useEffect(() => {
    let cancelled = false;
    void fetch(streamUrl, { method: 'POST' })
      .then((r) => {
        if (!cancelled && r.ok) setPrewarmed(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [streamUrl]);

  // Sluit op Escape-toets.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const updateBuffered = () => {
    const el = videoRef.current;
    if (!el || !el.duration || !Number.isFinite(el.duration)) return;
    if (el.buffered.length === 0) return;
    let maxEnd = 0;
    for (let i = 0; i < el.buffered.length; i++) {
      const end = el.buffered.end(i);
      if (end > maxEnd) maxEnd = end;
    }
    setBufferedPct(Math.min(100, Math.round((maxEnd / el.duration) * 100)));
  };

  const handleManualPrewarm = async () => {
    setPrewarming(true);
    try {
      const res = await fetch(streamUrl, { method: 'POST' });
      if (res.ok) setPrewarmed(true);
    } finally {
      setPrewarming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-neutral-800">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white truncate">{video.title}</h2>
            <p className="text-xs text-neutral-400 truncate">
              {[
                video.album,
                video.location,
                video.tripDate ? formatLongDate(video.tripDate) : null,
                resBadge,
                formatDurationMs(video.durationMs),
                formatBytes(video.sizeBytes),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-neutral-800 px-3 py-1.5 text-xs font-medium text-neutral-200 hover:bg-neutral-700 shrink-0"
          >
            Sluiten ✕
          </button>
        </div>

        {/* Video player */}
        <div className="relative bg-black aspect-video w-full flex items-center justify-center">
          <video
            key={video.id}
            ref={videoRef}
            src={streamUrl}
            poster={posterUrl}
            controls
            playsInline
            preload="auto"
            onProgress={updateBuffered}
            onLoadedData={() => {
              setIsBuffering(false);
              updateBuffered();
            }}
            onCanPlay={() => {
              setIsBuffering(false);
              updateBuffered();
            }}
            onWaiting={() => setIsBuffering(true)}
            onPlaying={() => {
              setIsBuffering(false);
              setPlayError(null);
            }}
            onError={() => {
              setIsBuffering(false);
              setPlayError(
                'De browser kan dit videoformaat niet direct afspelen. Gebruik eventueel de Download-knop of sla het op als MP4 (H.264).',
              );
            }}
            className="w-full h-full max-h-[72vh] object-contain"
          />

          {isBuffering && !playError && (
            <div className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/75 border border-white/15 px-3 py-1 text-xs text-cyan-200 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
              Bufferen vanuit Google Drive…
            </div>
          )}
        </div>

        {playError && (
          <div className="px-4 py-2.5 bg-red-950/70 border-t border-red-900 text-xs text-red-200">
            {playError}
          </div>
        )}

        {/* Buffer balk + acties */}
        <div className="p-4 space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-neutral-400">
              <span>
                Browser-buffer: <strong className="text-neutral-200 tabular-nums">{bufferedPct}%</strong>
                {prewarmed ? ' · Server-cache actief ⚡' : ''}
              </span>
              <span>4 MB chunk-streaming + 8 MB vooruitbuffer</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-neutral-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-cyan-500 transition-all duration-300"
                style={{ width: `${bufferedPct}%` }}
              />
            </div>
          </div>

          {video.description && (
            <p className="text-sm text-neutral-300 whitespace-pre-wrap leading-relaxed">{video.description}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={downloadUrl}
                className="inline-flex items-center rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700 transition-colors"
              >
                ⬇️ Origineel downloaden ({formatBytes(video.sizeBytes)})
              </a>
              <Button
                variant="secondary"
                size="sm"
                onClick={onEdit}
                className="bg-neutral-800 text-neutral-100 border-neutral-700 hover:bg-neutral-700 text-xs"
              >
                ✏️ Titel &amp; info
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={prewarming}
                onClick={() => void handleManualPrewarm()}
                className="bg-neutral-800 text-neutral-100 border-neutral-700 hover:bg-neutral-700 text-xs"
              >
                ⚡ Vooruitbufferen
              </Button>
            </div>

            {(onPrev || onNext) && (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!onPrev}
                  onClick={onPrev}
                  className="bg-neutral-800 text-neutral-100 border-neutral-700 hover:bg-neutral-700 text-xs"
                >
                  ← Vorige
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!onNext}
                  onClick={onNext}
                  className="bg-neutral-800 text-neutral-100 border-neutral-700 hover:bg-neutral-700 text-xs"
                >
                  Volgende →
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
