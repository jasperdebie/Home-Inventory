'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useTasks } from '@/lib/hooks/useTasks';
import { useWaste } from '@/lib/hooks/useWaste';
import { TaskRow } from '@/components/tasks/TaskRow';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { PostponeDialog } from '@/components/tasks/PostponeDialog';
import { WasteSettingsDialog } from '@/components/waste/WasteSettingsDialog';
import {
  DUE_GROUPS, TASK_CATEGORIES, categoryDef, compareTasks, dueGroup, formatShortDate, isCompletedOnce, todayKey,
  type Task, type TaskCategory, type TaskEventKind,
} from '@/lib/tasks/shared';
import {
  DEFAULT_MORNING_CUTOFF_HOUR,
  selectActiveWaste,
  wasteDueLabel,
  wasteIcon,
  wasteItemKey,
  type WasteCollection,
} from '@/lib/waste/shared';

export default function TasksPage() {
  const { tasks, loading, refetch, createTask, updateTask, completeTask } = useTasks();
  const archived = useTasks(true);
  const { waste, acknowledge: acknowledgeWaste, saveSettings: saveWasteSettings, clearSettings: clearWasteSettings } = useWaste();
  const { toast } = useToast();
  const [filter, setFilter] = useState<TaskCategory | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [wasteDialogOpen, setWasteDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [postponing, setPostponing] = useState<Task | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const [busyWasteKeys, setBusyWasteKeys] = useState<ReadonlySet<string>>(new Set());
  const [showArchived, setShowArchived] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const setBusy = (id: string, busy: boolean) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });

  const today = todayKey();
  const currentHour = new Date().getHours();

  const activeWaste = useMemo(
    () =>
      selectActiveWaste(
        waste?.collections ?? [],
        today,
        currentHour,
        waste?.settings?.morning_cutoff_hour ?? DEFAULT_MORNING_CUTOFF_HOUR,
      ),
    [waste, today, currentHour],
  );

  const showActiveWaste = activeWaste.length > 0 && (filter === null || filter === 'household');

  const markWasteOut = async (item: WasteCollection, acknowledged = true) => {
    const key = wasteItemKey(item);
    setBusyWasteKeys((prev) => new Set(prev).add(key));
    const error = await acknowledgeWaste(item.date, item.fractionId, acknowledged);
    setBusyWasteKeys((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
    if (error) toast(error, 'error');
    else toast(acknowledged ? `✓ ${item.fractionName} staat buiten` : `${item.fractionName} weer zichtbaar`);
  };

  const groups = useMemo(() => {
    const visible = filter ? tasks.filter((t) => t.category === filter) : tasks;
    return DUE_GROUPS.map((g) => ({
      ...g,
      tasks: visible.filter((t) => dueGroup(t.next_due, today) === g.group).sort(compareTasks),
    })).filter((g) => g.tasks.length > 0);
  }, [tasks, filter, today]);

  const completed = useMemo(
    () =>
      archived.tasks
        .filter(isCompletedOnce)
        .sort((a, b) => (b.last_done ?? '').localeCompare(a.last_done ?? '') || a.title.localeCompare(b.title)),
    [archived.tasks],
  );
  const stopped = useMemo(() => archived.tasks.filter((t) => !isCompletedOnce(t)), [archived.tasks]);

  const complete = async (task: Task, kind: TaskEventKind) => {
    setBusy(task.id, true);
    const error = await completeTask(task.id, kind);
    if (task.schedule_type === 'once') await archived.refetch();
    setBusy(task.id, false);
    if (error) toast(error, 'error');
    else toast(kind === 'done' ? `✓ ${task.title}` : `⏭ ${task.title} overgeslagen`);
  };

  const reactivate = async (task: Task) => {
    setBusy(task.id, true);
    const error = await archived.updateTask(task.id, { archived: false });
    await refetch();
    setBusy(task.id, false);
    if (error) toast(error, 'error');
    else toast(`${task.title} is weer actief`);
  };

  const undoCompleted = async (task: Task) => {
    setBusy(task.id, true);
    const error = await archived.undoTask(task.id);
    await refetch();
    setBusy(task.id, false);
    if (error) toast(error, 'error');
    else toast(`${task.title} staat weer open`);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const chipClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? 'bg-teal-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
    }`;

  return (
    <div className="min-h-screen bg-teal-50/40 px-4 py-6">
      <div className="mx-auto w-full max-w-[780px] space-y-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
              ←
            </Link>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-100 text-xl">🔁</span>
            <h1 className="text-2xl font-bold text-teal-900">Taken</h1>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setWasteDialogOpen(true)}>
              🗑️ Afval
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              + Taak
            </Button>
          </div>
        </header>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setFilter(null)} className={chipClass(filter === null)}>
            Alles
          </button>
          {TASK_CATEGORIES.map((c) => (
            <button
              key={c.category}
              type="button"
              onClick={() => setFilter(c.category)}
              className={chipClass(filter === c.category)}
            >
              {c.icon} {c.label}
            </button>
          ))}
        </div>

        {waste && !waste.configured && (
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-gray-900">🗑️ Automatische afvalkalender (Recycle!)</p>
                <p className="text-sm text-gray-500">
                  {waste.error ?? 'Stel je adres in om automatisch te zien welk afval moet worden buitengezet.'}
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => setWasteDialogOpen(true)}>
                Adres instellen
              </Button>
            </div>
          </Card>
        )}

        {showActiveWaste && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-700">
                Afval buitenzetten ({activeWaste.length})
              </h2>
              <button
                type="button"
                onClick={() => setWasteDialogOpen(true)}
                className="text-xs text-gray-400 hover:text-gray-600"
              >
                Kalender bekijken
              </button>
            </div>
            <Card padding={false} className="overflow-hidden">
              <ul className="divide-y divide-gray-100">
                {activeWaste.map((item) => {
                  const key = wasteItemKey(item);
                  const isToday = item.date === today;
                  return (
                    <li
                      key={key}
                      className="flex items-center gap-3 border-l-4 px-4 py-3"
                      style={{ borderLeftColor: item.color ?? '#14b8a6' }}
                    >
                      <span className="text-2xl">{wasteIcon(item.fractionName)}</span>
                      <div className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-gray-900">
                          {item.fractionName} buitenzetten
                        </span>
                        <span className={`block truncate text-sm font-medium ${isToday ? 'text-amber-600' : 'text-teal-700'}`}>
                          {wasteDueLabel(item.date, today, item.exceptionReason)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => markWasteOut(item, true)}
                        disabled={busyWasteKeys.has(key)}
                        className="whitespace-nowrap rounded-lg bg-teal-600 px-3 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
                      >
                        ✓ Staat buiten
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </section>
        )}

        {tasks.length === 0 ? (
          <Card>
            <p className="text-sm text-gray-500">Nog geen taken. Voeg er een toe.</p>
          </Card>
        ) : groups.length === 0 ? (
          <Card>
            <p className="text-sm text-gray-500">Geen taken in deze categorie.</p>
          </Card>
        ) : (
          groups.map((g) => (
            <section key={g.group} className="space-y-2">
              <h2
                className={`text-sm font-semibold uppercase tracking-wide ${
                  g.group === 'overdue' ? 'text-red-600' : 'text-gray-500'
                }`}
              >
                {g.label} ({g.tasks.length})
              </h2>
              <Card padding={false}>
                <ul className="divide-y divide-gray-100">
                  {g.tasks.map((t) => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      today={today}
                      busy={busyIds.has(t.id)}
                      onDone={() => complete(t, 'done')}
                      onSkip={() => complete(t, 'skipped')}
                      onPostpone={() => setPostponing(t)}
                      onEdit={() => {
                        setEditing(t);
                        setFormOpen(true);
                      }}
                    />
                  ))}
                </ul>
              </Card>
            </section>
          ))
        )}

        {completed.length > 0 && (
          <section className="space-y-2">
            <button
              type="button"
              onClick={() => setShowCompleted((s) => !s)}
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              {showCompleted ? '▾' : '▸'} Afgewerkte taken ({completed.length})
            </button>
            {showCompleted && (
              <Card padding={false}>
                <ul className="divide-y divide-gray-100">
                  {completed.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                      <span className="text-2xl opacity-50">{categoryDef(t.category).icon}</span>
                      <Link href={`/tasks/${t.id}`} className="min-w-0 flex-1">
                        <span className="block truncate text-gray-500 line-through">{t.title}</span>
                        <span className="block truncate text-sm text-gray-400">
                          ✓ gedaan op {formatShortDate(t.last_done!, today)}
                        </span>
                      </Link>
                      <Button size="sm" variant="secondary" disabled={busyIds.has(t.id)} onClick={() => undoCompleted(t)}>
                        Ongedaan maken
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        )}

        {stopped.length > 0 && (
          <section className="space-y-2">
            <button
              type="button"
              onClick={() => setShowArchived((s) => !s)}
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              {showArchived ? '▾' : '▸'} Gestopte taken ({stopped.length})
            </button>
            {showArchived && (
              <Card padding={false}>
                <ul className="divide-y divide-gray-100">
                  {stopped.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                      <span className="text-2xl opacity-50">{categoryDef(t.category).icon}</span>
                      <Link href={`/tasks/${t.id}`} className="min-w-0 flex-1 truncate text-gray-500">
                        {t.title}
                      </Link>
                      <Button size="sm" variant="secondary" disabled={busyIds.has(t.id)} onClick={() => reactivate(t)}>
                        Weer activeren
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        )}
      </div>

      <TaskFormDialog
        open={formOpen}
        initial={editing}
        onClose={() => setFormOpen(false)}
        onSubmit={(input) => (editing ? updateTask(editing.id, input) : createTask(input))}
      />
      <PostponeDialog
        task={postponing}
        onClose={() => setPostponing(null)}
        onSubmit={(date) => (postponing ? updateTask(postponing.id, { next_due: date }) : Promise.resolve(null))}
      />
      <WasteSettingsDialog
        open={wasteDialogOpen}
        waste={waste}
        today={today}
        onClose={() => setWasteDialogOpen(false)}
        onSave={async (settings) => {
          const err = await saveWasteSettings(settings);
          if (!err) toast(`Afvalkalender ingesteld voor ${settings.street_name} ${settings.house_number}`);
          return err;
        }}
        onClear={async () => {
          const err = await clearWasteSettings();
          if (!err) toast('Afvalkalender losgekoppeld');
          return err;
        }}
        onToggleAck={(item) => markWasteOut(item, !item.acknowledged)}
      />
    </div>
  );
}
