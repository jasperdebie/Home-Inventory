'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Spinner } from '@/components/ui/Spinner';
import {
  computeSpiritsSummary,
  formatEur,
  formatRating,
  getCategoryMeta,
  getFillLevelMeta,
  getStatusMeta,
  SPIRIT_CATEGORIES,
  SPIRIT_FILL_LEVELS,
  SPIRIT_STATUSES,
  STYLE_SUGGESTIONS,
  type Spirit,
  type SpiritCategory,
  type SpiritFillLevel,
  type SpiritInput,
  type SpiritStatus,
} from '@/lib/spirits/shared';
import {
  createSpirit,
  deleteSpirit,
  fetchSpirits,
  updateSpirit,
  uploadSpiritPhoto,
} from '@/lib/spirits/client';

type StatusFilter = 'all' | SpiritStatus;
type CategoryFilter = 'all' | SpiritCategory;
type SortKey = 'default' | 'rating_desc' | 'price_asc' | 'price_desc' | 'name_asc';

interface FormState {
  name: string;
  distillery: string;
  category: SpiritCategory;
  style: string;
  country: string;
  status: SpiritStatus;
  fill_level: SpiritFillLevel;
  age_years: string;
  abv: string;
  volume_cl: string;
  price_eur: string;
  shop: string;
  rating: string;
  tasted_at: string;
  tasting_notes: string;
  photo_url: string;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function emptyForm(defaultStatus: SpiritStatus = 'in_stock', defaultCategory: SpiritCategory = 'whisky'): FormState {
  return {
    name: '',
    distillery: '',
    category: defaultCategory,
    style: '',
    country: '',
    status: defaultStatus,
    fill_level: 'unopened',
    age_years: '',
    abv: '',
    volume_cl: '70',
    price_eur: '',
    shop: '',
    rating: '',
    tasted_at: defaultStatus === 'wishlist' ? '' : todayIso(),
    tasting_notes: '',
    photo_url: '',
  };
}

function spiritToForm(s: Spirit): FormState {
  return {
    name: s.name,
    distillery: s.distillery ?? '',
    category: s.category,
    style: s.style ?? '',
    country: s.country ?? '',
    status: s.status,
    fill_level: s.fill_level ?? 'unopened',
    age_years: s.age_years !== null ? String(s.age_years) : '',
    abv: s.abv !== null ? String(s.abv) : '',
    volume_cl: s.volume_cl !== null ? String(s.volume_cl) : '',
    price_eur: s.price_eur !== null ? String(s.price_eur) : '',
    shop: s.shop ?? '',
    rating: s.rating !== null ? String(s.rating) : '',
    tasted_at: s.tasted_at ?? '',
    tasting_notes: s.tasting_notes ?? '',
    photo_url: s.photo_url ?? '',
  };
}

function parseNumField(val: string): number | null {
  const trimmed = val.trim().replace(',', '.');
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function formatDateNl(iso: string | null): string | null {
  if (!iso) return null;
  const dt = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', year: 'numeric' });
}

function statusPillClasses(status: SpiritStatus): string {
  if (status === 'in_stock') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (status === 'tasted') return 'bg-amber-100 text-amber-900 border-amber-200';
  return 'bg-indigo-100 text-indigo-800 border-indigo-200';
}

function pricePillClasses(status: SpiritStatus): string {
  if (status === 'wishlist') return 'bg-indigo-50 text-indigo-800 border-indigo-200';
  return 'bg-amber-50 text-amber-900 border-amber-200';
}

export default function SpiritsPage() {
  const [spirits, setSpirits] = useState<Spirit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & sort
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('default');

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Spirit | null>(null);
  const [form, setForm] = useState<FormState>(() => emptyForm());
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Quick "Gekocht!" modal (wishlist/tasted -> in_stock met echte aankoopprijs)
  const [purchaseTarget, setPurchaseTarget] = useState<Spirit | null>(null);
  const [purchasePrice, setPurchasePrice] = useState('');
  const [purchaseShop, setPurchaseShop] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayIso());
  const [purchaseSaving, setPurchaseSaving] = useState(false);

  // Busy state per item for quick actions
  const [busyId, setBusyId] = useState<string | null>(null);

  // Photo lightbox
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSpirits(await fetchSpirits());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Laden mislukt');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = useMemo(() => computeSpiritsSummary(spirits), [spirits]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = spirits.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (!q) return true;
      const haystack = [s.name, s.distillery, s.style, s.country, s.shop, s.tasting_notes]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    if (sortBy === 'rating_desc') {
      return [...list].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name));
    }
    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => (a.price_eur ?? Number.POSITIVE_INFINITY) - (b.price_eur ?? Number.POSITIVE_INFINITY));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => (b.price_eur ?? -1) - (a.price_eur ?? -1));
    }
    if (sortBy === 'name_asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'nl'));
    }
    return list;
  }, [spirits, statusFilter, categoryFilter, search, sortBy]);

  const openCreate = () => {
    const defaultStatus: SpiritStatus = statusFilter === 'all' ? 'in_stock' : statusFilter;
    const defaultCategory: SpiritCategory = categoryFilter === 'all' ? 'whisky' : categoryFilter;
    setEditing(null);
    setForm(emptyForm(defaultStatus, defaultCategory));
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (spirit: Spirit) => {
    setEditing(spirit);
    setForm(spiritToForm(spirit));
    setFormError(null);
    setModalOpen(true);
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    setFormError(null);
    try {
      const url = await uploadSpiritPhoto(file);
      setForm((prev) => ({ ...prev, photo_url: url }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Foto uploaden mislukt');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Vul de naam van de whisky of rum in.');
      return;
    }

    const payload: SpiritInput = {
      name: form.name.trim(),
      distillery: form.distillery.trim() || null,
      category: form.category,
      style: form.style.trim() || null,
      country: form.country.trim() || null,
      status: form.status,
      fill_level: form.status === 'in_stock' ? form.fill_level : null,
      age_years: parseNumField(form.age_years),
      abv: parseNumField(form.abv),
      volume_cl: parseNumField(form.volume_cl),
      price_eur: parseNumField(form.price_eur),
      shop: form.shop.trim() || null,
      rating: parseNumField(form.rating),
      tasted_at: form.tasted_at.trim() || null,
      tasting_notes: form.tasting_notes.trim() || null,
      photo_url: form.photo_url.trim() || null,
    };

    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        const updated = await updateSpirit(editing.id, payload);
        setSpirits((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      } else {
        const created = await createSpirit(payload);
        setSpirits((prev) => [created, ...prev]);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Opslaan mislukt');
    } finally {
      setSaving(false);
    }
  };

  const openPurchaseDialog = (spirit: Spirit) => {
    setPurchaseTarget(spirit);
    setPurchasePrice(spirit.price_eur !== null ? String(spirit.price_eur) : '');
    setPurchaseShop(spirit.shop ?? '');
    setPurchaseDate(todayIso());
  };

  const confirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purchaseTarget) return;
    setPurchaseSaving(true);
    try {
      const updated = await updateSpirit(purchaseTarget.id, {
        status: 'in_stock',
        fill_level: 'unopened',
        price_eur: parseNumField(purchasePrice),
        shop: purchaseShop.trim() || null,
        tasted_at: purchaseDate.trim() || null,
      });
      setSpirits((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      setPurchaseTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verplaatsen naar In de kast mislukt');
    } finally {
      setPurchaseSaving(false);
    }
  };

  const markAsTasted = async (spirit: Spirit) => {
    setBusyId(spirit.id);
    try {
      const updated = await updateSpirit(spirit.id, {
        status: 'tasted',
        fill_level: null,
        tasted_at: spirit.tasted_at ?? todayIso(),
      });
      setSpirits((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status wijzigen mislukt');
    } finally {
      setBusyId(null);
    }
  };

  const moveToWishlist = async (spirit: Spirit) => {
    setBusyId(spirit.id);
    try {
      const updated = await updateSpirit(spirit.id, {
        status: 'wishlist',
        fill_level: null,
      });
      setSpirits((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status wijzigen mislukt');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (spirit: Spirit) => {
    if (!window.confirm(`"${spirit.name}" definitief verwijderen (incl. eventuele foto)?`)) return;
    setBusyId(spirit.id);
    try {
      await deleteSpirit(spirit.id);
      setSpirits((prev) => prev.filter((x) => x.id !== spirit.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verwijderen mislukt');
    } finally {
      setBusyId(null);
    }
  };

  const activeFormStatus = getStatusMeta(form.status);

  return (
    <div className="min-h-screen bg-amber-50/30">
      <div className="max-w-4xl mx-auto px-4 py-5 space-y-4">
        {/* Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="w-9 h-9 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100 shrink-0"
              aria-label="Terug naar startpagina"
            >
              ←
            </Link>
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-gray-900 truncate">🥃 Whisky &amp; Rum</h1>
              <p className="text-xs text-gray-500 truncate">
                {summary.whiskyCount} whisky · {summary.rumCount} rum · kast, geproefd &amp; verlanglijst
              </p>
            </div>
          </div>

          <Button size="sm" onClick={openCreate}>
            + Fles toevoegen
          </Button>
        </header>

        {/* 3 KPI-kaarten (klikbaar als filter) */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'in_stock' ? 'all' : 'in_stock'))}
            className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
              statusFilter === 'in_stock'
                ? 'border-emerald-400 bg-emerald-50 ring-2 ring-emerald-200'
                : 'border-emerald-200 bg-white hover:bg-emerald-50/50'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
              <span>🍾 In de kast</span>
            </div>
            <p className="text-2xl font-extrabold text-gray-900 tabular-nums mt-1">{summary.inStockCount}</p>
            <p className="text-[11px] text-emerald-700 tabular-nums truncate">
              {formatEur(summary.inStockValueEur)} aangekocht
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'tasted' ? 'all' : 'tasted'))}
            className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
              statusFilter === 'tasted'
                ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200'
                : 'border-amber-200 bg-white hover:bg-amber-50/50'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
              <span>🥃 Gedronken</span>
            </div>
            <p className="text-2xl font-extrabold text-gray-900 tabular-nums mt-1">{summary.tastedCount}</p>
            <p className="text-[11px] text-amber-800 tabular-nums truncate">
              {formatEur(summary.tastedValueEur)} aangekocht
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'wishlist' ? 'all' : 'wishlist'))}
            className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
              statusFilter === 'wishlist'
                ? 'border-indigo-400 bg-indigo-50 ring-2 ring-indigo-200'
                : 'border-indigo-200 bg-white hover:bg-indigo-50/50'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-indigo-800">
              <span>⭐ Verlanglijst</span>
            </div>
            <p className="text-2xl font-extrabold text-gray-900 tabular-nums mt-1">{summary.wishlistCount}</p>
            <p className="text-[11px] text-indigo-700 tabular-nums truncate">
              {formatEur(summary.wishlistBudgetEur)} richtprijs
            </p>
          </button>
        </div>

        {/* Filter- en zoekbalk */}
        <Card className="p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Status tabs */}
            <div className="inline-flex flex-wrap rounded-xl bg-gray-100 p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: `Alle (${summary.totalCount})` },
                  { id: 'in_stock', label: `🍾 In de kast (${summary.inStockCount})` },
                  { id: 'tasted', label: `🥃 Gedronken (${summary.tastedCount})` },
                  { id: 'wishlist', label: `⭐ Wil ik nog (${summary.wishlistCount})` },
                ] as { id: StatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                    statusFilter === tab.id ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Dranktype filter */}
            <div className="inline-flex rounded-xl bg-gray-100 p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: 'Alles' },
                  { id: 'whisky', label: '🥃 Whisky' },
                  { id: 'rum', label: '🏴‍☠️ Rum' },
                ] as { id: CategoryFilter; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryFilter(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                    categoryFilter === opt.id ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Zoek op naam, distilleerderij, land, stijl, winkel of smaak…"
              className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:bg-white focus:border-amber-500 focus:outline-none"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-medium text-gray-700 focus:bg-white focus:border-amber-500 focus:outline-none"
            >
              <option value="default">Standaard volgorde</option>
              <option value="rating_desc">Hoogste score eerst</option>
              <option value="price_asc">Prijs: laag → hoog</option>
              <option value="price_desc">Prijs: hoog → laag</option>
              <option value="name_asc">Naam: A → Z</option>
            </select>
          </div>
        </Card>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="font-semibold hover:underline">
              Sluiten
            </button>
          </div>
        )}

        {/* Lijst */}
        {loading ? (
          <Card className="py-12 flex flex-col items-center gap-3">
            <Spinner size="lg" />
            <p className="text-sm text-gray-500">Whisky &amp; Rum collectie laden…</p>
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="py-10 text-center space-y-3">
            <p className="text-3xl">🥃</p>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-gray-800">
                {spirits.length === 0
                  ? 'Nog geen whisky’s of rums toegevoegd'
                  : 'Geen flessen gevonden voor deze filter'}
              </p>
              <p className="text-xs text-gray-500">
                {spirits.length === 0
                  ? 'Voeg je eerste fles toe met foto, status (in de kast, gedronken of verlanglijst) en aankoop- of richtprijs.'
                  : 'Pas je zoekterm of filter aan, of voeg een nieuwe fles toe.'}
              </p>
            </div>
            <Button size="sm" onClick={openCreate}>
              + Fles toevoegen
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filtered.map((spirit) => {
              const catMeta = getCategoryMeta(spirit.category);
              const stMeta = getStatusMeta(spirit.status);
              const fillMeta = spirit.status === 'in_stock' ? getFillLevelMeta(spirit.fill_level) : null;
              const specs = [
                spirit.style,
                spirit.country,
                spirit.age_years !== null ? `${spirit.age_years} jr` : null,
                spirit.abv !== null ? `${spirit.abv.toLocaleString('nl-BE', { maximumFractionDigits: 1 })}%` : null,
                spirit.volume_cl !== null ? `${spirit.volume_cl} cl` : null,
              ].filter(Boolean);

              return (
                <Card key={spirit.id} className="p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex gap-3">
                    {/* Foto of placeholder */}
                    {spirit.photo_url ? (
                      <button
                        type="button"
                        onClick={() => setLightbox({ url: spirit.photo_url!, title: spirit.name })}
                        className="w-24 h-28 rounded-xl overflow-hidden bg-amber-50 border border-gray-200 shrink-0 cursor-zoom-in group"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={spirit.photo_url}
                          alt={spirit.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </button>
                    ) : (
                      <div className="w-24 h-28 rounded-xl bg-gradient-to-b from-amber-100/80 to-orange-100/60 border border-amber-200/80 flex flex-col items-center justify-center shrink-0 text-amber-800/70">
                        <span className="text-3xl">{catMeta.icon}</span>
                        <span className="text-[10px] font-medium mt-1">{catMeta.label}</span>
                      </div>
                    )}

                    {/* Info */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-gray-900 leading-snug line-clamp-2">
                            {spirit.name}
                          </h3>
                          {spirit.distillery && (
                            <p className="text-xs text-gray-500 truncate">{spirit.distillery}</p>
                          )}
                        </div>
                        {spirit.rating !== null && (
                          <span className="shrink-0 text-xs font-bold px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 tabular-nums">
                            ★ {formatRating(spirit.rating)}
                          </span>
                        )}
                      </div>

                      {/* Badges: status + type + vulniveau */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${statusPillClasses(
                            spirit.status,
                          )}`}
                        >
                          {stMeta.icon} {stMeta.shortLabel}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                          {catMeta.icon} {catMeta.label}
                        </span>
                        {fillMeta && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                            {fillMeta.label}
                          </span>
                        )}
                      </div>

                      {/* Specs */}
                      {specs.length > 0 && (
                        <p className="text-[11px] text-gray-500 line-clamp-1">{specs.join(' · ')}</p>
                      )}

                      {/* Prijs (duidelijk onderscheid aankoopprijs vs richtprijs) */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {spirit.price_eur !== null ? (
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-lg border tabular-nums ${pricePillClasses(
                              spirit.status,
                            )}`}
                          >
                            <span>{stMeta.priceBadgePrefix}:</span>
                            <strong>{formatEur(spirit.price_eur)}</strong>
                          </span>
                        ) : (
                          <span className="text-[11px] text-gray-400">Geen prijs ingevuld</span>
                        )}
                        {spirit.shop && (
                          <span className="text-[11px] text-gray-500 truncate">· {spirit.shop}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Smaaknotities + datum */}
                  {(spirit.tasting_notes || spirit.tasted_at) && (
                    <div className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-2 space-y-1">
                      {spirit.tasting_notes && (
                        <p className="text-xs text-gray-700 whitespace-pre-line line-clamp-3">
                          {spirit.tasting_notes}
                        </p>
                      )}
                      {spirit.tasted_at && (
                        <p className="text-[10px] text-gray-400">
                          {spirit.status === 'tasted'
                            ? `Geproefd: ${formatDateNl(spirit.tasted_at)}`
                            : spirit.status === 'in_stock'
                              ? `Aangekocht: ${formatDateNl(spirit.tasted_at)}`
                              : `Toegevoegd: ${formatDateNl(spirit.tasted_at)}`}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Snelle acties */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {spirit.status === 'wishlist' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busyId === spirit.id}
                          onClick={() => openPurchaseDialog(spirit)}
                        >
                          🛍️ Gekocht!
                        </Button>
                      )}
                      {spirit.status === 'in_stock' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busyId === spirit.id}
                          onClick={() => void markAsTasted(spirit)}
                        >
                          🥃 Fles op
                        </Button>
                      )}
                      {spirit.status === 'tasted' && (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busyId === spirit.id}
                            onClick={() => openPurchaseDialog(spirit)}
                          >
                            🍾 Opnieuw gekocht
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={busyId === spirit.id}
                            onClick={() => void moveToWishlist(spirit)}
                          >
                            ⭐ Verlanglijst
                          </Button>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" onClick={() => openEdit(spirit)}>
                        ✏️ Bewerk
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyId === spirit.id}
                        onClick={() => void handleDelete(spirit)}
                        aria-label={`Verwijder ${spirit.name}`}
                      >
                        🗑️
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Toevoegen / Bewerken modal */}
      <Dialog
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editing ? 'Fles bewerken' : 'Nieuwe whisky of rum'}
      >
        <form onSubmit={handleSave} className="space-y-3.5 max-h-[76vh] overflow-y-auto pr-1">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}

          {/* Dranktype */}
          <div className="space-y-1">
            <span className="text-xs font-semibold text-gray-700">Soort drank</span>
            <div className="grid grid-cols-2 gap-2">
              {SPIRIT_CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, category: c.value }))}
                  className={`py-2 px-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                    form.category === c.value
                      ? 'border-amber-500 bg-amber-50 text-amber-950'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {c.icon} {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Status */}
          <div className="space-y-1">
            <span className="text-xs font-semibold text-gray-700">Status</span>
            <div className="grid grid-cols-3 gap-1.5">
              {SPIRIT_STATUSES.map((st) => (
                <button
                  key={st.value}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      status: st.value,
                      tasted_at:
                        st.value === 'wishlist'
                          ? prev.tasted_at
                          : prev.tasted_at || todayIso(),
                    }))
                  }
                  className={`py-2 px-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    form.status === st.value
                      ? 'border-amber-500 bg-amber-50 text-amber-950'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {st.icon} {st.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Foto */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-gray-700">Foto van de fles</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />
            {form.photo_url ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={form.photo_url}
                  alt="Voorbeeld"
                  className="w-20 h-24 rounded-xl object-cover border border-gray-200"
                />
                <div className="flex flex-col gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    📷 Andere foto
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setForm((prev) => ({ ...prev, photo_url: '' }))}
                  >
                    Verwijder foto
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="w-full"
              >
                📷 Foto maken of kiezen (Google Drive)
              </Button>
            )}
          </div>

          {/* Naam & Distilleerderij */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Naam *</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder={form.category === 'whisky' ? 'bv. Lagavulin 16' : 'bv. Diplomatico Reserva Exclusiva'}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Distilleerderij / Merk</span>
              <input
                type="text"
                value={form.distillery}
                onChange={(e) => setForm((prev) => ({ ...prev, distillery: e.target.value }))}
                placeholder={form.category === 'whisky' ? 'bv. Lagavulin' : 'bv. Destilerías Unidas'}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
              />
            </label>
          </div>

          {/* Dynamisch Prijsveld + Winkel */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-amber-950">{activeFormStatus.priceLabel}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={form.price_eur}
                  onChange={(e) => setForm((prev) => ({ ...prev, price_eur: e.target.value }))}
                  placeholder="bv. 54.95"
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-amber-950">Winkel / Webshop</span>
                <input
                  type="text"
                  value={form.shop}
                  onChange={(e) => setForm((prev) => ({ ...prev, shop: e.target.value }))}
                  placeholder="bv. DrankDozijn, Whiskyhuis"
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
                />
              </label>
            </div>
            <p className="text-[11px] text-amber-800">{activeFormStatus.priceHint}</p>
          </div>

          {/* Vulniveau (enkel bij In de kast) */}
          {form.status === 'in_stock' && (
            <div className="space-y-1">
              <span className="text-xs font-semibold text-gray-700">Vulniveau</span>
              <div className="grid grid-cols-4 gap-1.5">
                {SPIRIT_FILL_LEVELS.map((lvl) => (
                  <button
                    key={lvl.value}
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, fill_level: lvl.value }))}
                    className={`py-1.5 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      form.fill_level === lvl.value
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Stijl + Land */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-gray-700">Stijl</span>
                <input
                  type="text"
                  value={form.style}
                  onChange={(e) => setForm((prev) => ({ ...prev, style: e.target.value }))}
                  placeholder={form.category === 'whisky' ? 'bv. Single Malt' : 'bv. Aged / Añejo'}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-gray-700">Land / Regio</span>
                <input
                  type="text"
                  value={form.country}
                  onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value }))}
                  placeholder={form.category === 'whisky' ? 'bv. Schotland · Islay' : 'bv. Venezuela'}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1">
              {STYLE_SUGGESTIONS[form.category].map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, style: sug }))}
                  className={`text-[11px] px-2 py-0.5 rounded-full border cursor-pointer ${
                    form.style === sug
                      ? 'border-amber-400 bg-amber-100 text-amber-900 font-medium'
                      : 'border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>

          {/* Leeftijd, ABV, Inhoud */}
          <div className="grid grid-cols-3 gap-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Leeftijd (jr)</span>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="120"
                value={form.age_years}
                onChange={(e) => setForm((prev) => ({ ...prev, age_years: e.target.value }))}
                placeholder="12"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">ABV (%)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                max="100"
                value={form.abv}
                onChange={(e) => setForm((prev) => ({ ...prev, abv: e.target.value }))}
                placeholder="43.0"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Inhoud (cl)</span>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="1000"
                value={form.volume_cl}
                onChange={(e) => setForm((prev) => ({ ...prev, volume_cl: e.target.value }))}
                placeholder="70"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
              />
            </label>
          </div>

          {/* Score & Datum */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Score (0–10)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.5"
                min="0"
                max="10"
                value={form.rating}
                onChange={(e) => setForm((prev) => ({ ...prev, rating: e.target.value }))}
                placeholder="bv. 8.5"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">
                {form.status === 'in_stock'
                  ? 'Aankoopdatum'
                  : form.status === 'tasted'
                    ? 'Datum geproefd'
                    : 'Datum toegevoegd'}
              </span>
              <input
                type="date"
                value={form.tasted_at}
                onChange={(e) => setForm((prev) => ({ ...prev, tasted_at: e.target.value }))}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
              />
            </label>
          </div>

          {/* Smaaknotities */}
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Smaaknotities / opmerkingen</span>
            <textarea
              rows={3}
              value={form.tasting_notes}
              onChange={(e) => setForm((prev) => ({ ...prev, tasting_notes: e.target.value }))}
              placeholder="bv. Rook, vanille, karamel, lange afdronk…"
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <Button type="button" variant="ghost" size="sm" onClick={() => setModalOpen(false)} disabled={saving}>
              Annuleren
            </Button>
            <Button type="submit" size="sm" loading={saving} disabled={uploadingPhoto}>
              {editing ? 'Wijzigingen opslaan' : 'Toevoegen'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Snelle "Gekocht!" dialoog (van Verlanglijst / Gedronken naar In de kast) */}
      <Dialog
        open={Boolean(purchaseTarget)}
        onClose={() => !purchaseSaving && setPurchaseTarget(null)}
        title={purchaseTarget ? `🛍️ ${purchaseTarget.name} gekocht` : undefined}
      >
        <form onSubmit={confirmPurchase} className="space-y-3">
          <p className="text-xs text-gray-600">
            Verplaats deze fles naar <strong>🍾 In de kast</strong> en bevestig de werkelijke aankoopprijs.
          </p>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-gray-700">Aankoopprijs (€)</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={purchasePrice}
              onChange={(e) => setPurchasePrice(e.target.value)}
              placeholder="bv. 59.95"
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Winkel</span>
              <input
                type="text"
                value={purchaseShop}
                onChange={(e) => setPurchaseShop(e.target.value)}
                placeholder="bv. DrankDozijn"
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700">Aankoopdatum</span>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-amber-500 focus:outline-none"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPurchaseTarget(null)}
              disabled={purchaseSaving}
            >
              Annuleren
            </Button>
            <Button type="submit" size="sm" loading={purchaseSaving}>
              🍾 Zet in de kast
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Foto lightbox */}
      <Dialog open={Boolean(lightbox)} onClose={() => setLightbox(null)} title={lightbox?.title}>
        {lightbox && (
          <div className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightbox.url}
              alt={lightbox.title}
              className="w-full max-h-[70vh] object-contain rounded-xl bg-gray-50"
            />
            <div className="flex justify-end">
              <Button size="sm" variant="secondary" onClick={() => setLightbox(null)}>
                Sluiten
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
