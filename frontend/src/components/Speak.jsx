import { useState } from 'react';
import { api } from '../api.js';
import { langByCode } from '../languages.js';

// Tries the server voice (Indic TTS model) first, then falls back to the browser voice.
export default function Speak({ text, language, label = 'Listen' }) {
  const [busy, setBusy] = useState(false);
  async function play() {
    if (!text) return;
    setBusy(true);
    try {
      const url = await api.tts(text, language);
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch {
      if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = langByCode(language).speech;
        u.rate = 0.9;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className="btn-quiet" onClick={play} disabled={busy || !text} aria-label={`${label}: read aloud`}>
      <span aria-hidden>🔊</span> {busy ? 'Loading…' : label}
    </button>
  );
}
