import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw, ScrollText, Search } from 'lucide-react';
import { api, ApiError } from '../api';
import type { AuditLog } from '../types';
import { actionLabel, actionStyle, formatDateTime } from '../lib/ui';

const actionFilters = [
  { value: '', label: 'Toutes les actions' },
  { value: 'auth.', label: 'Authentification' },
  { value: 'task.', label: 'Tâches' },
  { value: 'user.', label: 'Utilisateurs' },
];

function summarizeDetails(details: unknown): string {
  if (details === null || details === undefined) return '—';
  if (typeof details === 'string') return details;
  if (typeof details === 'object') {
    const text = JSON.stringify(details);
    return text.length > 90 ? `${text.slice(0, 87)}…` : text;
  }
  return String(details);
}

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [action, setAction] = useState('');
  const [debouncedAction, setDebouncedAction] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedAction(action), 200);
    return () => window.clearTimeout(timer);
  }, [action]);

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const data = await api.audit.list({
        limit: 200,
        action: debouncedAction || undefined,
      });
      if (currentRequest !== requestId.current) return;
      setLogs(data.logs);
      setTotal(data.total);
    } catch (err) {
      if (currentRequest !== requestId.current) return;
      setError(err instanceof ApiError ? err.message : "Impossible de charger le journal d'audit.");
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [debouncedAction]);

  useEffect(() => {
    void load();
  }, [load]);

  const failedCount = logs.filter((log) => log.action.endsWith('_failed')).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Journal d'audit</h1>
          <p className="mt-1 text-sm text-slate-400">
            {total} événement{total > 1 ? 's' : ''} enregistré{total > 1 ? 's' : ''} ·{' '}
            {failedCount} échec{failedCount > 1 ? 's' : ''} de connexion affiché
            {failedCount > 1 ? 's' : ''} (200 derniers maximum)
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="btn-secondary w-full sm:w-auto">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 px-4 py-3 text-xs leading-relaxed text-sky-200">
        <strong className="font-semibold">Traçabilité :</strong> chaque connexion, échec
        d'authentification et action sensible sur les tâches ou les comptes est consigné avec
        l'acteur, l'adresse IP, l'horodatage et le détail de l'opération. Aucun mot de passe ni
        jeton n'est jamais journalisé.
      </div>

      <div className="card p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              className="input pl-9"
              placeholder="Filtrer par préfixe d'action (ex. : auth., task., user.)…"
              value={action}
              onChange={(event) => setAction(event.target.value)}
              aria-label="Filtrer les actions"
            />
          </div>
          <select
            className="input"
            value={actionFilters.some((item) => item.value === action) ? action : ''}
            onChange={(event) => setAction(event.target.value)}
            aria-label="Catégorie d'actions"
          >
            {actionFilters.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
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

      <div className="card overflow-hidden">
        {loading && logs.length === 0 ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="h-12 animate-pulse rounded-xl bg-slate-800/50" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800/70 text-slate-400">
              <ScrollText className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-white">Aucun événement</h2>
            <p className="mt-2 text-sm text-slate-400">
              {debouncedAction
                ? 'Aucun événement ne correspond à ce filtre.'
                : 'Les événements d’audit apparaîtront ici dès la première action.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/50 text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3 font-semibold">Horodatage</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Acteur</th>
                  <th className="px-4 py-3 font-semibold">Ressource</th>
                  <th className="px-4 py-3 font-semibold">Détails</th>
                  <th className="px-5 py-3 font-semibold">Adresse IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {logs.map((log) => (
                  <tr key={log.id} className="align-top transition hover:bg-slate-800/25">
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-400">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`badge whitespace-nowrap normal-case tracking-normal ${actionStyle(log.action)}`}
                      >
                        {actionLabel(log.action)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-300">
                      {log.actorEmail || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-400">
                      {log.resource}
                      {log.resourceId ? `#${log.resourceId}` : ''}
                    </td>
                    <td className="max-w-[260px] px-4 py-3.5 font-mono text-[11px] leading-relaxed text-slate-500">
                      <span className="line-clamp-2 break-all" title={summarizeDetails(log.details)}>
                        {summarizeDetails(log.details)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-500">
                      {log.ipAddress || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
