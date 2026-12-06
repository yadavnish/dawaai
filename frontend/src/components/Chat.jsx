import { useRef, useState } from 'react';
import { api } from '../api.js';
import { langByCode } from '../languages.js';
import Speak from './Speak.jsx';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export default function Chat({ user }) {
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef();
  const lang = langByCode(user.language);

  async function send(message = text) {
    if (!message.trim() || busy) return;
    setMsgs((m) => [...m, { role: 'user', text: message }]);
    setText(''); setBusy(true);
    try {
      const r = await api.chat(message, user.language);
      setMsgs((m) => [...m, { role: 'bot', text: r.answer, note: r.disclaimer }]);
    } catch (e) { setMsgs((m) => [...m, { role: 'error', text: e.message }]); } finally { setBusy(false); }
  }

  function mic() {
    if (listening) return rec.current?.stop();
    const r = new SR();
    r.lang = lang.speech;
    r.onresult = (e) => { setListening(false); send(e.results[0][0].transcript); };
    r.onerror = r.onend = () => setListening(false);
    rec.current = r; r.start(); setListening(true);
  }

  return (
    <div className="panel mx-auto max-w-3xl">
      <h2 className="text-2xl font-bold">Ask about your health</h2>
      <p className="mt-1 text-base">Answers are general information, not a diagnosis. In an emergency use the red SOS button.</p>
      <div className="mt-4 min-h-[260px] space-y-3" aria-live="polite">
        {msgs.length === 0 && <p>Try: “What does BD mean on a prescription?” or “What is blood pressure?”</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`max-w-[90%] rounded-xl p-4 ${m.role === 'user' ? 'ml-auto bg-teal text-white' : m.role === 'error' ? 'bg-red-50 font-bold text-alert' : 'bg-teal-soft'}`}>
            <p className="whitespace-pre-line">{m.text}</p>
            {m.role === 'bot' && <div className="mt-3"><Speak text={m.text} language={user.language} /></div>}
          </div>
        ))}
        {busy && <p>Thinking…</p>}
      </div>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label className="sr-only" htmlFor="q">Your question</label>
        <input id="q" className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Ask in ${lang.name}`} />
        {SR && <button type="button" className="btn-quiet" onClick={mic} aria-pressed={listening} aria-label="Speak your question">{listening ? '⏹' : '🎤'}</button>}
        <button className="btn-primary" disabled={busy}>Send</button>
      </form>
    </div>
  );
}
