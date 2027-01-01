'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useMaintenance } from '@/lib/hooks/useMaintenance';
import { MaintenanceItemDialog } from '@/components/maintenance/MaintenanceItemDialog';
import { MaintenanceLogDialog } from '@/components/maintenance/MaintenanceLogDialog';
import { HouseProjectDialog } from '@/components/maintenance/HouseProjectDialog';
import {
  areaMeta,
  computeMaintenanceSummary,
  formatEuro,
  formatIntervalLabel,
  formatLongDate,
  isMaintenanceAlert,
  MAINTENANCE_AREAS,
  MAINTENANCE_TEMPLATES,
  maintenanceDueInfo,
  isMaintenanceDocumentUrl,
  maintenanceFileExtension,
  PROJECT_STATUSES,
  projectPriorityMeta,
  projectStatusMeta,
  sortHouseProjects,
  sortMaintenanceItems,
  todayKey,
  type HouseProject,
  type MaintenanceArea,
  type MaintenanceItem,
  type MaintenanceTemplate,
  type ProjectStatus,
} from '@/lib/maintenance/shared';

type MainTab = 'periodic' | 'projects';
type ProjectFilter = 'open' | ProjectStatus | 'all';

export default function MaintenancePage() {
  const {
    homes,
    items,
    projects,
    invoices,
    loading,
    loadError,
    createHome,
    updateHome,
    deleteHome,
    createItem,
    updateItem,
    deleteItem,
    addLog,
    deleteLog,
    createProject,
    updateProject,
    deleteProject,
  } = useMaintenance();
  const { toast } = useToast();

  const [homeFilter, setHomeFilter] = useState<'all' | string>('all');
  const [managingHomes, setManagingHomes] = useState(false);
  const [homeDrafts, setHomeDrafts] = useState<Record<string, { name: string; address: string }>>({});
  const [newHomeName, setNewHomeName] = useState('');
  const [newHomeAddress, setNewHomeAddress] = useState('');
  const [tab, setTab] = useState<MainTab>('periodic');
  const [showTemplates, setShowTemplates] = useState(false);
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
  const [projectFilter, setProjectFilter] = useState<ProjectFilter>('open');
  const [areaFilter, setAreaFilter] = useState<'all' | MaintenanceArea>('all');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [itemDialog, setItemDialog] = useState<
    | { mode: 'create'; template?: MaintenanceTemplate }
    | { mode: 'edit'; item: MaintenanceItem }
    | null
  >(null);
  const [logDialogItem, setLogDialogItem] = useState<MaintenanceItem | null>(null);
  const [projectDialog, setProjectDialog] = useState<
    { mode: 'create' } | { mode: 'edit'; project: HouseProject } | null
  >(null);
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  const today = todayKey();
  const selectedHome = homes.find((h) => h.id === homeFilter) ?? null;

  const homeItems = useMemo(
    () => (homeFilter === 'all' ? items : items.filter((i) => i.home_id === homeFilter)),
    [items, homeFilter],
  );
  const homeProjects = useMemo(
    () => (homeFilter === 'all' ? projects : projects.filter((p) => p.home_id === homeFilter)),
    [projects, homeFilter],
  );

  const summary = useMemo(
    () => computeMaintenanceSummary(homeItems, homeProjects, today),
    [homeItems, homeProjects, today],
  );

  const existingTitlesLower = useMemo(
    () => new Set(homeItems.map((i) => i.title.trim().toLowerCase())),
    [homeItems],
  );

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortMaintenanceItems(
      homeItems.filter((item) => {
        if (areaFilter !== 'all' && item.area !== areaFilter) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          (item.provider ?? '').toLowerCase().includes(q) ||
          (item.home_name ?? '').toLowerCase().includes(q) ||
          (item.notes ?? '').toLowerCase().includes(q) ||
          areaMeta(item.area).label.toLowerCase().includes(q)
        );
      }),
    );
  }, [homeItems, areaFilter, query]);

  const projectCounts = useMemo(() => {
    const out: Record<ProjectFilter, number> = {
      open: 0,
      idea: 0,
      planned: 0,
      in_progress: 0,
      done: 0,
      all: homeProjects.length,
    };
    for (const p of homeProjects) {
      out[p.status]++;
      if (p.status !== 'done') out.open++;
    }
    return out;
  }, [homeProjects]);

  const visibleProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortHouseProjects(
      homeProjects.filter((p) => {
        if (projectFilter === 'open' && p.status === 'done') return false;
        if (projectFilter !== 'open' && projectFilter !== 'all' && p.status !== projectFilter) return false;
        if (areaFilter !== 'all' && p.area !== areaFilter) return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          (p.home_name ?? '').toLowerCase().includes(q) ||
          (p.notes ?? '').toLowerCase().includes(q) ||
          areaMeta(p.area).label.toLowerCase().includes(q)
        );
      }),
    );
  }, [homeProjects, projectFilter, areaFilter, query]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const openManageHomes = () => {
    const drafts: Record<string, { name: string; address: string }> = {};
    for (const h of homes) {
      drafts[h.id] = { name: h.name, address: h.address ?? '' };
    }
    setHomeDrafts(drafts);
    setManagingHomes((v) => !v);
  };

  const handleSaveHome = async (id: string) => {
    const draft = homeDrafts[id];
    if (!draft?.name.trim()) {
      toast('Naam van de woning mag niet leeg zijn', 'error');
      return;
    }
    setBusyId(id);
    const err = await updateHome(id, { name: draft.name.trim(), address: draft.address.trim() || null });
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast('Woning opgeslagen');
  };

  const handleCreateHome = async () => {
    if (!newHomeName.trim()) {
      toast('Vul een naam in voor de nieuwe woning', 'error');
      return;
    }
    setBusyId('new-home');
    const err = await createHome({ name: newHomeName.trim(), address: newHomeAddress.trim() || null });
    setBusyId(null);
    if (err) toast(err, 'error');
    else {
      setNewHomeName('');
      setNewHomeAddress('');
      toast('Woning toegevoegd');
    }
  };

  const handleDeleteHome = async (id: string, name: string) => {
    if (!window.confirm(`Woning "${name}" verwijderen? Bestaande onderhoudsitems en klusjes blijven bewaard.`)) return;
    setBusyId(id);
    const err = await deleteHome(id);
    setBusyId(null);
    if (err) toast(err, 'error');
    else {
      if (homeFilter === id) setHomeFilter('all');
      toast('Woning verwijderd');
    }
  };

  const handleDeleteItem = async (item: MaintenanceItem) => {
    if (!window.confirm(`"${item.title}" inclusief het volledige logboek en foto's verwijderen?`)) return;
    setBusyId(item.id);
    const err = await deleteItem(item.id);
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast('Onderhoud verwijderd');
  };

  const handleDeleteLog = async (itemId: string, logId: string) => {
    if (!window.confirm('Deze onderhoudsbeurt uit het logboek verwijderen?')) return;
    setBusyId(logId);
    const err = await deleteLog(itemId, logId);
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast('Beurt verwijderd');
  };

  const handleQuickProjectStatus = async (project: HouseProject, status: ProjectStatus) => {
    setBusyId(project.id);
    const err = await updateProject(project.id, { status });
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast(`Status aangepast naar "${projectStatusMeta(status).label}"`);
  };

  const handleDeleteProject = async (project: HouseProject) => {
    if (!window.confirm(`Klusje "${project.title}" en alle bijhorende foto's verwijderen?`)) return;
    setBusyId(project.id);
    const err = await deleteProject(project.id);
    setBusyId(null);
    if (err) toast(err, 'error');
    else toast('Klusje verwijderd');
  };

  const chipClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
      active ? 'bg-slate-800 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
    }`;

  return (
    <div className="min-h-screen bg-slate-100/70 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-5">
        {/* Header */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-200 text-xl">
              🔧
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-slate-900 truncate">Woningonderhoud</h1>
              <p className="text-xs text-slate-600 truncate">
                Periodiek onderhoud, logboek &amp; klusjes-backlog
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button variant="secondary" size="sm" onClick={openManageHomes}>
              🏠 Woningen
            </Button>
            <Button
              size="sm"
              onClick={() =>
                tab === 'periodic' ? setItemDialog({ mode: 'create' }) : setProjectDialog({ mode: 'create' })
              }
              className="bg-slate-800 hover:bg-slate-900 active:bg-slate-950"
            >
              {tab === 'periodic' ? '+ Onderhoud' : '+ Klusje'}
            </Button>
          </div>
        </header>

        {/* Woning-switcher */}
        {homes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHomeFilter('all')}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                homeFilter === 'all'
                  ? 'bg-slate-800 text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Alle woningen ({items.length + projects.length})
            </button>
            {homes.map((h) => {
              const count =
                items.filter((i) => i.home_id === h.id).length +
                projects.filter((p) => p.home_id === h.id).length;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setHomeFilter(h.id)}
                  title={h.address ?? undefined}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                    homeFilter === h.id
                      ? 'bg-slate-800 text-white'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  🏠 {h.name} ({count})
                </button>
              );
            })}
          </div>
        )}

        {/* Woningen beheren paneel */}
        {managingHomes && (
          <Card className="border-slate-300 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">🏠 Woningen beheren &amp; hernoemen</h2>
              <button
                type="button"
                onClick={() => setManagingHomes(false)}
                className="text-xs text-gray-500 hover:text-gray-700"
              >
                Sluiten
              </button>
            </div>
            <div className="space-y-2">
              {homes.map((h) => {
                const draft = homeDrafts[h.id] ?? { name: h.name, address: h.address ?? '' };
                return (
                  <div key={h.id} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center">
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        setHomeDrafts((prev) => ({ ...prev, [h.id]: { ...draft, name: e.target.value } }))
                      }
                      placeholder="Naam woning (bv. Thuis, Appartement…)"
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900"
                    />
                    <input
                      type="text"
                      value={draft.address}
                      onChange={(e) =>
                        setHomeDrafts((prev) => ({ ...prev, [h.id]: { ...draft, address: e.target.value } }))
                      }
                      placeholder="Adres (optioneel)"
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900"
                    />
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        disabled={busyId === h.id}
                        onClick={() => void handleSaveHome(h.id)}
                        className="bg-slate-800 hover:bg-slate-900 text-xs py-1.5"
                      >
                        Opslaan
                      </Button>
                      {homes.length > 1 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyId === h.id}
                          onClick={() => void handleDeleteHome(h.id, h.name)}
                          className="text-xs text-red-600 hover:bg-red-50 py-1.5 px-2"
                        >
                          🗑
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="pt-2 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center">
              <input
                type="text"
                value={newHomeName}
                onChange={(e) => setNewHomeName(e.target.value)}
                placeholder="+ Nieuwe woning (naam)"
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900"
              />
              <input
                type="text"
                value={newHomeAddress}
                onChange={(e) => setNewHomeAddress(e.target.value)}
                placeholder="Adres (optioneel)"
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-900"
              />
              <Button
                variant="secondary"
                size="sm"
                disabled={busyId === 'new-home'}
                onClick={() => void handleCreateHome()}
                className="text-xs py-1.5"
              >
                + Toevoegen
              </Button>
            </div>
          </Card>
        )}

        {loadError && (
          <Card>
            <p className="text-sm text-red-700">
              Woningonderhoud laden mislukt. Zijn de databasemigraties <code>036_maintenance.sql</code> en{' '}
              <code>039_maintenance_homes.sql</code> al uitgevoerd?
            </p>
          </Card>
        )}

        {/* Overzichtscijfers */}
        <div className="grid grid-cols-3 gap-2.5">
          <Card className={`p-3 ${summary.dueAlertCount > 0 ? 'border-amber-300 bg-amber-50/70' : ''}`}>
            <p className="text-[11px] text-gray-500">🔔 Binnen 30d / te laat</p>
            <p className="text-2xl font-extrabold text-gray-900 tabular-nums mt-0.5">{summary.dueAlertCount}</p>
            <p className="text-[11px] text-gray-500">van {summary.totalItems} periodiek</p>
          </Card>
          <Card className="p-3">
            <p className="text-[11px] text-gray-500">💶 Onderhoud {today.slice(0, 4)}</p>
            <p className="text-2xl font-extrabold text-gray-900 tabular-nums mt-0.5">
              {formatEuro(summary.spentThisYearEur)}
            </p>
            <p className="text-[11px] text-gray-500">uit logboek</p>
          </Card>
          <Card className="p-3">
            <p className="text-[11px] text-gray-500">🛠️ Open klusjes</p>
            <p className="text-2xl font-extrabold text-gray-900 tabular-nums mt-0.5">{summary.openProjectCount}</p>
            <p className="text-[11px] text-gray-500 tabular-nums">
              {summary.openProjectsBudgetEur > 0
                ? `raming ${formatEuro(summary.openProjectsBudgetEur)}`
                : `${summary.doneProjectCount} afgerond`}
            </p>
          </Card>
        </div>

        {/* Hoofdtabbladen */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-200/80 p-1">
          <button
            type="button"
            onClick={() => setTab('periodic')}
            className={`rounded-xl py-2.5 text-sm font-semibold transition-colors ${
              tab === 'periodic' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            🔧 Periodiek onderhoud ({homeItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('projects')}
            className={`rounded-xl py-2.5 text-sm font-semibold transition-colors ${
              tab === 'projects' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            🛠️ Klusjes-backlog ({summary.openProjectCount})
          </button>
        </div>

        {/* Zoek- & zonefilter */}
        {(items.length > 0 || projects.length > 0) && (
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'periodic' ? 'Zoek onderhoud of vakman…' : 'Zoek klusje of ruimte…'}
              className="flex-1 min-w-[200px] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-slate-500"
            />
            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value as 'all' | MaintenanceArea)}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            >
              <option value="all">Alle zones</option>
              {MAINTENANCE_AREAS.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.icon} {a.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* TAB 1: PERIODIEK ONDERHOUD */}
        {tab === 'periodic' && (
          <div className="space-y-4">
            {/* Vlaamse snelstart-checklist */}
            <Card className="border-slate-200 bg-white space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    🇧🇪 Snelstart-checklist woningonderhoud{selectedHome ? ` (${selectedHome.name})` : ''}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Voeg met 1 klik typisch Vlaams onderhoud toe (ketel, ventilatie, rookmelders, regenwater…)
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowTemplates((s) => !s)}
                >
                  {showTemplates ? 'Verbergen' : items.length === 0 ? 'Toon lijst' : 'Sjablonen'}
                </Button>
              </div>

              {(showTemplates || homeItems.length === 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {MAINTENANCE_TEMPLATES.map((tpl) => {
                    const exists = existingTitlesLower.has(tpl.title.toLowerCase());
                    const area = areaMeta(tpl.area);
                    return (
                      <button
                        key={tpl.title}
                        type="button"
                        disabled={exists}
                        onClick={() => setItemDialog({ mode: 'create', template: tpl })}
                        className={`text-left rounded-xl border p-2.5 transition-colors flex items-start justify-between gap-2 ${
                          exists
                            ? 'border-emerald-200 bg-emerald-50/50 opacity-75 cursor-default'
                            : 'border-gray-200 bg-gray-50/70 hover:border-slate-400 hover:bg-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-gray-900 truncate">
                            {area.icon} {tpl.title}
                          </p>
                          <p className="text-[11px] text-gray-500">
                            {formatIntervalLabel(tpl.interval_months)}
                            {tpl.estimated_cost_eur ? ` · ± ${formatEuro(tpl.estimated_cost_eur)}` : ''}
                          </p>
                        </div>
                        <span className="text-xs font-semibold shrink-0 text-slate-700">
                          {exists ? '✓ Staat erin' : '+ Voeg toe'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Lijst periodiek onderhoud */}
            {visibleItems.length === 0 ? (
              items.length > 0 ? (
                <Card className="py-8 text-center">
                  <p className="text-sm text-gray-500">Geen onderhoudsitems gevonden met deze filter.</p>
                </Card>
              ) : null
            ) : (
              <div className="space-y-3">
                {visibleItems.map((item) => {
                  const area = areaMeta(item.area);
                  const due = maintenanceDueInfo(item, today);
                  const isAlert = isMaintenanceAlert(due.status);
                  const logsOpen = Boolean(expandedLogs[item.id]);

                  return (
                    <Card
                      key={item.id}
                      className={`p-4 space-y-3 ${
                        due.status === 'overdue'
                          ? 'border-red-300'
                          : due.status === 'soon'
                            ? 'border-amber-300'
                            : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {item.photo_url && isMaintenanceDocumentUrl(item.photo_url) ? (
                            <a
                              href={item.photo_url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-gray-200 bg-white text-[11px] font-semibold text-gray-700 hover:bg-gray-100"
                            >
                              <span className="text-lg">📎</span>
                              {maintenanceFileExtension(item.photo_url).toUpperCase()}
                            </a>
                          ) : item.photo_url ? (
                            <button
                              type="button"
                              onClick={() => setLightbox({ url: item.photo_url!, title: item.title })}
                              className="h-14 w-14 shrink-0 rounded-xl overflow-hidden border border-gray-200 cursor-zoom-in"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={item.photo_url} alt={item.title} className="h-full w-full object-cover" />
                            </button>
                          ) : (
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-lg">
                              {area.icon}
                            </span>
                          )}

                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-bold text-gray-900">{item.title}</h3>
                              {homeFilter === 'all' && item.home_name && (
                                <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                  🏠 {item.home_name}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500">
                              {[
                                area.label,
                                formatIntervalLabel(item.interval_months),
                                item.provider,
                                item.estimated_cost_eur !== null ? `± ${formatEuro(item.estimated_cost_eur)}` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-medium ${
                                  due.status === 'overdue'
                                    ? 'bg-red-100 text-red-800 border-red-200'
                                    : due.status === 'soon'
                                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                                      : 'bg-gray-100 text-gray-600 border-gray-200'
                                }`}
                              >
                                {isAlert ? '🔔 ' : '📅 '}
                                {due.label}
                              </span>
                              {item.last_done_date && (
                                <span className="text-[11px] text-gray-400">
                                  Laatst: {formatLongDate(item.last_done_date)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <Button
                          size="sm"
                          disabled={busyId === item.id}
                          onClick={() => setLogDialogItem(item)}
                          className="bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 shrink-0"
                        >
                          ✓ Uitgevoerd
                        </Button>
                      </div>

                      {item.notes && <p className="text-xs text-gray-600">{item.notes}</p>}

                      {/* Actiebalk */}
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLogs((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className="font-medium text-slate-700 hover:underline"
                        >
                          📜 Logboek ({item.logs.length}) {logsOpen ? '▴' : '▾'}
                        </button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setItemDialog({ mode: 'edit', item })}
                          className="text-xs py-1 px-2"
                        >
                          ✏️ Bewerken
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyId === item.id}
                          onClick={() => void handleDeleteItem(item)}
                          className="text-xs py-1 px-2 text-red-600 hover:bg-red-50 ml-auto"
                        >
                          🗑
                        </Button>
                      </div>

                      {/* Uitklapbaar logboek */}
                      {logsOpen && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
                          {item.logs.length === 0 ? (
                            <p className="text-xs text-gray-400">Nog geen onderhoudsbeurten gelogd.</p>
                          ) : (
                            item.logs.map((log) => (
                              <div
                                key={log.id}
                                className="flex items-start justify-between gap-3 border-b border-slate-200/70 pb-2 last:border-b-0 last:pb-0 text-xs"
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  {log.photo_url && isMaintenanceDocumentUrl(log.photo_url) && (
                                    <a
                                      href={log.photo_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="flex h-11 shrink-0 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 text-[11px] font-semibold text-gray-700 hover:bg-gray-100"
                                    >
                                      📎 {maintenanceFileExtension(log.photo_url).toUpperCase()}
                                    </a>
                                  )}
                                  {log.photo_url && !isMaintenanceDocumentUrl(log.photo_url) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setLightbox({
                                          url: log.photo_url!,
                                          title: `${item.title} (${formatLongDate(log.done_date)})`,
                                        })
                                      }
                                      className="h-11 w-11 shrink-0 rounded-lg overflow-hidden border border-gray-200 cursor-zoom-in"
                                    >
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={log.photo_url} alt="Attest of foto" className="h-full w-full object-cover" />
                                    </button>
                                  )}
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="font-semibold text-gray-900">
                                      {formatLongDate(log.done_date)}
                                      {log.cost_eur !== null ? ` · ${formatEuro(log.cost_eur, 2)}` : ''}
                                      {log.provider ? ` · ${log.provider}` : ''}
                                    </p>
                                    {log.notes && <p className="text-gray-600">{log.notes}</p>}
                                    {log.invoice_id && (
                                      <Link
                                        href={`/invoices/${log.invoice_id}`}
                                        className="inline-flex items-center gap-1 text-indigo-700 hover:underline font-medium"
                                      >
                                        🧾 Factuur: {log.invoice_title ?? 'Bekijken'}
                                      </Link>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={busyId === log.id}
                                  onClick={() => void handleDeleteLog(item.id, log.id)}
                                  className="text-gray-400 hover:text-red-600 shrink-0"
                                  title="Verwijder uit logboek"
                                >
                                  ✕
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: KLUSJES-BACKLOG */}
        {tab === 'projects' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'open', label: `Open (${projectCounts.open})` },
                  { id: 'idea', label: `💡 Idee (${projectCounts.idea})` },
                  { id: 'planned', label: `📅 Gepland (${projectCounts.planned})` },
                  { id: 'in_progress', label: `🔨 Bezig (${projectCounts.in_progress})` },
                  { id: 'done', label: `✅ Klaar (${projectCounts.done})` },
                  { id: 'all', label: `Alles (${projectCounts.all})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setProjectFilter(f.id)}
                  className={chipClass(projectFilter === f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {homeProjects.length === 0 && !loadError ? (
              <Card className="py-10 text-center space-y-3">
                <p className="text-3xl">🛠️</p>
                <div className="space-y-1">
                  <p className="font-semibold text-gray-900">Nog geen klusjes op de backlog</p>
                  <p className="text-sm text-gray-500">
                    Bewaar ideeën en klusjes voor huis &amp; tuin met prioriteit, budgetraming en voor/na-foto&apos;s.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setProjectDialog({ mode: 'create' })}
                  className="bg-slate-800 hover:bg-slate-900 active:bg-slate-950"
                >
                  + Eerste klusje toevoegen
                </Button>
              </Card>
            ) : visibleProjects.length === 0 ? (
              <Card className="py-8 text-center">
                <p className="text-sm text-gray-500">Geen klusjes gevonden met deze filter.</p>
              </Card>
            ) : (
              <div className="space-y-3">
                {visibleProjects.map((project) => {
                  const area = areaMeta(project.area);
                  const prio = projectPriorityMeta(project.priority);
                  const st = projectStatusMeta(project.status);

                  return (
                    <Card
                      key={project.id}
                      className={`p-4 space-y-3 ${project.status === 'done' ? 'opacity-75 bg-gray-50/80' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-base">{area.icon}</span>
                            <h3 className="font-bold text-gray-900">{project.title}</h3>
                            {homeFilter === 'all' && project.home_name && (
                              <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                🏠 {project.home_name}
                              </span>
                            )}
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${prio.badge}`}>
                              {prio.label}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500">
                            {[
                              area.label,
                              project.estimated_cost_eur !== null ? `Raming ${formatEuro(project.estimated_cost_eur)}` : null,
                              project.actual_cost_eur !== null ? `Echt ${formatEuro(project.actual_cost_eur, 2)}` : null,
                              project.target_date ? `Streefdatum ${formatLongDate(project.target_date)}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>

                        <select
                          disabled={busyId === project.id}
                          value={project.status}
                          onChange={(e) => void handleQuickProjectStatus(project, e.target.value as ProjectStatus)}
                          aria-label="Status wijzigen"
                          className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${st.badge}`}
                        >
                          {PROJECT_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.icon} {s.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {project.notes && <p className="text-xs text-gray-600 whitespace-pre-wrap">{project.notes}</p>}

                      {project.invoice_id && (
                        <div>
                          <Link
                            href={`/invoices/${project.invoice_id}`}
                            className="inline-flex items-center gap-1 text-xs text-indigo-700 hover:underline font-medium"
                          >
                            🧾 Gekoppelde factuur: {project.invoice_title ?? 'Bekijken'}
                          </Link>
                        </div>
                      )}

                      {project.photos.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {project.photos.map((photo) => (
                            <button
                              key={photo.url}
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  url: photo.url,
                                  title: photo.caption ? `${project.title} — ${photo.caption}` : project.title,
                                })
                              }
                              className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-gray-200 bg-gray-100 cursor-zoom-in"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={photo.url}
                                alt={photo.caption || project.title}
                                className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform"
                              />
                              {photo.caption && (
                                <span className="absolute bottom-0 inset-x-0 bg-black/55 text-white text-[11px] px-2 py-0.5 truncate">
                                  {photo.caption}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setProjectDialog({ mode: 'edit', project })}
                          className="text-xs py-1 px-2"
                        >
                          ✏️ Bewerken
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyId === project.id}
                          onClick={() => void handleDeleteProject(project)}
                          className="text-xs py-1 px-2 text-red-600 hover:bg-red-50 ml-auto"
                        >
                          🗑
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Dialogen */}
      {itemDialog && (
        <MaintenanceItemDialog
          homes={homes}
          defaultHomeId={homeFilter === 'all' ? (homes[0]?.id ?? null) : homeFilter}
          initial={itemDialog.mode === 'edit' ? itemDialog.item : undefined}
          template={itemDialog.mode === 'create' ? itemDialog.template : undefined}
          onClose={() => setItemDialog(null)}
          onSave={async (input) => {
            const err =
              itemDialog.mode === 'edit'
                ? await updateItem(itemDialog.item.id, input)
                : await createItem(input);
            if (!err) toast(itemDialog.mode === 'edit' ? 'Onderhoud bijgewerkt' : 'Onderhoud toegevoegd');
            return err;
          }}
        />
      )}

      {logDialogItem && (
        <MaintenanceLogDialog
          item={logDialogItem}
          invoices={invoices}
          onClose={() => setLogDialogItem(null)}
          onSave={async (input) => {
            const err = await addLog(logDialogItem.id, input);
            if (!err) toast('Onderhoudsbeurt gelogd & volgende datum bijgewerkt');
            return err;
          }}
        />
      )}

      {projectDialog && (
        <HouseProjectDialog
          homes={homes}
          defaultHomeId={homeFilter === 'all' ? (homes[0]?.id ?? null) : homeFilter}
          initial={projectDialog.mode === 'edit' ? projectDialog.project : undefined}
          invoices={invoices}
          onClose={() => setProjectDialog(null)}
          onSave={async (input) => {
            const err =
              projectDialog.mode === 'edit'
                ? await updateProject(projectDialog.project.id, input)
                : await createProject(input);
            if (!err) toast(projectDialog.mode === 'edit' ? 'Klusje bijgewerkt' : 'Klusje toegevoegd');
            return err;
          }}
        />
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="max-w-3xl w-full space-y-2 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-white px-1">
              <p className="font-semibold text-sm truncate">{lightbox.title}</p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="rounded-lg bg-white/15 px-2.5 py-1 text-xs hover:bg-white/25"
              >
                Sluiten ✕
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightbox.url}
              alt={lightbox.title}
              className="max-h-[82vh] w-auto mx-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
