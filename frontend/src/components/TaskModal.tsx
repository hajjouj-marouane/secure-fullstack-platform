import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Task, TaskPriority, TaskStatus } from '../types';
import type { TaskPayload } from '../api';
import { ApiError } from '../api';

interface TaskModalProps {
  open: boolean;
  task: Task | null;
  onClose: () => void;
  onSubmit: (payload: TaskPayload) => Promise<void>;
}

const emptyForm = {
  title: '',
  description: '',
  status: 'todo' as TaskStatus,
  priority: 'medium' as TaskPriority,
  dueDate: '',
};

export default function TaskModal({ open, task, onClose, onSubmit }: TaskModalProps) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (task) {
      setForm({
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        dueDate: task.dueDate || '',
      });
    } else {
      setForm(emptyForm);
    }
  }, [open, task]);

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!form.title.trim()) {
      setError('Le titre est obligatoire.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        title: form.title.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        dueDate: form.dueDate || null,
      });
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.details.length > 0
            ? err.details.map((item) => item.message).join(' · ')
            : err.message
        );
      } else {
        setError("Impossible d'enregistrer la tâche.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
      <button
        type="button"
        aria-label="Fermer"
        className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
        onClick={saving ? undefined : onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
        className="card relative my-auto w-full max-w-lg animate-fade-up p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="task-modal-title" className="text-lg font-bold text-white">
              {task ? 'Modifier la tâche' : 'Nouvelle tâche'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Les champs sont validés côté client et côté serveur (zod).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Fermer la fenêtre"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="task-title" className="label">
              Titre *
            </label>
            <input
              id="task-title"
              className="input"
              value={form.title}
              maxLength={120}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Ex. : Auditer les règles du pare-feu pfSense"
              autoFocus
              required
            />
          </div>

          <div>
            <label htmlFor="task-description" className="label">
              Description
            </label>
            <textarea
              id="task-description"
              className="input min-h-[96px] resize-y"
              value={form.description}
              maxLength={2000}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Détails, périmètre, points de vérification…"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="task-status" className="label">
                Statut
              </label>
              <select
                id="task-status"
                className="input"
                value={form.status}
                onChange={(event) =>
                  setForm({ ...form, status: event.target.value as TaskStatus })
                }
              >
                <option value="todo">À faire</option>
                <option value="in_progress">En cours</option>
                <option value="done">Terminée</option>
              </select>
            </div>
            <div>
              <label htmlFor="task-priority" className="label">
                Priorité
              </label>
              <select
                id="task-priority"
                className="input"
                value={form.priority}
                onChange={(event) =>
                  setForm({ ...form, priority: event.target.value as TaskPriority })
                }
              >
                <option value="low">Basse</option>
                <option value="medium">Moyenne</option>
                <option value="high">Haute</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="task-due" className="label">
              Échéance
            </label>
            <input
              id="task-due"
              type="date"
              className="input"
              value={form.dueDate}
              onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
              Annuler
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Enregistrement…' : task ? 'Enregistrer les modifications' : 'Créer la tâche'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
