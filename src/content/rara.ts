import { norm, editDistance, typoAllowance } from '../lib/norm';
import { seeded, shuffle } from '../lib/rand';
import { dayNumber, HOUR } from '../lib/time';

/** Palabra rara: cada tema tiene su lista de palabras con su rareza (1, 3, 6 o 10 puntos).
 *  Los temas están en src/content/rara/*.json. Cada palabra se escribe «forma|alias|alias=puntos». */
type RawTheme = { id: string; tema: string; w: string[] };
export type RaraWord = { main: string; forms: string[]; pts: number };
export type RaraTheme = { id: string; tema: string; words: RaraWord[]; index: Map<string, RaraWord> };

export const RARA_PER_DAY = 7;
export const RARA_SECONDS = 30;

const files = import.meta.glob<RawTheme[]>('./rara/*.json', { eager: true, import: 'default' });

function parse(t: RawTheme): RaraTheme {
  const words: RaraWord[] = [];
  const index = new Map<string, RaraWord>();
  for (const raw of t.w) {
    const eq = raw.lastIndexOf('=');
    const pts = Number(raw.slice(eq + 1));
    const forms = raw.slice(0, eq).split('|').map((f) => f.trim()).filter(Boolean);
    if (!forms.length || ![1, 3, 6, 10].includes(pts)) continue;
    const w: RaraWord = { main: forms[0], forms, pts };
    words.push(w);
    for (const f of forms) { const k = norm(f); if (k && !index.has(k)) index.set(k, w); }
  }
  return { id: t.id, tema: t.tema, words, index };
}

export const RARA_THEMES: RaraTheme[] = (() => {
  const seen = new Set<string>();
  const out: RaraTheme[] = [];
  for (const k of Object.keys(files).sort()) {
    for (const t of files[k] || []) {
      if (!t?.id || seen.has(t.id) || !Array.isArray(t.w)) continue;
      seen.add(t.id);
      const p = parse(t);
      if (p.words.length >= 20) out.push(p);
    }
  }
  return out;
})();

/** Los 7 temas del día: los mismos para todos. Se recorre una lista barajada, así que un tema tarda
 *  más de dos semanas en volver a salir. */
const order = shuffle(RARA_THEMES.map((_, i) => i), seeded('rara-orden'));
export function raraThemesFor(day: string): RaraTheme[] {
  if (!RARA_THEMES.length) return [];
  const n = dayNumber(Date.parse(day) + 12 * HOUR);
  const per = Math.min(RARA_PER_DAY, RARA_THEMES.length);
  return Array.from({ length: per }, (_, k) => RARA_THEMES[order[(n * per + k) % order.length]]);
}

export type RaraCheck =
  | { kind: 'ok'; word: RaraWord }
  | { kind: 'maybe'; word: RaraWord }
  | { kind: 'no' };

/** Comprueba lo escrito. Si no está pero se parece mucho a UNA sola palabra de la lista,
 *  propone esa (sin dar más pistas). Si se parece a varias o a ninguna: no está. */
export function checkRara(theme: RaraTheme, input: string): RaraCheck {
  const x = norm(input);
  if (!x) return { kind: 'no' };
  const exact = theme.index.get(x);
  if (exact) return { kind: 'ok', word: exact };
  const near = new Set<RaraWord>();
  for (const [k, w] of theme.index) {
    const allow = typoAllowance(k);
    if (allow && editDistance(x, k, allow) <= allow) near.add(w);
    if (near.size > 1) return { kind: 'no' };
  }
  const [only] = [...near];
  return only ? { kind: 'maybe', word: only } : { kind: 'no' };
}

export const rarityName = (pts: number) => (pts >= 10 ? 'muy rara' : pts >= 6 ? 'rara' : pts >= 3 ? 'normal' : 'común');
