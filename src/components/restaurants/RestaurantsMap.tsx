'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  averageScore,
  formatScore,
  googleMapsUrl,
  latestPhotoUrl,
  priceRangeHint,
  priceRangeLabel,
  type Restaurant,
} from '@/lib/restaurants/shared';
import type { RestaurantNames } from '@/lib/restaurants/client';

interface Props {
  restaurants: Restaurant[];
  names: RestaurantNames;
}

// Standaard midden over Vlaanderen (Gent/Kortrijk/Antwerpen) als er nog geen pins zijn.
const DEFAULT_CENTER: [number, number] = [50.95, 3.55];
const DEFAULT_ZOOM = 9;

function buildMarkerIcon(restaurant: Restaurant, selected: boolean): L.DivIcon {
  const avg = averageScore(restaurant.score_person_1, restaurant.score_person_2);
  const visited = restaurant.status === 'visited';
  const label = visited ? (avg !== null ? `★ ${formatScore(avg)}` : '🍽️') : '✨';
  const bg = visited ? (selected ? '#9d174d' : '#db2777') : selected ? '#b45309' : '#f59e0b';
  const scale = selected ? 'transform:scale(1.15);' : '';

  return L.divIcon({
    className: '',
    html: `<div style="display:inline-flex;align-items:center;justify-content:center;padding:3px 8px;border-radius:9999px;background:${bg};color:#fff;font-size:11px;font-weight:700;white-space:nowrap;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.3);${scale}">${label}</div>`,
    iconSize: [52, 26],
    iconAnchor: [26, 13],
  });
}

export default function RestaurantsMap({ restaurants, names }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  const mapped = useMemo(
    () =>
      restaurants.filter(
        (r): r is Restaurant & { latitude: number; longitude: number } =>
          typeof r.latitude === 'number' &&
          Number.isFinite(r.latitude) &&
          typeof r.longitude === 'number' &&
          Number.isFinite(r.longitude),
      ),
    [restaurants],
  );

  const selected = useMemo(
    () => mapped.find((r) => r.id === selectedId) ?? null,
    [mapped, selectedId],
  );

  // Initialiseer Leaflet-kaart éénmalig bij mount.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    map.on('click', () => setSelectedId(null));

    mapRef.current = map;
    markersLayerRef.current = layer;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      userMarkerRef.current = null;
    };
  }, []);

  // Teken markers en zoom automatisch op alle zichtbare restaurants.
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (mapped.length === 0) return;

    const bounds = L.latLngBounds([]);
    for (const r of mapped) {
      const marker = L.marker([r.latitude, r.longitude], {
        icon: buildMarkerIcon(r, r.id === selectedId),
        title: r.name,
      });
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        setSelectedId(r.id);
      });
      marker.addTo(layer);
      bounds.extend([r.latitude, r.longitude]);
    }

    if (!selectedId) {
      if (mapped.length === 1) {
        map.setView([mapped[0].latitude, mapped[0].longitude], 13);
      } else {
        map.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
      }
    }
  }, [mapped, selectedId]);

  const locateMe = () => {
    if (!navigator.geolocation) {
      setLocError('Locatie wordt niet ondersteund door deze browser');
      return;
    }
    setLocError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const map = mapRef.current;
        if (!map) return;
        const { latitude, longitude } = pos.coords;
        if (userMarkerRef.current) userMarkerRef.current.remove();
        userMarkerRef.current = L.circleMarker([latitude, longitude], {
          radius: 8,
          fillColor: '#0284c7',
          color: '#ffffff',
          weight: 3,
          opacity: 1,
          fillOpacity: 0.95,
        })
          .bindTooltip('Jij bent hier')
          .addTo(map);
        map.flyTo([latitude, longitude], 13, { duration: 0.8 });
      },
      () => {
        setLocating(false);
        setLocError('Kon je locatie niet ophalen (controleer locatierechten)');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  const selectedPhoto = selected ? latestPhotoUrl(selected) : null;
  const selectedAvg = selected ? averageScore(selected.score_person_1, selected.score_person_2) : null;
  const selectedPrice = selected ? priceRangeLabel(selected.price_range) : null;

  return (
    <div className="space-y-2.5">
      <div className="relative rounded-2xl overflow-hidden border border-gray-200 shadow-sm bg-gray-100">
        <div ref={containerRef} className="h-[460px] sm:h-[520px] w-full z-0" />

        {/* Legende + Mijn locatie knop */}
        <div className="absolute top-3 right-3 z-[400] flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={locateMe}
            disabled={locating}
            className="rounded-xl bg-white/95 border border-gray-200 shadow-md px-3 py-1.5 text-xs font-semibold text-gray-800 hover:bg-white disabled:opacity-60"
          >
            {locating ? '⏳ Zoeken…' : '📍 Mijn locatie'}
          </button>
          <div className="rounded-xl bg-white/95 border border-gray-200 shadow-sm px-2.5 py-1.5 flex items-center gap-2.5 text-[11px] font-medium text-gray-700">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-pink-600" /> Bezocht
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Wil bezoeken
            </span>
          </div>
        </div>

        {/* Geselecteerd restaurant onderaan de kaart */}
        {selected && (
          <div className="absolute bottom-3 left-3 right-3 z-[400]">
            <div className="rounded-2xl bg-white border border-gray-200 shadow-xl p-3 flex items-start gap-3">
              {selectedPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selectedPhoto}
                  alt={selected.name}
                  className="h-16 w-16 rounded-xl object-cover shrink-0 border border-gray-200"
                />
              ) : (
                <div className="h-16 w-16 rounded-xl bg-pink-50 border border-pink-100 flex items-center justify-center text-2xl shrink-0">
                  {selected.status === 'visited' ? '🍽️' : '✨'}
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-gray-900 truncate">{selected.name}</h3>
                    <p className="text-xs text-gray-500 truncate">
                      {[selected.city, selected.cuisine, selectedPrice].filter(Boolean).join(' · ')}
                      {selectedPrice ? ` (${priceRangeHint(selected.price_range)})` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="text-gray-400 hover:text-gray-600 text-sm px-1"
                    aria-label="Sluiten"
                  >
                    ✕
                  </button>
                </div>

                {selectedAvg !== null && (
                  <p className="text-xs text-gray-700 tabular-nums">
                    <strong className="text-pink-700">★ {formatScore(selectedAvg)}/10</strong> · {names.person1}{' '}
                    {formatScore(selected.score_person_1)} · {names.person2} {formatScore(selected.score_person_2)}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-0.5">
                  <Link
                    href={`/restaurants/${selected.id}`}
                    className="inline-flex items-center rounded-lg bg-pink-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-pink-700"
                  >
                    Details openen →
                  </Link>
                  <a
                    href={googleMapsUrl(selected.name, selected.city)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                  >
                    🗺️ Route
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {locError && <p className="text-xs text-amber-700 px-1">{locError}</p>}
    </div>
  );
}
