import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const catalog = JSON.parse(fs.readFileSync(path.join(here, '..', 'data', 'catalog.json'), 'utf8'));

export function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

const similarity = (a, b) => 1 - levenshtein(a, b) / Math.max(a.length, b.length, 1);

function matchCatalog(word) {
  const w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (w.length < 3) return null;
  let best = null;
  for (const m of catalog) {
    for (const n of [m.name.toLowerCase().replace(/\s/g, ''), ...m.aliases]) {
      const s = similarity(w, n);
      if (s >= 0.82 && (!best || s > best.score)) best = { med: m, score: s };
    }
  }
  return best;
}

const FREQ = [
  [/\b(\d)\s*-\s*(\d)\s*-\s*(\d)(?:\s*-\s*(\d))?\b/, (m) => {
    const parts = [m[1], m[2], m[3]];
    const names = ['morning', 'afternoon', 'night'];
    const t = parts.map((p, i) => (p !== '0' ? `${p} in the ${names[i]}` : null)).filter(Boolean);
    return t.length ? `Take ${t.join(', ')}.` : null;
  }],
  [/\b(od|once daily|once a day)\b/i, () => 'Take once a day.'],
  [/\b(bd|bid|twice daily|twice a day)\b/i, () => 'Take twice a day.'],
  [/\b(tds|tid|thrice daily)\b/i, () => 'Take three times a day.'],
  [/\b(qid)\b/i, () => 'Take four times a day.'],
  [/\b(sos|prn)\b/i, () => 'Take only if needed.'],
  [/\b(hs|at bedtime)\b/i, () => 'Take at bedtime.']
];
const TIMING = [[/\b(ac|before (food|meals?))\b/i, 'Before food.'], [/\b(pc|after (food|meals?))\b/i, 'After food.']];

export function extractMedicines(text) {
  const found = new Map();
  for (const line of text.split('\n')) {
    const prefixed = line.match(/^\s*(?:\d+[.)]\s*)?(tab|tablet|cap|capsule|syp|syrup|inj|injection|oint|drops?)\b\.?\s*(.+)$/i);
    const words = (prefixed ? prefixed[2] : line).split(/\s+/).slice(0, prefixed ? 3 : 12);
    let hit = null;
    for (const w of words) {
      const m = matchCatalog(w);
      if (m && (!hit || m.score > hit.score)) hit = m;
    }
    const name = hit ? hit.med.name : prefixed ? words[0]?.replace(/[^A-Za-z0-9-]/g, '') : null;
    if (!name || name.length < 3) continue;
    const dosage = line.match(/\b\d+(?:\.\d+)?\s?(mg|mcg|ml|g|iu)\b/i)?.[0] ?? null;
    let schedule = null;
    for (const [re, fn] of FREQ) { const m = line.match(re); if (m && (schedule = fn(m))) break; }
    const timing = TIMING.find(([re]) => re.test(line))?.[1];
    if (timing) schedule = [schedule, timing].filter(Boolean).join(' ');
    const key = name.toLowerCase();
    if (!found.has(key))
      found.set(key, { name, inCatalog: !!hit, use: hit?.med.use ?? null, dosage, schedule, sourceLine: line.trim() });
  }
  return [...found.values()];
}

export function searchCatalog(q) {
  const s = q.toLowerCase().trim();
  if (!s) return [];
  return catalog
    .filter((m) => m.name.toLowerCase().includes(s) || m.aliases.some((a) => a.includes(s)))
    .slice(0, 10);
}
