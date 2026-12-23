import L from 'leaflet';
import type { StyleSpecification } from 'maplibre-gl';
import { enCastellano } from '../lib/mapaEs';

const ESTILO = 'https://tiles.openfreemap.org/styles/liberty';

let estilo: Promise<StyleSpecification> | null = null;
function cargarEstilo() {
  estilo ??= fetch(ESTILO)
    .then((r) => { if (!r.ok) throw new Error(`Estilo del mapa: ${r.status}`); return r.json(); })
    .then(enCastellano)
    .catch((e) => { estilo = null; throw e; });
  return estilo;
}

/** Pone el fondo del mapa con los nombres en castellano. Si no se puede, usa el de antes (nombres locales). */
export async function ponerFondo(m: L.Map, sigueAbierto: () => boolean) {
  try {
    const [{ maplibreGL }, style] = await Promise.all([
      import('@maplibre/maplibre-gl-leaflet'),
      cargarEstilo(),
      import('maplibre-gl/dist/maplibre-gl.css'),
    ]);
    if (!sigueAbierto()) return;
    maplibreGL({ style }).addTo(m);
  } catch (e) {
    console.warn('Mapa en castellano no disponible', e);
    if (!sigueAbierto()) return;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
  }
}
