import type { StyleSpecification } from 'maplibre-gl';

/** Nombre en castellano; si el sitio no lo tiene, en inglés, y si no, en letras latinas. */
const NOMBRE = ['coalesce', ['get', 'name:es'], ['get', 'name_en'], ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];

/** Cambia todas las etiquetas de nombres del estilo (deja en paz los números de carretera). */
export function enCastellano(style: StyleSpecification): StyleSpecification {
  return {
    ...style,
    layers: style.layers.map((l) => {
      if (l.type !== 'symbol') return l;
      const campo = l.layout?.['text-field'];
      if (!campo || !JSON.stringify(campo).includes('name')) return l;
      return { ...l, layout: { ...l.layout, 'text-field': NOMBRE as any } };
    }),
  };
}
