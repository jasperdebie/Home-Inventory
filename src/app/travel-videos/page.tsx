'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useTravelVideos } from '@/lib/hooks/useTravelVideos';
import { VideoPlayerModal } from '@/components/travel-videos/VideoPlayerModal';
import { VideoMetaDialog } from '@/components/travel-videos/VideoMetaDialog';
import {
  formatBytes,
  formatDurationMs,
  formatLongDate,
  matchesVideoSearch,
  resolutionBadge,
  sortTravelVideos,
  TRAVEL_VIDEOS_FOLDER_ENV,
  type TravelVideo,
  type VideoSort,
} from '@/lib/travel-videos/shared';

export default function TravelVideosPage() {
  const { data, error, loading, refreshing, refetch, updateMeta } = useTravelVideos();
  const { toast } = useToast();

  const [albumFilter, setAlbumFilter] = useState<string>('all');
  const [sort, setSort] = useState<VideoSort>('date_desc');
  const [query, setQuery] = useState('');
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [editingVideo, setEditingVideo] = useState<TravelVideo | null>(null);

  const videos = useMemo(() => data?.videos ?? [], [data]);
  const albums = useMemo(() => data?.albums ?? [], [data]);

  const albumCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of videos) {
      map.set(v.album, (map.get(v.album) ?? 0) + 1);
    }
    return map;
  }, [videos]);

  const visible = useMemo(
    () =>
      sortTravelVideos(
        videos.filter((v) => {
          if (albumFilter !== 'all' && v.album !== albumFilter) return false;
          return matchesVideoSearch(v, query);
        }),
        sort,
      ),
    [videos, albumFilter, query, sort],
  );

  const activeIndex = activeVideoId ? visible.findIndex((v) => v.id === activeVideoId) : -1;
  const activeVideo = activeIndex >= 0 ? visible[activeIndex] : null;

  const chipClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? 'bg-cyan-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
    }`;

  return (
    <div className="min-h-screen bg-cyan-50/40 px-4 py-6">
      <div className="mx-auto w-full max-w-[920px] space-y-5">
        {/* Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cyan-100 text-xl">
              🎬
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-cyan-950 truncate">Reisfilmpjes</h1>
              <p className="text-xs text-cyan-800/75 truncate">
                Rechtstreeks vanuit Google Drive met snelle server-buffering
              </p>
            </div>
          </div>

          <Button variant="secondary" size="sm" onClick={refetch} loading={refreshing}>
            ↻ Drive vernieuwen
          </Button>
        </header>

        {loading ? (
          <Card className="py-12 flex flex-col items-center gap-3">
            <Spinner size="lg" />
            <p className="text-sm text-gray-500">Reisfilmpjes ophalen uit Google Drive…</p>
          </Card>
        ) : error && !data ? (
          <Card className="border-red-200 bg-red-50 space-y-2">
            <p className="text-sm font-semibold text-red-800">Kan reisfilmpjes niet laden</p>
            <p className="text-xs text-red-700">{error}</p>
            <Button variant="secondary" size="sm" onClick={refetch}>
              Opnieuw proberen
            </Button>
          </Card>
        ) : data && !data.configured ? (
          <Card className="border-cyan-200 bg-cyan-50 space-y-2">
            <h2 className="text-base font-bold text-cyan-950">Google Drive-map nog niet gekoppeld</h2>
            <p className="text-sm text-cyan-900 leading-relaxed">
              Maak in Google Drive een map aan (bv. <strong>Reisfilmpjes</strong> — je mag daarin ook submappen per reis zetten zoals <em>Italië 2025</em>) en zet het map-ID in Coolify als environment variable:
            </p>
            <pre className="rounded-lg bg-white border border-cyan-200 px-3 py-2 text-xs text-cyan-950 overflow-x-auto">
              {TRAVEL_VIDEOS_FOLDER_ENV}=&lt;jouw_map_id&gt;
            </pre>
          </Card>
        ) : (
          <>
            {error && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Laatste vernieuwing mislukte ({error}) — toont eerder geladen lijst.
              </div>
            )}

            {/* Zoeken, albums en sorteren */}
            {videos.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Zoek op titel, reis, locatie of beschrijving…"
                    className="flex-1 min-w-[200px] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value as VideoSort)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
                  >
                    <option value="date_desc">Nieuwste eerst</option>
                    <option value="duration_desc">Langste eerst</option>
                    <option value="name_asc">Titel (A–Z)</option>
                  </select>
                </div>

                {albums.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setAlbumFilter('all')}
                      className={chipClass(albumFilter === 'all')}
                    >
                      Alles ({videos.length})
                    </button>
                    {albums.map((album) => (
                      <button
                        key={album}
                        type="button"
                        onClick={() => setAlbumFilter(album)}
                        className={chipClass(albumFilter === album)}
                      >
                        📁 {album} ({albumCounts.get(album) ?? 0})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Filmgrid */}
            {videos.length === 0 ? (
              <Card className="py-10 text-center space-y-2">
                <p className="text-3xl">🎥</p>
                <p className="font-semibold text-gray-900">Nog geen filmpjes in je Google Drive-map</p>
                <p className="text-sm text-gray-500 max-w-md mx-auto">
                  Zet MP4- of MOV-filmpjes in je Google Drive-map (eventueel netjes in submappen per reis) en klik bovenaan op <strong>↻ Drive vernieuwen</strong>.
                </p>
              </Card>
            ) : visible.length === 0 ? (
              <Card className="py-8 text-center">
                <p className="text-sm text-gray-500">Geen reisfilmpjes gevonden met deze filter.</p>
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visible.map((video) => {
                  const resBadge = resolutionBadge(video.width, video.height);
                  const dur = formatDurationMs(video.durationMs);

                  return (
                    <Card key={video.id} padding={false} className="overflow-hidden flex flex-col hover:border-cyan-300 transition-colors">
                      {/* Klikbare 16:9 thumbnail */}
                      <button
                        type="button"
                        onClick={() => setActiveVideoId(video.id)}
                        className="group relative aspect-video w-full bg-neutral-900 overflow-hidden text-left"
                      >
                        {video.hasThumbnail ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/api/travel-videos/${video.id}/thumb`}
                            alt={video.title}
                            loading="lazy"
                            className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        ) : (
                          <div className="h-full w-full flex items-center justify-center text-4xl text-neutral-600">
                            🎬
                          </div>
                        )}

                        <div className="absolute inset-0 bg-black/20 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-cyan-800 text-lg shadow-lg group-hover:scale-110 transition-transform">
                            ▶
                          </span>
                        </div>

                        {resBadge && (
                          <span className="absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {resBadge}
                          </span>
                        )}
                        {dur !== '–' && (
                          <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                            {dur}
                          </span>
                        )}
                      </button>

                      {/* Info & knoppen */}
                      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveVideoId(video.id)}
                              className="text-left font-bold text-sm text-gray-900 hover:text-cyan-800 line-clamp-2"
                            >
                              {video.title}
                            </button>
                          </div>
                          <p className="text-xs text-gray-500 truncate">
                            {[
                              `📁 ${video.album}`,
                              video.location,
                              video.tripDate ? formatLongDate(video.tripDate) : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                          {video.description && (
                            <p className="text-xs text-gray-600 line-clamp-2">{video.description}</p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 text-[11px] text-gray-400">
                          <span className="tabular-nums">{formatBytes(video.sizeBytes)}</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingVideo(video)}
                              className="rounded-md px-2 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100"
                              title="Titel, datum of beschrijving aanpassen"
                            >
                              ✏️
                            </button>
                            <a
                              href={`/api/travel-videos/${video.id}/stream?download=1`}
                              className="rounded-md px-2 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100"
                              title="Origineel downloaden"
                            >
                              ⬇️
                            </a>
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Videospeler */}
      {activeVideo && (
        <VideoPlayerModal
          video={activeVideo}
          onClose={() => setActiveVideoId(null)}
          onEdit={() => setEditingVideo(activeVideo)}
          onPrev={activeIndex > 0 ? () => setActiveVideoId(visible[activeIndex - 1].id) : undefined}
          onNext={
            activeIndex >= 0 && activeIndex < visible.length - 1
              ? () => setActiveVideoId(visible[activeIndex + 1].id)
              : undefined
          }
        />
      )}

      {/* Eigen titel / beschrijving dialoog */}
      {editingVideo && (
        <VideoMetaDialog
          video={editingVideo}
          onClose={() => setEditingVideo(null)}
          onSave={async (input) => {
            const err = await updateMeta(editingVideo.id, input);
            if (!err) toast('Gegevens opgeslagen');
            return err;
          }}
        />
      )}
    </div>
  );
}
