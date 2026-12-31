import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../api';

type Mode = 'login' | 'register';

const demoAccounts = [
  { role: 'Administrateur', email: 'admin@securetask.local', password: 'Admin@12345!' },
  { role: 'Utilisateur', email: 'demo@securetask.local', password: 'Demo@12345!' },
];

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
    setFieldErrors({});
  };

  const fillDemo = (account: (typeof demoAccounts)[number]) => {
    setMode('login');
    setEmail(account.email);
    setPassword(account.password);
    setError('');
    setFieldErrors({});
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.details.length > 0) {
          const mapped: Record<string, string> = {};
          for (const detail of err.details) {
            if (!mapped[detail.field]) mapped[detail.field] = detail.message;
          }
          setFieldErrors(mapped);
        }
        setError(err.message);
      } else {
        setError('Une erreur inattendue est survenue.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputError = (field: string) =>
    fieldErrors[field] ? (
      <p className="mt-1.5 text-xs text-rose-300">{fieldErrors[field]}</p>
    ) : null;

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="grid w-full max-w-5xl gap-8 lg:grid-cols-[1.05fr_1fr] lg:items-center">
        {/* Présentation */}
        <section className="hidden lg:block">
          <div className="mb-6 inline-flex items-center gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-2 text-sm font-semibold text-emerald-200">
            <ShieldCheck className="h-4 w-4" />
            Projet académique · Développement &amp; SecOps
          </div>
          <h1 className="text-4xl font-black leading-tight tracking-tight text-white">
            SecureTask
            <span className="block bg-gradient-to-r from-emerald-300 via-teal-200 to-sky-300 bg-clip-text text-transparent">
              Gérez vos tâches en toute sécurité.
            </span>
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-400">
            Application Full-Stack de gestion de tâches avec authentification
            JWT en cookie HttpOnly, contrôle d'accès par rôles, validation
            stricte des données et journalisation d'audit.
          </p>

          <ul className="mt-8 space-y-3.5 text-sm text-slate-300">
            {[
              'Authentification robuste : bcrypt, JWT HS256, cookie SameSite=Strict',
              'RBAC : espace utilisateur et console d’administration',
              'En-têtes de sécurité (Helmet, CSP), limitation de débit et validation zod',
              'Journal d’audit horodaté des connexions et actions sensibles',
              'Déploiement conteneurisé : Docker Compose, nginx, pare-feu pfSense',
            ].map((feature) => (
              <li key={feature} className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap gap-2">
            {['React 19', 'Express', 'SQLite', 'Docker', 'pfSense', 'JWT'].map((tech) => (
              <span
                key={tech}
                className="rounded-full border border-slate-700/80 bg-slate-900/60 px-3 py-1 text-xs font-medium text-slate-300"
              >
                {tech}
              </span>
            ))}
          </div>
        </section>

        {/* Formulaire */}
        <section className="card mx-auto w-full max-w-md animate-fade-up p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-lg font-bold text-white">SecureTask</p>
              <p className="text-xs text-slate-500">Gestion de tâches sécurisée</p>
            </div>
          </div>

          <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-950/60 p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                mode === 'login'
                  ? 'bg-emerald-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                mode === 'register'
                  ? 'bg-emerald-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Créer un compte
            </button>
          </div>

          <h2 className="text-xl font-bold text-white">
            {mode === 'login' ? 'Bon retour parmi nous' : 'Rejoindre SecureTask'}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {mode === 'login'
              ? 'Connectez-vous pour accéder à votre espace de travail.'
              : 'Créez votre compte utilisateur en quelques secondes.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {mode === 'register' && (
              <div>
                <label htmlFor="name" className="label">
                  Nom complet
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="name"
                    className="input pl-9"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Marouane Hajjouj"
                    autoComplete="name"
                    required
                  />
                </div>
                {inputError('name')}
              </div>
            )}

            <div>
              <label htmlFor="email" className="label">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="email"
                  type="email"
                  className="input pl-9"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="vous@exemple.com"
                  autoComplete="email"
                  required
                />
              </div>
              {inputError('email')}
            </div>

            <div>
              <label htmlFor="password" className="label">
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input pl-9 pr-10"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === 'register' ? 'Ex. : Str0ng!Passw0rd' : '••••••••••'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {inputError('password')}
              {mode === 'register' && !fieldErrors.password && (
                <p className="mt-1.5 text-xs text-slate-500">
                  10 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.
                </p>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-300"
              >
                {error}
              </p>
            )}

            <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
              {submitting
                ? 'Veuillez patienter…'
                : mode === 'login'
                  ? 'Se connecter'
                  : 'Créer mon compte'}
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Comptes de démonstration (après npm run seed)
              </p>
              <div className="space-y-2">
                {demoAccounts.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => fillDemo(account)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-left text-xs transition hover:border-emerald-400/40 hover:bg-slate-800/70"
                  >
                    <span>
                      <span className="block font-semibold text-slate-200">{account.role}</span>
                      <span className="text-slate-500">{account.email}</span>
                    </span>
                    <span className="font-mono text-[11px] text-emerald-300">Pré-remplir</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
