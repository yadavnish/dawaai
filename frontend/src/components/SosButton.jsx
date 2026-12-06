import { useState } from 'react';
import { api } from '../api.js';

export default function SosButton({ user, onUserChange }) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState(null);
  const [contact, setContact] = useState(user.emergencyContact || '');
  const [pos, setPos] = useState(null);

  async function trigger() {
    setOpen(true);
    const p = await new Promise((r) => navigator.geolocation ? navigator.geolocation.getCurrentPosition((x) => r({ lat: x.coords.latitude, lng: x.coords.longitude }), () => r(null), { timeout: 5000 }) : r(null));
    setPos(p);
    api.sos(p || {}).then(setInfo).catch(() => setInfo({ numbers: [{ label: 'National emergency', number: '112' }, { label: 'Ambulance', number: '108' }] }));
  }

  const link = pos ? `https://maps.google.com/?q=${pos.lat},${pos.lng}` : '';
  const sms = user.emergencyContact ? `sms:${user.emergencyContact}?body=${encodeURIComponent(`I need help. ${link}`)}` : null;

  async function saveContact() {
    const { user: u } = await api.updateMe({ emergencyContact: contact });
    onUserChange(u);
  }

  return (
    <>
      <button className="btn-danger fixed bottom-5 right-5 z-20 h-16 w-16 rounded-full text-xl shadow-lg" onClick={trigger} aria-label="SOS emergency help">SOS</button>
      {open && (
        <div role="dialog" aria-modal="true" aria-labelledby="sos-title" className="fixed inset-0 z-30 grid place-items-center bg-ink/70 p-4">
          <div className="panel w-full max-w-md space-y-3">
            <h2 id="sos-title" className="text-2xl font-bold text-alert">Get help now</h2>
            {(info?.numbers ?? [{ label: 'National emergency', number: '112' }, { label: 'Ambulance', number: '108' }]).map((n) => (
              <a key={n.number} href={`tel:${n.number}`} className="btn-danger w-full text-xl">Call {n.number} · {n.label}</a>
            ))}
            {sms && <a href={sms} className="btn-primary w-full">Text my location to my contact</a>}
            <p className="text-base">{pos ? 'Your location was found and is included in the text.' : 'Location is not available. Say where you are when you call.'}</p>
            <label className="block text-base">Emergency contact number
              <span className="mt-1 flex gap-2"><input className="field" inputMode="tel" value={contact} onChange={(e) => setContact(e.target.value)} /><button className="btn-quiet" onClick={saveContact}>Save</button></span>
            </label>
            <button className="btn-quiet w-full" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </>
  );
}
