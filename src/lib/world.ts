/** «¿Dónde es?»: una foto al día de un sitio al azar del mundo, sacada de Wikimedia Commons
 *  (fotos libres con su ubicación). Gratis y sin clave. */
import SPOTS from '../content/sitios-mundo.json';
import { seeded, shuffle } from './rand';

export type WorldPhoto = { photo: string; lat: number; lng: number; credit: string; license: string; page: string; title: string };

const BAD = /\b(map|mapa|karte|carte|plan|plano|logo|flag|bandera|coat of arms|escudo|wappen|diagram|chart|graph|scan|document|book|page|stamp|coin|medal|poster|signature|firma|portrait|retrato|painting|cuadro|sculpture|statue|museum|interior|grave|tomb|plaque|placa|inscription|sign|text|menu|ticket|screenshot|aerial|satellite|panorama 360|equirectangular|bus|tram|train|locomotive|aircraft|airplane|car |auto|insect|flower|bird|dog|cat )\b/i;

function stripHtml(s?: string) {
  return (s ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

async function tryAt(lat: number, lng: number, rnd: () => number): Promise<WorldPhoto | null> {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  const p: Record<string, string> = {
    action: 'query', format: 'json', origin: '*', generator: 'geosearch',
    ggscoord: `${lat}|${lng}`, ggsradius: '10000', ggslimit: '60', ggsnamespace: '6',
    prop: 'imageinfo|coordinates', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280',
    iiextmetadatafilter: 'Artist|LicenseShortName', colimit: 'max',
  };
  Object.entries(p).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u.toString());
  if (!r.ok) return null;
  const j = await r.json();
  const pages: any[] = Object.values(j?.query?.pages ?? {});
  const ok = pages.filter((pg) => {
    const ii = pg.imageinfo?.[0];
    const c = pg.coordinates?.[0];
    return ii && c && ii.mime === 'image/jpeg' && ii.width >= 1000 && ii.width >= ii.height * 1.1 && ii.thumburl && !BAD.test(pg.title);
  });
  if (!ok.length) return null;
  const pg = shuffle(ok, rnd)[0];
  const ii = pg.imageinfo[0];
  return {
    photo: ii.thumburl, lat: pg.coordinates[0].lat, lng: pg.coordinates[0].lon,
    credit: stripHtml(ii.extmetadata?.Artist?.value).slice(0, 80) || 'Autor desconocido',
    license: stripHtml(ii.extmetadata?.LicenseShortName?.value) || 'Licencia libre',
    page: ii.descriptionurl, title: pg.title.replace(/^File:/, '').replace(/\.[a-z]+$/i, ''),
  };
}

/** Busca la foto del día (la misma semilla para todos; la guarda el primero que entra). */
export async function findWorldPhoto(day: string): Promise<WorldPhoto> {
  const rnd = seeded(`mundo-${day}`);
  const spots = shuffle(SPOTS as [number, number][], rnd);
  for (let i = 0; i < 8; i++) {
    const [lat, lng] = spots[i];
    // Desplazamiento al azar de hasta ~15 km para no caer siempre en el centro
    const dl = (rnd() - 0.5) * 0.25, dg = (rnd() - 0.5) * 0.25;
    try {
      const ph = await tryAt(+(lat + dl).toFixed(4), +(lng + dg).toFixed(4), rnd);
      if (ph) return ph;
    } catch (e) { console.warn(e); }
  }
  throw new Error('No he podido traer la foto de hoy. Prueba otra vez en un rato.');
}
