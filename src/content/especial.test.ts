import { describe, expect, it } from 'vitest';
import { DIA_ESPECIAL } from './especial';
import { checkRara, raraThemesFor, RARA_THEMES } from './rara';
import { MOM_ROUNDS, momRoundsFor } from './masomenos';
import { mentesFor } from './mentes';
import VALID from './palabras-validas.json';

describe('días especiales', () => {
  for (const [day, e] of Object.entries(DIA_ESPECIAL)) {
    it(`${day}: todo completo`, () => {
      expect(e.palabra).toHaveLength(5);
      expect(VALID as string[]).toContain(e.palabra);
      expect(new Set(mentesFor(day)).size).toBe(5);
      const th = raraThemesFor(day);
      expect(new Set(th.map((t) => t.id)).size).toBe(7);
      for (const t of th) expect(t.words.length).toBeGreaterThanOrEqual(80);
      for (const raw of e.raraNuevos) {
        expect(raw.w.filter((w) => !/^[^=]+=(1|3|6|10)$/.test(w))).toEqual([]);
        expect(RARA_THEMES.some((t) => t.id === raw.id)).toBe(false);
      }
    });
    it(`${day}: Más o menos sin empates`, () => {
      const rs = momRoundsFor(day);
      expect(rs).toHaveLength(MOM_ROUNDS);
      expect(new Set(rs.map((r) => r.cat)).size).toBe(e.mom.length);
      for (const r of rs) expect(r.a.value).not.toBe(r.b.value);
      expect(momRoundsFor(day)).toEqual(rs);
    });
  }
  it('Navidad: acepta respuestas típicas', () => {
    const by = Object.fromEntries(raraThemesFor('2026-12-31').map((t) => [t.id, t]));
    const fallan = Object.entries({
      'navidad-cosas': ['Papá Noel', 'los renos', 'polvorones', 'bolas', 'Olentzero', 'el belén', 'uvas', 'muérdago', 'luces'],
      'navidad-comida': ['langostinos', 'turron', 'cordero', 'sopa de pescado', 'cava', 'percebes'],
      'navidad-pelis': ['Solo en casa', 'Grinch', 'jungla de cristal', 'love actually', 'Gremlins'],
      'navidad-canciones': ['Los peces en el río', 'noche de paz', 'Last Christmas', 'hator hator', 'el tamborilero'],
    }).flatMap(([id, ws]) => ws.filter((w) => checkRara(by[id], w).kind !== 'ok').map((w) => `${id}: ${w}`));
    expect(fallan).toEqual([]);
  });
});
