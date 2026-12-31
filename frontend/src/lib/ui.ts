import type { Role, TaskPriority, TaskStatus } from '../types';

export const statusLabels: Record<TaskStatus, string> = {
  todo: 'À faire',
  in_progress: 'En cours',
  done: 'Terminée',
};

export const statusStyles: Record<TaskStatus, string> = {
  todo: 'bg-slate-500/15 text-slate-300 border border-slate-500/25',
  in_progress: 'bg-sky-500/15 text-sky-300 border border-sky-500/25',
  done: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25',
};

export const priorityLabels: Record<TaskPriority, string> = {
  low: 'Basse',
  medium: 'Moyenne',
  high: 'Haute',
};

export const priorityStyles: Record<TaskPriority, string> = {
  low: 'bg-sky-500/10 text-sky-300 border border-sky-500/25',
  medium: 'bg-amber-500/10 text-amber-300 border border-amber-500/25',
  high: 'bg-rose-500/10 text-rose-300 border border-rose-500/25',
};

export const roleLabels: Record<Role, string> = {
  admin: 'Administrateur',
  user: 'Utilisateur',
};

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDate(dateOnly: string | null | undefined): string {
  if (!dateOnly) return '—';
  const date = new Date(`${dateOnly}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateOnly;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function isOverdue(dueDate: string | null, status: TaskStatus): boolean {
  if (!dueDate || status === 'done') return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate}T00:00:00`);
  return due.getTime() < today.getTime();
}

export function actionLabel(action: string): string {
  const labels: Record<string, string> = {
    'auth.register': 'Inscription',
    'auth.login': 'Connexion',
    'auth.login_failed': 'Échec de connexion',
    'auth.logout': 'Déconnexion',
    'task.create': 'Création de tâche',
    'task.update': 'Modification de tâche',
    'task.delete': 'Suppression de tâche',
    'user.update': 'Modification utilisateur',
    'user.delete': 'Suppression utilisateur',
  };
  return labels[action] || action;
}

export function actionStyle(action: string): string {
  if (action.endsWith('_failed')) return 'bg-rose-500/15 text-rose-300';
  if (action.startsWith('user.')) return 'bg-violet-500/15 text-violet-300';
  if (action.startsWith('task.')) return 'bg-sky-500/15 text-sky-300';
  if (action.endsWith('logout')) return 'bg-slate-500/15 text-slate-300';
  return 'bg-emerald-500/15 text-emerald-300';
}
