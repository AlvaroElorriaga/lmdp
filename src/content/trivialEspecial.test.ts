import { describe, expect, it } from 'vitest';
import { TRIVIAL_ESPECIAL } from './trivialEspecial';

describe('trivials temáticos', () => {
  it('tienen 10 preguntas distintas con 4 respuestas distintas', () => {
    for (const [day, e] of Object.entries(TRIVIAL_ESPECIAL)) {
      expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Set(e.qs.map((x) => x.q)).size).toBe(10);
      for (const x of e.qs) expect(new Set([x.ok, ...x.bad]).size).toBe(4);
    }
  });
});
