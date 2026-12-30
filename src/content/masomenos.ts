import { seeded } from '../lib/rand';
import { DIA_ESPECIAL } from './especial';

/** Más o menos: dos cosas de la misma categoría, ¿cuál tiene más? Datos en masomenos.json. */
export type RawCat = { id: string; q: string; unit: string; fmt: 'millones' | 'año' | 'num'; items: [string, number][] };
export type MomItem = { name: string; value: number };
export type MomRound = { cat: string; q: string; unit: string; fmt: RawCat['fmt']; a: MomItem; b: MomItem };

export const MOM_ROUNDS = 20;
export const MOM_SECONDS = 15;

const files = import.meta.glob<RawCat[]>('./masomenos.json', { eager: true, import: 'default' });
const CATS: RawCat[] = Object.values(files).flat().filter((c) => c && Array.isArray(c.items) && c.items.length >= 4);
export const MOM_READY = CATS.length > 0;

/** Las 20 rondas del día: las mismas para todos. Nunca dos valores casi iguales (al menos un 8 % de diferencia). */
export function momRoundsFor(day: string): MomRound[] {
  const esp = DIA_ESPECIAL[day];
  const cats = esp?.mom ?? CATS;
  const rnd = seeded(`masomenos-${day}`);
  const out: MomRound[] = [];
  const used = new Set<string>();
  let guard = 0;
  while (out.length < MOM_ROUNDS && cats.length && guard++ < 2000) {
    const c = cats[Math.floor(rnd() * cats.length)];
    if (out.length && out[out.length - 1].cat === c.id && cats.length > 1) continue;
    const i = Math.floor(rnd() * c.items.length);
    const j = Math.floor(rnd() * c.items.length);
    if (i === j) continue;
    const [an, av] = c.items[i];
    const [bn, bv] = c.items[j];
    const key = [c.id, an, bn].sort().join('|');
    if (used.has(key)) continue;
    const hi = Math.max(Math.abs(av), Math.abs(bv));
    // En los días especiales hay años cercanos y horas negativas: ahí se pide una distancia fija.
    if (esp && c.unit !== 'kcal por 100 g' ? Math.abs(av - bv) < (c.fmt === 'año' ? 3 : 1) : !hi || Math.abs(av - bv) / hi < 0.08) continue;
    used.add(key);
    out.push({ cat: c.id, q: c.q, unit: c.unit, fmt: c.fmt, a: { name: an, value: av }, b: { name: bn, value: bv } });
  }
  return out;
}

export function fmtMom(r: MomRound, v: number) {
  if (r.fmt === 'año') return v < 0 ? `${-v}` : `${v} a. C.`;
  if (r.fmt === 'millones') {
    const m = v / 1e6;
    return `${m.toLocaleString('es-ES', { maximumFractionDigits: m < 10 ? 1 : 0 })} millones de ${r.unit}`;
  }
  return `${v.toLocaleString('es-ES')} ${r.unit}`;
}
