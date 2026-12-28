import type { Pick } from '../types';

/** Lo que se está marcando en un partido, antes de guardarlo. */
export type Draft = { p: '1' | 'X' | '2' | null; hg: string; ag: string };

export const draftOf = (mine?: Pick): Draft => ({ p: mine?.pick ?? null, hg: mine?.hg != null ? String(mine.hg) : '', ag: mine?.ag != null ? String(mine.ag) : '' });

/** ¿Hay algo distinto de lo guardado? */
export function isDirty(d: Draft, mine?: Pick) {
  const saved = draftOf(mine);
  return d.p !== saved.p || d.hg !== saved.hg || d.ag !== saved.ag;
}

/** Por qué no se puede guardar todavía (null = se puede). */
export function draftProblem(d: Draft): string | null {
  if (!d.p) return 'Falta elegir 1, X o 2';
  if ((d.hg === '') !== (d.ag === '')) return 'Falta un gol en el resultado exacto';
  if (d.hg !== '') {
    const real = +d.hg > +d.ag ? '1' : +d.hg < +d.ag ? '2' : 'X';
    if (real !== d.p) return 'El resultado exacto no cuadra con tu 1X2';
  }
  return null;
}
