import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  RefreshCw,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  Users as UsersIcon,
} from 'lucide-react';
import { api, ApiError } from '../api';
import type { User } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatDateTime, roleLabels } from '../lib/ui';
import ConfirmDialog from '../components/ConfirmDialog';

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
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
      const data = await api.users.list(debouncedSearch);
      if (currentRequest !== requestId.current) return;
      setUsers(data.users);
      setTotal(data.total);
    } catch (err) {
      if (currentRequest !== requestId.current) return;
      setError(err instanceof ApiError ? err.message : 'Impossible de charger les utilisateurs.');
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateUser = async (target: User, data: { role?: User['role']; isActive?: boolean }) => {
    setActionError('');
    setBusyId(target.id);
    try {
      await api.users.update(target.id, data);
      await load();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'La modification a échoué.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setActionError('');
    setDeleteLoading(true);
    try {
      await api.users.remove(deleting.id);
      setDeleting(null);
      await load();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'La suppression a échoué.');
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const activeCount = users.filter((user) => user.isActive).length;
  const adminCount = users.filter((user) => user.role === 'admin').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Utilisateurs</h1>
          <p className="mt-1 text-sm text-slate-400">
            {total} compte{total > 1 ? 's' : ''} au total · {activeCount} actif
            {activeCount > 1 ? 's' : ''} affiché{activeCount > 1 ? 's' : ''} · {adminCount}{' '}
            administrateur{adminCount > 1 ? 's' : ''}
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="btn-secondary w-full sm:w-auto">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      <div className="rounded-2xl border border-violet-500/25 bg-violet-500/10 px-4 py-3 text-xs leading-relaxed text-violet-200">
        <strong className="font-semibold">RBAC :</strong> cette console est réservée aux
        administrateurs. Toute modification est journalisée. Vous ne pouvez ni vous rétrograder,
        ni désactiver, ni supprimer votre propre compte ; le dernier administrateur actif est
        protégé.
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            className="input pl-9"
            placeholder="Rechercher par nom ou adresse e-mail…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Rechercher un utilisateur"
          />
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

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{actionError}</span>
          <button type="button" className="font-semibold underline" onClick={() => setActionError('')}>
            Fermer
          </button>
        </div>
      )}

      <div className="card overflow-hidden">
        {loading && users.length === 0 ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((index) => (
              <div key={index} className="h-14 animate-pulse rounded-xl bg-slate-800/50" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800/70 text-slate-400">
              <UsersIcon className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-white">Aucun utilisateur trouvé</h2>
            <p className="mt-2 text-sm text-slate-400">
              {debouncedSearch
                ? 'Aucun compte ne correspond à cette recherche.'
                : 'Les comptes créés apparaîtront ici.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/50 text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3 font-semibold">Utilisateur</th>
                  <th className="px-4 py-3 font-semibold">Rôle</th>
                  <th className="px-4 py-3 font-semibold">Statut</th>
                  <th className="px-4 py-3 font-semibold">Dernière connexion</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {users.map((target) => {
                  const isSelf = target.id === currentUser?.id;
                  const busy = busyId === target.id;
                  return (
                    <tr key={target.id} className="transition hover:bg-slate-800/25">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-slate-300 ring-1 ring-slate-700">
                            {target.name
                              .split(' ')
                              .filter(Boolean)
                              .slice(0, 2)
                              .map((part) => part[0]?.toUpperCase())
                              .join('')}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-100">
                              {target.name}
                              {isSelf && (
                                <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                                  Vous
                                </span>
                              )}
                            </p>
                            <p className="truncate text-xs text-slate-500">{target.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`badge ${
                            target.role === 'admin'
                              ? 'bg-violet-500/15 text-violet-300'
                              : 'bg-slate-500/15 text-slate-300'
                          }`}
                        >
                          {roleLabels[target.role]}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`badge ${
                            target.isActive
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {target.isActive ? 'Actif' : 'Désactivé'}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-400">
                        {formatDateTime(target.lastLoginAt)}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isSelf || busy}
                            onClick={() =>
                              void updateUser(target, {
                                role: target.role === 'admin' ? 'user' : 'admin',
                              })
                            }
                            className="btn-ghost px-2.5 py-1.5 text-xs"
                            title={
                              isSelf
                                ? 'Impossible de modifier votre propre rôle'
                                : target.role === 'admin'
                                  ? 'Rétrograder en utilisateur'
                                  : 'Promouvoir administrateur'
                            }
                          >
                            {target.role === 'admin' ? (
                              <>
                                <ShieldOff className="h-3.5 w-3.5" /> Rétrograder
                              </>
                            ) : (
                              <>
                                <Shield className="h-3.5 w-3.5" /> Promouvoir
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isSelf || busy}
                            onClick={() =>
                              void updateUser(target, { isActive: !target.isActive })
                            }
                            className={`btn-ghost px-2.5 py-1.5 text-xs ${
                              target.isActive
                                ? 'text-amber-300 hover:bg-amber-500/10'
                                : 'text-emerald-300 hover:bg-emerald-500/10'
                            }`}
                            title={
                              isSelf
                                ? 'Impossible de désactiver votre propre compte'
                                : target.isActive
                                  ? 'Désactiver le compte'
                                  : 'Réactiver le compte'
                            }
                          >
                            {target.isActive ? 'Désactiver' : 'Réactiver'}
                          </button>
                          <button
                            type="button"
                            disabled={isSelf || busy}
                            onClick={() => setDeleting(target)}
                            className="btn-ghost px-2 py-1.5 text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
                            aria-label={`Supprimer le compte de ${target.name}`}
                            title={
                              isSelf
                                ? 'Impossible de supprimer votre propre compte'
                                : 'Supprimer le compte'
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Supprimer ce compte ?"
        message={`Le compte de ${deleting?.name ?? ''} (${deleting?.email ?? ''}) sera supprimé, ainsi que toutes ses tâches personnelles. Cette action est irréversible.`}
        confirmLabel="Supprimer le compte"
        loading={deleteLoading}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
