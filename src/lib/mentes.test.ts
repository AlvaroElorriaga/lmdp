import { describe, expect, it } from 'vitest';
import { MENTES_WORDS, mentesFor, mentesKey, scoreMentes } from '../content/mentes';

const play = (uid: string, ...as: string[]) => ({ uid, answers: as.map((a, i) => ({ w: `p${i}`, a })) });

describe('Mentes conectadas', () => {
  it('tiene 500 palabras o más, sin repetir', () => {
    const keys = MENTES_WORDS.map((w) => w.toLowerCase());
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
    expect(keys.length).toBeGreaterThanOrEqual(500);
  });
  it('no repite palabra en 100 días', () => {
    const seen = new Set<string>();
    for (let d = 0; d < 100; d++) for (const w of mentesFor(new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10))) seen.add(w);
    expect(seen.size).toBe(500);
  });
  it('junta plurales, artículos y faltas típicas', () => {
    for (const [a, b] of [['Playa', 'las playas'], ['queso', 'keso'], ['bacalao', 'bakalao'], ['la luz', 'luces'], ['mi abuela', 'Abuela'], ['huevo', 'uebo'], ['Coca-Cola', 'cocacola'], ['coche', 'coches']])
      expect(mentesKey(a), `${a} = ${b}`).toBe(mentesKey(b));
  });
  it('no junta palabras distintas', () => {
    for (const [a, b] of [['playa', 'plaza'], ['fiesta', 'siesta'], ['casa', 'caza'], ['pero', 'perro'], ['hermano', 'hermana'], ['coche', 'auto']])
      expect(scoreMentes([play('a', a), play('b', b)]).points, `${a} / ${b}`).toEqual({ a: 0, b: 0 });
  });
  it('junta erratas claras en palabras largas', () => {
    expect(scoreMentes([play('a', 'ordenador'), play('b', 'ordenadro'), play('c', 'ordenadr')]).points).toEqual({ a: 2, b: 2, c: 2 });
  });
  it('un punto por amigo que coincide, y la mente gemela', () => {
    const r = scoreMentes([play('a', 'playa', 'pan'), play('b', 'la playa', 'pan'), play('c', 'Playas', 'vino'), play('d', 'calor', '!!')]);
    expect(r.points).toEqual({ a: 3, b: 3, c: 2, d: 0 });
    expect(r.twins.a).toEqual({ n: 2, uids: ['b'] });
    expect(r.twins.c.uids).toEqual(['a', 'b']);
    expect(r.twins.d).toEqual({ n: 0, uids: [] });
  });
});
