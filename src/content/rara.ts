import { norm, editDistance, typoAllowance } from '../lib/norm';
import { seeded, shuffle } from '../lib/rand';
import { dayNumber, HOUR } from '../lib/time';
import { DIA_ESPECIAL } from './especial';

/** Palabra rara: cada tema tiene su lista de palabras con su rareza (1, 3, 6 o 10 puntos).
 *  Los temas están en src/content/rara/*.json. Cada palabra se escribe «forma|alias|alias=puntos». */
export type RawTheme = { id: string; tema: string; w: string[] };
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
  const esp = DIA_ESPECIAL[day];
  if (esp) return [...esp.raraNuevos.map(parse), ...RARA_THEMES.filter((t) => esp.raraFijos.includes(t.id))];
  const n = dayNumber(Date.parse(day) + 12 * HOUR);
  const per = Math.min(RARA_PER_DAY, RARA_THEMES.length);
  return Array.from({ length: per }, (_, k) => RARA_THEMES[order[(n * per + k) % order.length]]);
}

export type RaraCheck =
  | { kind: 'ok'; word: RaraWord }
  | { kind: 'maybe'; word: RaraWord }
  | { kind: 'no' };

/** Palabritas que da igual poner o no: «el tigre» = «tigre», «queso de cabra» = «queso cabra». */
const STOP = new Set('el la los las un una unos unas de del y e the'.split(' '));
/** Palabras genéricas que se pueden poner o quitar: «queso manchego» = «manchego», «Ebro» = «río Ebro». */
const GENERIC = new Set(
  ('queso rio mar oceano lago laguna isla islas monte pico sierra estadio puerto baile danza flor arbol pez '
    + 'perro raza salsa tarta zumo licor color nombre provincia ciudad pais museo san santa don dona rey reina papa '
    + 'principe princesa ingenieria grado carrera marca juego dios diosa planeta').split(' '),
);

const stem = (w: string) => {
  let x = w;
  if (x.length > 3) x = x.replace(/s$/, '');
  if (x.length > 3) x = x.replace(/e$/, '');
  return x.replace(/z$/, 'c');
};
/** Forma «suelta» de una palabra: sin artículos, en singular y todo junto. */
export const looseKey = (n: string) => {
  const all = n.split(' ');
  const kept = all.filter((w) => !STOP.has(w));
  return (kept.length ? kept : all).map(stem).join('');
};
/** La misma forma sin la palabra genérica del principio («queso», «río»…), si la lleva. */
const bareKey = (n: string) => {
  const kept = n.split(' ').filter((w) => !STOP.has(w));
  return kept.length > 1 && GENERIC.has(kept[0]) ? looseKey(kept.slice(1).join(' ')) : '';
};

/** Formas sueltas de un tema. Si una vale para dos palabras distintas, no cuenta (null). */
type LooseIndex = { loose: Map<string, RaraWord | null>; bare: Map<string, RaraWord | null> };
const looseCache = new WeakMap<RaraTheme, LooseIndex>();
function looseIndex(theme: RaraTheme): LooseIndex {
  const have = looseCache.get(theme);
  if (have) return have;
  const idx: LooseIndex = { loose: new Map(), bare: new Map() };
  const put = (m: Map<string, RaraWord | null>, k: string, w: RaraWord) => {
    if (k) m.set(k, m.has(k) && m.get(k) !== w ? null : w);
  };
  for (const [k, w] of theme.index) {
    put(idx.loose, looseKey(k), w);
    put(idx.bare, bareKey(k), w);
  }
  looseCache.set(theme, idx);
  return idx;
}

/** Comprueba lo escrito. Valen los plurales, los artículos y las palabras genéricas de más o de menos.
 *  Si no está pero hay UNA palabra que es la que más se parece, propone esa (sin dar más pistas).
 *  Si empatan varias o no se parece a ninguna: no está. */
export function checkRara(theme: RaraTheme, input: string): RaraCheck {
  const x = norm(input);
  if (!x) return { kind: 'no' };
  const exact = theme.index.get(x);
  if (exact) return { kind: 'ok', word: exact };

  const { loose, bare } = looseIndex(theme);
  const lx = looseKey(x);
  const bx = bareKey(x);
  const same = loose.get(lx) || (bx && loose.get(bx)) || (!loose.has(lx) && bare.get(lx)) || null;
  if (same) return { kind: 'ok', word: same };

  let best = Infinity;
  let near = new Set<RaraWord>();
  for (const [k, w] of theme.index) {
    const allow = Math.min(typoAllowance(k), best);
    if (!allow) continue;
    const d = editDistance(x, k, allow);
    if (d > allow) continue;
    if (d < best) { best = d; near = new Set(); }
    near.add(w);
  }
  const [only] = [...near];
  return near.size === 1 ? { kind: 'maybe', word: only } : { kind: 'no' };
}

export const rarityName = (pts: number) => (pts >= 10 ? 'muy rara' : pts >= 6 ? 'rara' : pts >= 3 ? 'normal' : 'común');
