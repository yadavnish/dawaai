import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { langByCode } from '../languages.js';
import Speak from './Speak.jsx';

export default function PrescriptionView({ rx, user, onUpdate, onDelete, onCartChange }) {
  const [img, setImg] = useState(null);
  const [text, setText] = useState(rx.text);
  const [tr, setTr] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const lang = langByCode(user.language);
  const dirty = text !== rx.text;

  useEffect(() => { let u; api.prescriptionImage(rx.id).then((x) => { u = x; setImg(x); }).catch(() => {}); return () => u && URL.revokeObjectURL(u); }, [rx.id]);

  async function save() {
    setBusy('save');
    try { const { prescription } = await api.savePrescriptionText(rx.id, text); onUpdate(prescription); setTr(null); setMsg('Saved. Medicines were checked again.'); }
    catch (e) { setMsg(e.message); } finally { setBusy(''); }
  }

  async function translate() {
    setBusy('tr'); setMsg('');
    try {
      const sched = rx.medicines.map((m) => m.schedule || '');
      const lines = rx.text.split('\n').filter(Boolean);
      const res = await api.translate([...sched, ...lines], user.language);
      if (res.engine === 'fallback') setMsg(res.warning);
      setTr({ schedules: res.translations.slice(0, sched.length), lines: res.translations.slice(sched.length) });
    } catch (e) { setMsg(e.message); } finally { setBusy(''); }
  }

  async function add(m) {
    try { await api.addToCart({ name: m.name, dosage: m.dosage, prescriptionId: rx.id }); onCartChange(); setMsg(`${m.name} added to your cart.`); }
    catch (e) { setMsg(e.message); }
  }

  const readout = tr ? [...tr.schedules.filter(Boolean), ...tr.lines].join('. ') : rx.medicines.map((m) => `${m.name}. ${m.schedule || ''}`).join(' ');

  return (
    <div className="space-y-5">
      <div className="panel">
        <h2 className="text-2xl font-bold">Medicines found</h2>
        <p className="mt-1 text-base">Check each one against your paper prescription before you rely on it.</p>
        {rx.medicines.length === 0 && <p className="mt-3 font-bold">No medicines were recognised. Fix the text below if the photo was read wrongly.</p>}
        <ul className="mt-4 space-y-3">
          {rx.medicines.map((m, i) => (
            <li key={m.name} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-teal-soft p-4">
              <div>
                <p className="text-xl font-bold">{m.name}{m.dosage && <span className="font-normal"> {m.dosage}</span>}</p>
                {m.use && <p>Used for {m.use}.</p>}
                <p>{tr?.schedules[i] || m.schedule || 'No schedule found. Ask your doctor or pharmacist.'}</p>
                {!m.inCatalog && <p className="text-base font-bold text-alert">Not in our list. Check the spelling.</p>}
              </div>
              <button className="btn-quiet" onClick={() => add(m)}>Add to cart</button>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-3">
          {user.language !== 'eng_Latn' && <button className="btn-primary" onClick={translate} disabled={busy === 'tr'}>{busy === 'tr' ? 'Translating…' : `Show in ${lang.native}`}</button>}
          <Speak text={readout} language={tr ? user.language : 'eng_Latn'} />
        </div>
        {msg && <p role="status" className="mt-3 font-bold">{msg}</p>}
      </div>

      {tr && (
        <div className="panel" lang={lang.speech.slice(0, 2)}>
          <h2 className="text-xl font-bold">Prescription in {lang.native}</h2>
          <p className="mt-2 whitespace-pre-line">{tr.lines.join('\n')}</p>
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <div className="panel">
          <h2 className="text-xl font-bold">Text we read</h2>
          {rx.warning && <p className="mt-1 text-base">{rx.warning}</p>}
          <label className="sr-only" htmlFor="ocr-text">Extracted prescription text</label>
          <textarea id="ocr-text" className="field mt-2 min-h-[220px] font-mono text-base" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="mt-3 flex gap-3">
            <button className="btn-primary" disabled={!dirty || busy === 'save'} onClick={save}>Save corrections</button>
            <button className="btn-quiet" onClick={() => confirm('Delete this prescription?') && api.deletePrescription(rx.id).then(() => onDelete(rx.id))}>Delete</button>
          </div>
        </div>
        <div className="panel">
          <h2 className="text-xl font-bold">Your photo</h2>
          {img ? <img src={img} alt="Uploaded prescription" className="mt-2 max-h-[420px] w-full rounded-lg object-contain" /> : <p className="mt-2">Loading photo…</p>}
        </div>
      </div>
    </div>
  );
}
