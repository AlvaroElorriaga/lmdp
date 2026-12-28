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
  it('da igual plural, artículo o palabra genérica', () => {
    const words = ['tomate', 'manchego', 'río Ebro', 'nuez', 'pez', 'queso de cabra', 'cabrales', 'casa', 'caso'].map((main) => ({ main, forms: [main], pts: 3 }));
    const th: RaraTheme = { id: 'y', tema: 'Prueba', words, index: new Map(words.map((w) => [norm(w.main), w] as const)) };
    const ok = (txt: string, main: string) => expect(checkRara(th, txt), txt).toMatchObject({ kind: 'ok', word: { main } });
    ok('tomates', 'tomate'); ok('los tomates', 'tomate'); ok('Queso manchego', 'manchego'); ok('Ebro', 'río Ebro'); ok('el ebro', 'río Ebro');
    ok('nueces', 'nuez'); ok('queso cabra', 'queso de cabra');
    expect(checkRara(th, 'cas').kind).toBe('no');
    expect(checkRara(th, 'cass').kind).toBe('no');
  });
  it('en los temas de verdad entran las palabras de la calle', () => {
    const by = Object.fromEntries(RARA_THEMES.map((x) => [x.id, x]));
    const pruebas: [string, string[]][] = [
      ['animales-salvajes', ['el tigre', 'leones', 'hipopotamo', 'jirafas']],
      ['quesos', ['queso manchego', 'manchego', 'idiazabal', 'queso azul', 'gouda']],
      ['rios', ['Ebro', 'rio nervion', 'Tajo', 'Amazonas']],
      ['paises', ['Andorra', 'Kenia', 'Bután', 'Corea del Sur', 'estados unidos', 'Holanda']],
      ['apellidos', ['Elorriaga', 'Garcia', 'Echevarria', 'Zubizarreta']],
      ['chicos', ['Alvaro', 'Jon', 'Pepe', 'Unax']], ['chicas', ['Maria', 'Nerea', 'Ane', 'Pepa']],
      ['peliculas', ['titanic', 'Padrino', 'los vengadores', 'Shrek']],
      ['futbolistas-extranjeros', ['Messi', 'Zidane', 'mbappe', 'Modric']],
      ['athletic', ['Muniain', 'Iñaki Williams', 'sancet', 'aduriz']],
      ['profesiones', ['fontanera', 'medicos', 'streamer']], ['bar', ['taburetes', 'vasos', 'cerveza']], ['playa', ['la arena', 'toallas', 'chanclas']],
      ['prendas-de-ropa', ['pantalones', 'camisetas', 'chupa']], ['partes-del-cuerpo', ['los ojos', 'manos', 'rodilla']],
      ['carreras', ['ade', 'mates', 'ingeniería informática', 'Medicina']],
    ];
    const fallan = pruebas.flatMap(([id, ws]) => ws.filter((w) => checkRara(by[id], w).kind !== 'ok').map((w) => id + ': ' + w));
    expect(fallan).toEqual([]);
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
