import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import AuthPage from './components/AuthPage';
import Layout, { type Page } from './components/Layout';
import Dashboard from './pages/Dashboard';
import UsersPage from './pages/UsersPage';
import AuditPage from './pages/AuditPage';

function readHash(): Page {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash === 'users' || hash === 'audit' || hash === 'dashboard') return hash;
  return 'dashboard';
}

export default function App() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState<Page>(() => readHash());

  useEffect(() => {
    const onHashChange = () => setPage(readHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Un utilisateur simple ne peut pas ouvrir les pages d'administration.
  useEffect(() => {
    if (user && user.role !== 'admin' && page !== 'dashboard') {
      window.location.hash = '#/dashboard';
      setPage('dashboard');
    }
  }, [user, page]);

  const navigate = (next: Page) => {
    window.location.hash = `#/${next}`;
    setPage(next);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
          Vérification de la session…
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const safePage: Page = user.role === 'admin' ? page : 'dashboard';

  return (
    <Layout page={safePage} onNavigate={navigate}>
      {safePage === 'dashboard' && <Dashboard />}
      {safePage === 'users' && <UsersPage />}
      {safePage === 'audit' && <AuditPage />}
    </Layout>
  );
}
