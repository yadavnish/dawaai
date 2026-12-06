import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Cart({ version, onChange }) {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);

  useEffect(() => { api.cart().then((r) => setItems(r.items)); }, [version]);
  useEffect(() => {
    if (!q.trim()) return setResults([]);
    const t = setTimeout(() => api.searchMedicines(q).then((r) => setResults(r.results)), 250);
    return () => clearTimeout(t);
  }, [q]);

  const run = async (p) => { const r = await p; setItems(r.items); onChange(); };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="panel">
        <h2 className="text-2xl font-bold">Medicine cart</h2>
        {items.length === 0 ? <p className="mt-2">Your cart is empty. Add medicines from a prescription or search below.</p> : (
          <ul className="mt-3 divide-y divide-line">
            {items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="text-xl font-bold">{i.name}{i.dosage && <span className="font-normal"> {i.dosage}</span>}</span>
                <span className="flex items-center gap-2">
                  <button className="btn-quiet" aria-label={`Fewer ${i.name}`} onClick={() => i.qty > 1 && run(api.setQty(i.id, i.qty - 1))}>−</button>
                  <span aria-live="polite" className="w-8 text-center font-bold">{i.qty}</span>
                  <button className="btn-quiet" aria-label={`More ${i.name}`} onClick={() => run(api.setQty(i.id, i.qty + 1))}>+</button>
                  <button className="btn-quiet" onClick={() => run(api.removeFromCart(i.id))}>Remove</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 rounded-lg bg-saffron/20 p-3 text-base">Online ordering is not connected to a pharmacy yet. Show this list at your chemist, and let them check it against your prescription.</p>
      </div>
      <div className="panel">
        <label htmlFor="ms" className="text-xl font-bold">Search for a medicine</label>
        <input id="ms" className="field mt-2" value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example: paracetamol" />
        <ul className="mt-2 divide-y divide-line">
          {results.map((m) => (
            <li key={m.name} className="flex items-center justify-between gap-3 py-3">
              <span><b>{m.name}</b> <span className="text-base">({m.form}) for {m.use}</span></span>
              <button className="btn-quiet" onClick={() => run(api.addToCart({ name: m.name }))}>Add</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
