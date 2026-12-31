import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export type Page = 'dashboard' | 'users' | 'audit';

interface LayoutProps {
  page: Page;
  onNavigate: (page: Page) => void;
  children: ReactNode;
}

const navItems: Array<{
  id: Page;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}> = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'users', label: 'Utilisateurs', icon: Users, adminOnly: true },
  { id: 'audit', label: "Journal d'audit", icon: ScrollText, adminOnly: true },
];

export default function Layout({ page, onNavigate, children }: LayoutProps) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const visibleNav = navItems.filter((item) => !item.adminOnly || user.role === 'admin');

  const handleNavigate = (target: Page) => {
    onNavigate(target);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <p className="text-base font-bold tracking-tight text-white">SecureTask</p>
          <p className="text-[11px] font-medium uppercase tracking-widest text-slate-500">
            Espace sécurisé
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3" aria-label="Navigation principale">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-400/25'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-4">
        <div className="mb-3 rounded-xl bg-slate-950/60 p-3">
          <p className="truncate text-sm font-semibold text-slate-100">{user.name}</p>
          <p className="truncate text-xs text-slate-500">{user.email}</p>
          <span
            className={`badge mt-2 ${
              user.role === 'admin'
                ? 'bg-violet-500/15 text-violet-300'
                : 'bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {user.role === 'admin' ? 'Administrateur' : 'Utilisateur'}
          </span>
        </div>
        <button type="button" onClick={() => void logout()} className="btn-secondary w-full">
          <LogOut className="h-4 w-4" />
          Se déconnecter
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Sidebar bureau */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-800/80 bg-slate-950/70 backdrop-blur-xl lg:block">
        {sidebarContent}
      </aside>

      {/* Drawer mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Fermer le menu"
            className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative h-full w-72 max-w-[85vw] border-r border-slate-800 bg-slate-950 shadow-2xl">
            <button
              type="button"
              aria-label="Fermer le menu"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-800/70 bg-[#070d1a]/85 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="btn-ghost px-2.5 py-2 lg:hidden"
              aria-label="Ouvrir le menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-sm font-semibold text-slate-100">
                {visibleNav.find((item) => item.id === page)?.label}
              </p>
              <p className="hidden text-xs text-slate-500 sm:block">
                Session chiffrée · cookie HttpOnly · journal d'audit actif
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Connecté
            </span>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>

        <footer className="border-t border-slate-800/60 px-4 py-4 text-center text-xs text-slate-600 sm:px-6 lg:px-8">
          SecureTask · Projet académique Full-Stack &amp; Sécurité · React + Express + SQLite + Docker
        </footer>
      </div>
    </div>
  );
}
