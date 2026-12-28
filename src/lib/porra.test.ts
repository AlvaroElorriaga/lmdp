import { describe, expect, it } from 'vitest';
import { draftOf, draftProblem, isDirty } from './porra';
import type { Pick } from '../types';

const saved: Pick = { id: 'a', matchId: 'm', uid: 'u', pick: '1', hg: 2, ag: 0, at: 0 };

describe('porra sin guardar', () => {
  it('detecta si hay cambios', () => {
    expect(isDirty(draftOf(), undefined)).toBe(false);
    expect(isDirty(draftOf(saved), saved)).toBe(false);
    expect(isDirty({ p: 'X', hg: '', ag: '' }, undefined)).toBe(true);
    expect(isDirty({ p: '1', hg: '', ag: '' }, saved)).toBe(true);
  });
  it('dice qué falta', () => {
    expect(draftProblem({ p: '1', hg: '', ag: '' })).toBeNull();
    expect(draftProblem({ p: 'X', hg: '0', ag: '0' })).toBeNull();
    expect(draftProblem({ p: null, hg: '1', ag: '0' })).toMatch(/Falta elegir/);
    expect(draftProblem({ p: '1', hg: '1', ag: '' })).toMatch(/Falta un gol/);
    expect(draftProblem({ p: '2', hg: '1', ag: '0' })).toMatch(/no cuadra/);
  });
});
