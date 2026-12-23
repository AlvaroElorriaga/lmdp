import { describe, expect, it } from 'vitest';
import { enCastellano } from './mapaEs';

describe('enCastellano', () => {
  const style: any = {
    version: 8, sources: {},
    layers: [
      { id: 'pais', type: 'symbol', layout: { 'text-field': ['get', 'name'], 'text-size': 12 } },
      { id: 'carretera', type: 'symbol', layout: { 'text-field': ['to-string', ['get', 'ref']] } },
      { id: 'agua', type: 'fill' },
    ],
  };
  it('pide primero el nombre en castellano y luego en inglés', () => {
    const l: any = enCastellano(style).layers[0];
    expect(l.layout['text-field'].slice(0, 3)).toEqual(['coalesce', ['get', 'name:es'], ['get', 'name_en']]);
    expect(l.layout['text-size']).toBe(12);
  });
  it('no toca los números de carretera ni lo que no es texto', () => {
    expect(enCastellano(style).layers.slice(1)).toEqual(style.layers.slice(1));
  });
});
