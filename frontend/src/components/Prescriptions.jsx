import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import PrescriptionView from './PrescriptionView.jsx';

export default function Prescriptions({ user, onCartChange }) {
  const [list, setList] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef();

  useEffect(() => { api.prescriptions().then((r) => setList(r.prescriptions)).catch((e) => setError(e.message)); }, []);

  async function upload(file) {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const { prescription } = await api.uploadPrescription(file);
      setList((l) => [prescription, ...l]);
      setSelected(prescription.id);
    } catch (e) { setError(e.message); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  }

  const current = list.find((p) => p.id === selected);
  const update = (p) => setList((l) => l.map((x) => (x.id === p.id ? p : x)));
  const remove = (id) => { setList((l) => l.filter((x) => x.id !== id)); setSelected(null); };

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <aside className="space-y-4">
        <div className="panel">
          <h2 className="text-xl font-bold">Add a prescription</h2>
          <p className="mt-1 text-base">Take a clear, well lit photo. Keep the page flat.</p>
          <input ref={input} id="rx-file" type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => upload(e.target.files[0])} />
          <label htmlFor="rx-file" className={`btn-primary mt-3 w-full cursor-pointer ${busy ? 'opacity-50' : ''}`}>{busy ? 'Reading your prescription…' : 'Take or choose a photo'}</label>
          {error && <p role="alert" className="mt-3 font-bold text-alert">{error}</p>}
        </div>
        <div className="panel">
          <h2 className="text-xl font-bold">Your prescriptions</h2>
          {list.length === 0 ? <p className="mt-2">Nothing here yet. Add your first prescription above.</p> : (
            <ul className="mt-2 divide-y divide-line">
              {list.map((p) => (
                <li key={p.id}>
                  <button className={`w-full py-3 text-left ${p.id === selected ? 'font-bold text-teal-dark' : ''}`} onClick={() => setSelected(p.id)} aria-current={p.id === selected}>
                    {new Date(p.createdAt).toLocaleDateString()}<br />
                    <span className="text-base text-ink/70">{p.medicines.length} medicine{p.medicines.length === 1 ? '' : 's'} found</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
      <section>
        {current ? <PrescriptionView key={current.id} rx={current} user={user} onUpdate={update} onDelete={remove} onCartChange={onCartChange} />
          : <div className="panel"><p>Choose a prescription to read it in {user.language === 'eng_Latn' ? 'plain English' : 'your language'}.</p></div>}
      </section>
    </div>
  );
}
