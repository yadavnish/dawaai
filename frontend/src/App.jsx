import { useEffect, useState } from 'react';
import { api, hasToken, setToken } from './api.js';
import { LANGUAGES } from './languages.js';
import AuthScreen from './components/AuthScreen.jsx';
import Prescriptions from './components/Prescriptions.jsx';
import Chat from './components/Chat.jsx';
import Cart from './components/Cart.jsx';
import SosButton from './components/SosButton.jsx';

const TABS = [['rx', 'Prescriptions'], ['chat', 'Ask'], ['cart', 'Cart']];

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!hasToken());
  const [tab, setTab] = useState('rx');
  const [cartVersion, setCartVersion] = useState(0);

  useEffect(() => {
    if (hasToken()) api.me().then((r) => setUser(r.user)).catch(() => {}).finally(() => setReady(true));
    const out = () => setUser(null);
    window.addEventListener('dawaai-logout', out);
    return () => window.removeEventListener('dawaai-logout', out);
  }, []);

  if (!ready) return <p className="p-8">Loading…</p>;
  if (!user) return <AuthScreen onAuth={setUser} />;

  const changeLanguage = async (language) => setUser((await api.updateMe({ language })).user);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <p className="text-3xl font-bold text-teal"><span lang="hi">दवाई</span> <span className="text-ink">Dawaai</span></p>
        <nav aria-label="Main" className="flex gap-1">
          {TABS.map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? 'page' : undefined}
              className={`min-h-[48px] rounded-lg px-4 font-bold ${tab === k ? 'bg-teal text-white' : 'hover:bg-teal-soft'}`}>{label}</button>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="lang">Language</label>
          <select id="lang" className="field w-auto" value={user.language} onChange={(e) => changeLanguage(e.target.value)}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
          </select>
          <button className="btn-quiet" onClick={() => { setToken(null); setUser(null); }}>Log out</button>
        </div>
      </header>
      <main className="mt-6">
        {tab === 'rx' && <Prescriptions user={user} onCartChange={() => setCartVersion((v) => v + 1)} />}
        {tab === 'chat' && <Chat user={user} />}
        {tab === 'cart' && <Cart version={cartVersion} onChange={() => setCartVersion((v) => v + 1)} />}
      </main>
      <SosButton user={user} onUserChange={setUser} />
    </div>
  );
}
