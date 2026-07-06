import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CalendarCheck, KanbanSquare, Users, Building2, BarChart3, Settings as SettingsIcon, Upload, LogOut, Lock, Layers } from 'lucide-react';
import { api } from './api';
import { Button } from './components/ui.jsx';
import Today from './pages/Today.jsx';
import Board from './pages/Board.jsx';
import Contacts from './pages/Contacts.jsx';
import ContactDetail from './pages/ContactDetail.jsx';
import Companies from './pages/Companies.jsx';
import CompanyDetail from './pages/CompanyDetail.jsx';
import DealDetail from './pages/DealDetail.jsx';
import ImportWizard from './pages/Import.jsx';
import Reports from './pages/Reports.jsx';
import SettingsPage from './pages/Settings.jsx';

const TABS = [
  { id: 'today', label: 'Today', icon: CalendarCheck },
  { id: 'board', label: 'Board', icon: KanbanSquare },
  { id: 'contacts', label: 'Contacts', icon: Users },
  { id: 'companies', label: 'Companies', icon: Building2 },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'import', label: 'Import', icon: Upload },
  { id: 'settings', label: 'Settings', icon: SettingsIcon }
];

function Login({ onDone }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api.login(pw);
      onDone();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <motion.form
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={submit}
        className="w-full max-w-sm bg-zinc-900/70 border border-zinc-800 rounded-2xl p-8"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-violet-600 flex items-center justify-center">
            <Layers size={20} />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight">Dealstack</h1>
            <p className="text-xs text-zinc-500">Your pipeline. Your server. Paid once.</p>
          </div>
        </div>
        <label>Admin password</label>
        <div className="relative">
          <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            className="pl-9"
            placeholder="••••••••"
            autoFocus
          />
        </div>
        {err && <p className="text-red-400 text-sm mt-2">{err}</p>}
        <Button className="w-full mt-4" disabled={busy || !pw}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        <p className="text-xs text-zinc-600 mt-4">
          Default password is <code>admin</code> — change it via ADMIN_PASSWORD in .env
        </p>
      </motion.form>
    </div>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(null);
  const [route, setRoute] = useState({ name: 'today' });

  useEffect(() => {
    api.me().then((r) => setAuthed(r.authed)).catch(() => setAuthed(false));
  }, []);

  function nav(name, params = {}) {
    setRoute({ name, ...params });
  }

  if (authed === null) return <div className="min-h-screen flex items-center justify-center text-zinc-500">Loading…</div>;
  if (!authed) return <Login onDone={() => setAuthed(true)} />;

  const activeTab = TABS.find((t) => t.id === route.name) ? route.name : route.name === 'contact' ? 'contacts' : route.name === 'company' ? 'companies' : route.name === 'deal' ? 'board' : route.name;

  return (
    <div className="min-h-screen max-w-6xl mx-auto px-4 py-6">
      <header className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => nav('today')}>
          <div className="w-9 h-9 rounded-xl bg-violet-600 flex items-center justify-center">
            <Layers size={18} />
          </div>
          <h1 className="font-bold text-lg">Dealstack</h1>
        </div>
        <button
          onClick={() => api.logout().then(() => setAuthed(false))}
          className="flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white px-3 py-2 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <LogOut size={14} /> Sign out
        </button>
      </header>

      <nav className="flex gap-1 mb-6 bg-zinc-900/70 border border-zinc-800 rounded-xl p-1 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => nav(t.id)}
            className={`relative flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === t.id ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {activeTab === t.id && (
              <motion.span layoutId="tab-bg" className="absolute inset-0 bg-violet-600/90 rounded-lg" transition={{ type: 'spring', duration: 0.4 }} />
            )}
            <t.icon size={15} className="relative z-10" />
            <span className="relative z-10">{t.label}</span>
          </button>
        ))}
      </nav>

      <AnimatePresence mode="wait">
        <motion.div key={route.name + (route.id || '')} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }}>
          {route.name === 'today' && <Today nav={nav} />}
          {route.name === 'board' && <Board nav={nav} />}
          {route.name === 'contacts' && <Contacts nav={nav} />}
          {route.name === 'contact' && <ContactDetail id={route.id} nav={nav} />}
          {route.name === 'companies' && <Companies nav={nav} />}
          {route.name === 'company' && <CompanyDetail id={route.id} nav={nav} />}
          {route.name === 'deal' && <DealDetail id={route.id} nav={nav} />}
          {route.name === 'import' && <ImportWizard nav={nav} />}
          {route.name === 'reports' && <Reports nav={nav} />}
          {route.name === 'settings' && <SettingsPage nav={nav} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
