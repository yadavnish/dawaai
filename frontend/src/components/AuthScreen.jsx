import { useState } from 'react';
import { api, setToken } from '../api.js';
import { LANGUAGES } from '../languages.js';

export default function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', language: 'eng_Latn' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { token, user } = mode === 'login' ? await api.login(form) : await api.signup(form);
      setToken(token);
      onAuth(user);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-5xl items-center gap-10 px-6 py-10 md:grid-cols-2">
      <section>
        <p className="text-6xl font-bold text-teal" lang="hi">दवाई</p>
        <h1 className="mt-2 text-4xl font-bold">Dawaai</h1>
        <p className="mt-4 max-w-md text-xl">Understand your prescription in your own language. Read it, hear it, ask about it.</p>
      </section>
      <form onSubmit={submit} className="panel space-y-4" aria-labelledby="auth-title">
        <h2 id="auth-title" className="text-2xl font-bold">{mode === 'login' ? 'Log in' : 'Create your account'}</h2>
        {mode === 'signup' && (
          <label className="block">Name<input className="field" required value={form.name} onChange={set('name')} autoComplete="name" /></label>
        )}
        <label className="block">Email<input className="field" type="email" required value={form.email} onChange={set('email')} autoComplete="email" /></label>
        <label className="block">Password{mode === 'signup' && <span className="text-sm"> (at least 8 characters)</span>}
          <input className="field" type="password" required minLength={mode === 'signup' ? 8 : undefined} value={form.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        </label>
        {mode === 'signup' && (
          <label className="block">Your language
            <select className="field" value={form.language} onChange={set('language')}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native} ({l.name})</option>)}
            </select>
          </label>
        )}
        {error && <p role="alert" className="font-bold text-alert">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
        <button type="button" className="w-full font-bold text-teal-dark underline" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}>
          {mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}
        </button>
      </form>
    </main>
  );
}
