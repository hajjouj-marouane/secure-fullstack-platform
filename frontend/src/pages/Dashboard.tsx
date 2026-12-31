import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Filter,
  ListTodo,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { api, ApiError, type TaskPayload } from '../api';
import type { Task, TaskStats } from '../types';
import {
  formatDate,
  isOverdue,
  priorityLabels,
  priorityStyles,
  statusLabels,
  statusStyles,
} from '../lib/ui';
import TaskModal from '../components/TaskModal';
import ConfirmDialog from '../components/ConfirmDialog';

const emptyStats: TaskStats = {
  total: 0,
  todo: 0,
  inProgress: 0,
  done: 0,
  highPriorityOpen: 0,
};

export default function Dashboard() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<TaskStats>(emptyStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const requestId = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const data = await api.tasks.list({
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        search: debouncedSearch || undefined,
      });
      if (currentRequest !== requestId.current) return;
      setTasks(data.tasks);
      setStats(data.stats);
    } catch (err) {
      if (currentRequest !== requestId.current) return;
      setError(err instanceof ApiError ? err.message : 'Impossible de charger les tâches.');
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [statusFilter, priorityFilter, debouncedSearch]);

  useEffect(() => {
    void load();
  }, [load]);

  const hasFilters = Boolean(statusFilter || priorityFilter || search);

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (task: Task) => {
    setEditing(task);
    setModalOpen(true);
  };

  const handleSubmit = async (payload: TaskPayload) => {
    if (editing) {
      await api.tasks.update(editing.id, {
        title: payload.title,
        description: payload.description ?? '',
        status: payload.status,
        priority: payload.priority,
        dueDate: payload.dueDate ?? null,
      });
    } else {
      await api.tasks.create(payload);
    }
    await load();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.tasks.remove(deleting.id);
      setDeleting(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Suppression impossible.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const quickStatus = async (task: Task, status: Task['status']) => {
    try {
      await api.tasks.update(task.id, { status });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Mise à jour impossible.');
    }
  };

  const completionRate = useMemo(
    () => (stats.total === 0 ? 0 : Math.round((stats.done / stats.total) * 100)),
    [stats]
  );

  const statCards = [
    {
      label: 'Total des tâches',
      value: stats.total,
      icon: ListTodo,
      className: 'text-sky-300 bg-sky-500/10 ring-sky-500/25',
    },
    {
      label: 'À faire',
      value: stats.todo,
      icon: Circle,
      className: 'text-slate-300 bg-slate-500/10 ring-slate-500/25',
    },
    {
      label: 'En cours',
      value: stats.inProgress,
      icon: Clock,
      className: 'text-amber-300 bg-amber-500/10 ring-amber-500/25',
    },
    {
      label: 'Terminées',
      value: stats.done,
      icon: CheckCircle2,
      className: 'text-emerald-300 bg-emerald-500/10 ring-emerald-500/25',
    },
  ];

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Tableau de bord</h1>
          <p className="mt-1 text-sm text-slate-400">
            {stats.total === 0
              ? 'Créez votre première tâche pour démarrer.'
              : `${completionRate} % de vos tâches sont terminées${
                  stats.highPriorityOpen > 0
                    ? ` · ${stats.highPriorityOpen} tâche(s) haute priorité en attente`
                    : ''
                }.`}
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary w-full sm:w-auto">
          <Plus className="h-4 w-4" />
          Nouvelle tâche
        </button>
      </div>

      {/* Statistiques */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ring-1 ${card.className}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-white">{card.value}</p>
            </div>
          );
        })}
      </div>

      {/* Progression */}
      <div className="card p-5">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium text-slate-300">Progression globale</span>
          <span className="font-semibold text-emerald-300">{completionRate} %</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-500"
            style={{ width: `${completionRate}%` }}
          />
        </div>
      </div>

      {/* Filtres */}
      <div className="card p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              className="input pl-9"
              placeholder="Rechercher une tâche…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Rechercher une tâche"
            />
          </div>
          <select
            className="input md:w-44"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filtrer par statut"
          >
            <option value="">Tous les statuts</option>
            <option value="todo">À faire</option>
            <option value="in_progress">En cours</option>
            <option value="done">Terminée</option>
          </select>
          <select
            className="input md:w-44"
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value)}
            aria-label="Filtrer par priorité"
          >
            <option value="">Toutes priorités</option>
            <option value="high">Haute</option>
            <option value="medium">Moyenne</option>
            <option value="low">Basse</option>
          </select>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="btn-secondary flex-1 md:flex-none"
              aria-label="Actualiser"
              title="Actualiser"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="md:hidden">Actualiser</span>
            </button>
            {hasFilters && (
              <button
                type="button"
                className="btn-ghost flex-1 md:flex-none"
                onClick={() => {
                  setStatusFilter('');
                  setPriorityFilter('');
                  setSearch('');
                }}
              >
                <Filter className="h-4 w-4" />
                <span className="md:hidden">Réinitialiser</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" className="font-semibold underline" onClick={() => void load()}>
            Réessayer
          </button>
        </div>
      )}

      {/* Liste */}
      {loading && tasks.length === 0 ? (
        <div className="space-y-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="card h-28 animate-pulse bg-slate-900/40" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800/70 text-slate-400">
            <ListTodo className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-white">
            {hasFilters ? 'Aucune tâche ne correspond aux filtres' : 'Aucune tâche pour le moment'}
          </h2>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            {hasFilters
              ? 'Essayez de modifier ou de réinitialiser vos filtres de recherche.'
              : 'Organisez votre travail en créant une première tâche avec un titre, une priorité et une échéance.'}
          </p>
          <button
            type="button"
            className="btn-primary mt-6"
            onClick={() => {
              if (hasFilters) {
                setStatusFilter('');
                setPriorityFilter('');
                setSearch('');
              } else {
                openCreate();
              }
            }}
          >
            {hasFilters ? (
              <>
                <Filter className="h-4 w-4" /> Réinitialiser les filtres
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" /> Créer une tâche
              </>
            )}
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {tasks.map((task) => {
            const overdue = isOverdue(task.dueDate, task.status);
            return (
              <li
                key={task.id}
                className="card group animate-fade-in p-4 transition hover:border-slate-700 sm:p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void quickStatus(
                            task,
                            task.status === 'done' ? 'todo' : 'done'
                          )
                        }
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                          task.status === 'done'
                            ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                            : 'border-slate-600 text-transparent hover:border-emerald-400'
                        }`}
                        aria-label={
                          task.status === 'done'
                            ? 'Marquer comme à faire'
                            : 'Marquer comme terminée'
                        }
                        title={
                          task.status === 'done'
                            ? 'Marquer comme à faire'
                            : 'Marquer comme terminée'
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                      <h3
                        className={`truncate text-base font-semibold ${
                          task.status === 'done'
                            ? 'text-slate-500 line-through'
                            : 'text-slate-100'
                        }`}
                      >
                        {task.title}
                      </h3>
                    </div>

                    {task.description && (
                      <p className="mt-2 line-clamp-2 whitespace-pre-line text-sm leading-relaxed text-slate-400">
                        {task.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className={`badge ${statusStyles[task.status]}`}>
                        {statusLabels[task.status]}
                      </span>
                      <span className={`badge ${priorityStyles[task.priority]}`}>
                        Priorité {priorityLabels[task.priority].toLowerCase()}
                      </span>
                      {task.dueDate && (
                        <span
                          className={`inline-flex items-center gap-1 text-xs ${
                            overdue ? 'font-semibold text-rose-300' : 'text-slate-500'
                          }`}
                        >
                          <CalendarDays className="h-3.5 w-3.5" />
                          {overdue ? 'En retard · ' : 'Échéance · '}
                          {formatDate(task.dueDate)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                    <button
                      type="button"
                      onClick={() => openEdit(task)}
                      className="btn-ghost px-2.5 py-2"
                      aria-label={`Modifier la tâche ${task.title}`}
                      title="Modifier"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(task)}
                      className="btn-ghost px-2.5 py-2 text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
                      aria-label={`Supprimer la tâche ${task.title}`}
                      title="Supprimer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <TaskModal
        open={modalOpen}
        task={editing}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSubmit}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Supprimer cette tâche ?"
        message={`La tâche « ${deleting?.title ?? ''} » sera définitivement supprimée. Cette action est enregistrée dans le journal d'audit.`}
        confirmLabel="Supprimer"
        loading={deleteLoading}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
