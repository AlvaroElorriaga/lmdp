import { describe, expect, it } from 'vitest';
import { conocesHits, conocesRight } from './conoces';
import type { ConocesQ } from '../types';

const opciones = (answer: string): ConocesQ => ({ q: '¿?', type: 'opciones', options: ['Pizza', 'Sushi', 'Ron', 'Ron con cola'], answer });

describe('¿Me conoces?', () => {
  it('da por buena la opción aunque se guardara con espacios de más', () => {
    expect(conocesRight(opciones('Pizza '), 'Pizza')).toBe(true);
    expect(conocesRight(opciones('Pizza '), 'Sushi')).toBe(false);
    expect(conocesRight(opciones('Ron'), 'Ron con cola')).toBe(false);
  });
  it('en las de texto da igual el artículo', () => {
    const q: ConocesQ = { q: '¿?', type: 'texto', answer: 'tortilla', accepted: ['tortilla', 'El Padrino'] };
    expect(conocesRight(q, 'La tortilla')).toBe(true);
    expect(conocesRight(q, 'padrino')).toBe(true);
    expect(conocesRight(q, 'la')).toBe(false);
    expect(conocesRight(q, 'croquetas')).toBe(false);
  });
  it('recuenta los aciertos con las respuestas', () => {
    expect(conocesHits([opciones('Pizza '), opciones('Sushi')], { score: 1, detail: { answers: ['Pizza', 'Sushi'] } })).toBe(2);
    expect(conocesHits([opciones('Pizza')], { score: 1 })).toBe(1);
  });
});
