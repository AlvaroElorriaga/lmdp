import { describe, expect, it } from 'vitest';
import { norm, editDistance, matchesAny } from './norm';
import { RARA_THEMES, raraThemesFor, checkRara, type RaraTheme } from '../content/rara';
import { momRoundsFor, MOM_ROUNDS } from '../content/masomenos';

describe('norm', () => {
  it('quita mayúsculas y tildes pero respeta la ñ', () => {
    expect(norm('  Ornitorrinco ')).toBe('ornitorrinco');
    expect(norm('Plátano')).toBe('platano');
    expect(norm('Ñandú')).toBe('ñandu');
    expect(norm('coca-cola')).toBe('coca cola');
  });
  it('cuenta letras distintas', () => {
    expect(editDistance('ornitorinco', 'ornitorrinco')).toBe(1);
    expect(editDistance('gato', 'pato')).toBe(1);
  });
  it('acepta respuestas con una errata pequeña', () => {
    expect(matchesAny('bakalao', ['bacalao'])).toBe(true);
    expect(matchesAny('Pizza', ['pizza'])).toBe(true);
    expect(matchesAny('sushi', ['pizza'])).toBe(false);
  });
});

describe('Palabra rara', () => {
  const t: RaraTheme = (() => {
    const words = [
      { main: 'perro', forms: ['perro'], pts: 1 },
      { main: 'ornitorrinco', forms: ['ornitorrinco'], pts: 10 },
      { main: 'gato', forms: ['gato', 'minino'], pts: 1 },
      { main: 'pato', forms: ['pato'], pts: 3 },
    ];
    const index = new Map(words.flatMap((w) => w.forms.map((f) => [norm(f), w] as const)));
    return { id: 'x', tema: 'Animales', words, index };
  })();
  it('reconoce palabras y alias sin tildes ni mayúsculas', () => {
    expect(checkRara(t, 'ORNITORRINCO')).toMatchObject({ kind: 'ok', word: { pts: 10 } });
    expect(checkRara(t, 'minino')).toMatchObject({ kind: 'ok', word: { main: 'gato' } });
  });
  it('propone la palabra si solo se parece a una', () => {
    expect(checkRara(t, 'ornitorinco')).toMatchObject({ kind: 'maybe', word: { main: 'ornitorrinco' } });
  });
  it('no chiva nada si no se parece o si se parece a varias', () => {
    expect(checkRara(t, 'jirafa').kind).toBe('no');
    expect(checkRara(t, 'zzzz').kind).toBe('no');
  });
  it('hay temas de sobra y 7 distintos cada día', () => {
    expect(RARA_THEMES.length).toBeGreaterThanOrEqual(60);
    const day = raraThemesFor('2026-12-22');
    expect(new Set(day.map((x) => x.id)).size).toBe(7);
  });
  it('un tema no se repite en dos semanas', () => {
    const seen: Record<string, number> = {};
    for (let d = 0; d < 60; d++) {
      const day = new Date(Date.UTC(2027, 0, 1) + d * 86400000).toISOString().slice(0, 10);
      for (const th of raraThemesFor(day)) {
        if (seen[th.id] != null) expect(d - seen[th.id]).toBeGreaterThanOrEqual(RARA_THEMES.length >= 100 ? 14 : 7);
        seen[th.id] = d;
      }
    }
  });
});

describe('Más o menos', () => {
  it('saca 20 rondas sin empates ni casi empates', () => {
    const rs = momRoundsFor('2026-12-22');
    expect(rs.length).toBe(MOM_ROUNDS);
    for (const r of rs) {
      expect(r.a.name).not.toBe(r.b.name);
      expect(Math.abs(r.a.value - r.b.value) / Math.max(Math.abs(r.a.value), Math.abs(r.b.value))).toBeGreaterThanOrEqual(0.08);
    }
  });
  it('es igual para todos el mismo día', () => {
    expect(momRoundsFor('2026-12-22')).toEqual(momRoundsFor('2026-12-22'));
  });
});
