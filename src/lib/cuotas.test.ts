import { describe, expect, it } from 'vitest';
import { buildManualOptions, parseOdds, payoutFor } from './economy';

describe('cuotas a mano', () => {
  it('acepta coma y punto', () => {
    expect(parseOdds('2,5')).toBe(2.5);
    expect(parseOdds(' 3.75 ')).toBe(3.75);
    expect(parseOdds('10')).toBe(10);
    expect(parseOdds('2,')).toBe(2);
  });
  it('rechaza lo que no vale', () => {
    for (const t of ['', 'abc', '1', '0', '-2', '1001', '1e3', '2,5,1']) expect(parseOdds(t)).toBeNull();
  });
  it('respeta las cuotas tal cual y las probabilidades suman 1', () => {
    const o = buildManualOptions([{ id: 'si', label: 'Sí' }, { id: 'no', label: 'No' }], [4, 1.25]);
    expect(o.map((x) => x.odds)).toEqual([4, 1.25]);
    expect(o[0].prob + o[1].prob).toBeCloseTo(1);
    expect(o[1].prob).toBeGreaterThan(o[0].prob);
    expect(payoutFor(100, o[0].odds, false)).toBe(400);
  });
});
