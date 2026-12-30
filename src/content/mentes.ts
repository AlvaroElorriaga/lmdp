import { looseKey } from './rara';
import { DIA_ESPECIAL } from './especial';
import { editDistance, norm } from '../lib/norm';
import { seeded, shuffle } from '../lib/rand';
import { dayNumber, HOUR } from '../lib/time';

/** Mentes conectadas: 5 palabras al día; puntúas por cada amigo que haya escrito lo mismo que tú. */
export const MENTES_PER_DAY = 5;
export const MENTES_MAX_LEN = 30;

/** Palabras con dos o tres respuestas claras: si solo hay una («sal» → «pimienta») no tiene gracia. */
export const MENTES_WORDS = `
verano, invierno, otoño, primavera, playa, montaña, río, bosque, desierto, isla, nieve, lluvia, tormenta, viento, niebla, sol, luna, estrella, cielo, mar,
lunes, viernes, domingo, enero, agosto, diciembre, Navidad, Nochevieja, Reyes Magos, Carnaval, Halloween, Semana Santa, cumpleaños, boda, funeral, bautizo, vacaciones, puente, festivo, siesta,
abuela, abuelo, madre, padre, hermano, primo, suegra, cuñado, bebé, vecino, jefe, amigo, novia, ex, profesor, médico, policía, bombero, camarero, cura,
pizza, tortilla, paella, hamburguesa, croqueta, chuletón, bocadillo, ensalada, sopa, pan, queso, jamón, huevo, pescado, pollo, arroz, patata, tomate, cebolla, ajo,
chocolate, helado, tarta, galleta, caramelo, churros, turrón, miel, plátano, manzana, naranja, limón, fresa, sandía, uva, piña, aguacate, aceituna, pimiento, seta,
café, cerveza, vino, sidra, agua, leche, zumo, ginebra, ron, champán, resaca, borracho, brindis, chupito, bar, discoteca, restaurante, menú, cuenta, propina,
coche, moto, bicicleta, autobús, tren, avión, barco, taxi, metro, camión, semáforo, atasco, gasolina, aparcamiento, multa, autopista, rotonda, maleta, aeropuerto, hotel,
perro, gato, caballo, vaca, cerdo, oveja, gallina, león, tigre, elefante, mono, serpiente, tiburón, ballena, delfín, pulpo, araña, mosquito, abeja, paloma,
rata, conejo, lobo, oso, zorro, burro, toro, rana, tortuga, cocodrilo, pingüino, búho, águila, hormiga, mariposa, caracol, dinosaurio, dragón, unicornio, camello,
casa, cocina, baño, dormitorio, cama, sofá, mesa, silla, espejo, ventana, puerta, llave, escalera, ascensor, balcón, garaje, jardín, piscina, chimenea, lámpara,
nevera, horno, microondas, lavadora, plancha, aspiradora, escoba, basura, cuchillo, tenedor, cuchara, vaso, botella, sartén, manta, almohada, toalla, jabón, cepillo, papel higiénico,
móvil, ordenador, televisión, radio, cámara, reloj, internet, WhatsApp, Instagram, Google, YouTube, contraseña, batería, cable, auriculares, mando, videojuego, robot, foto, selfi,
zapato, calcetín, pantalón, camisa, corbata, abrigo, bufanda, gorro, guantes, gafas, bañador, pijama, falda, vestido, cinturón, anillo, collar, pendiente, bolso, paraguas,
cabeza, pelo, barba, bigote, ojo, nariz, boca, diente, oreja, mano, dedo, pie, rodilla, barriga, corazón, cerebro, sangre, hueso, culo, piel,
fiebre, tos, dolor, hospital, dentista, farmacia, vacuna, pastilla, herida, gimnasio, dieta, sudor, sueño, pesadilla, insomnio, bostezo, ducha, perfume, tatuaje, maquillaje,
fútbol, baloncesto, tenis, ciclismo, natación, boxeo, golf, esquí, surf, pelota, portero, árbitro, penalti, gol, estadio, mundial, medalla, carrera, entrenador, derrota,
colegio, universidad, examen, recreo, deberes, libro, lápiz, matemáticas, historia, biblioteca, pizarra, mochila, trabajo, oficina, reunión, sueldo, huelga, jubilación, entrevista, despertador,
dinero, banco, lotería, casino, impuestos, rico, pobre, ladrón, cárcel, juez, abogado, político, presidente, alcalde, rey, princesa, castillo, guerra, soldado, espada,
Bilbao, Madrid, Barcelona, Sevilla, Valencia, San Sebastián, Galicia, Canarias, Benidorm, Ibiza, Francia, Italia, Portugal, Alemania, Inglaterra, Rusia, China, Japón, México, Brasil,
Nueva York, París, Roma, Londres, Egipto, Australia, Argentina, Estados Unidos, India, Marruecos, África, Suiza, Holanda, Grecia, Islandia, Las Vegas, Hollywood, Disney, Marte, espacio,
miedo, amor, odio, alegría, tristeza, vergüenza, aburrimiento, envidia, celos, suerte, mentira, secreto, silencio, ruido, risa, lágrima, beso, abrazo, libertad, felicidad,
música, guitarra, piano, tambor, concierto, canción, baile, cine, teatro, actor, payaso, circo, magia, superhéroe, villano, princesa Disney, película de miedo, dibujos animados, serie, anuncio,
fuego, hielo, humo, agujero, oro, plata, diamante, madera, piedra, plástico, cristal, algodón, tijeras, martillo, clavo, cuerda, caja, regalo, globo, juguete,
rojo, azul, verde, amarillo, blanco, negro, rosa, morado, siete, trece, cien, grande, pequeño, rápido, lento, viejo, nuevo, caliente, frío, dulce,
fantasma, vampiro, zombi, bruja, monstruo, extraterrestre, pirata, vaquero, ninja, momia, ángel, demonio, Dios, iglesia, cementerio, muerte, infierno, paraíso, tesoro, laberinto,
flor, árbol, hoja, cactus, césped, hierba, trigo, girasol, granja, tractor, pueblo, ciudad, calle, plaza, parque, banco del parque, columpio, fuente, estatua, puerto,
mochilero, camping, linterna, hoguera, mapa, brújula, excursión, acampada, caravana, sombrilla, crema solar, chanclas, flotador, castillo de arena, medusa, ola, socorrista, marinero, ancla, faro,
sábado por la noche, lunes por la mañana, primera cita, viaje en coche, comida de domingo, cena de empresa, amigo invisible, despedida de soltero, verbena, fuegos artificiales, karaoke, disfraz, póker, parchís, ajedrez, dado, baraja, apuesta, premio, trampa
`.split(',').map((w) => w.trim()).filter(Boolean);

const order = shuffle(MENTES_WORDS.map((_, i) => i), seeded('mentes-orden'));
/** Las 5 palabras del día, iguales para todos. No se repite ninguna hasta que han salido todas. */
export function mentesFor(day: string): string[] {
  const esp = DIA_ESPECIAL[day];
  if (esp) return esp.mentes;
  const n = dayNumber(Date.parse(day) + 12 * HOUR);
  return Array.from({ length: MENTES_PER_DAY }, (_, k) => MENTES_WORDS[order[(n * MENTES_PER_DAY + k) % order.length]]);
}

/** Clave para comparar: «Playa» = «la playa» = «playas» = «mi playa», y sin faltas típicas (b/v, h, ll/y, k/c/qu). '' = vacía. */
export function mentesKey(text: string) {
  const n = norm(text).replace(/^(mi|mis|tu|tus|su|sus) (?=.)/, '');
  if (!n) return '';
  return looseKey(n)
    .replace(/qu(?=[ei])/g, 'k')
    .replace(/z(?=[ei])/g, 'c')
    .replace(/c(?![eih])/g, 'k')
    .replace(/(^|[^c])h/g, '$1')
    .replace(/v/g, 'b')
    .replace(/ll/g, 'y')
    .replace(/g(?=[ei])/g, 'j');
}

/** Errata clara en palabras largas: una letra de más, de menos o dos cambiadas de sitio.
 *  Cambiar una letra por otra no cuenta: «fiesta» y «siesta» son respuestas distintas. */
function sameTypo(a: string, b: string) {
  if (Math.min(a.length, b.length) < 7) return false;
  if (a.length !== b.length) return editDistance(a, b, 1) <= 1;
  const i = [...a].findIndex((c, k) => c !== b[k]);
  return i >= 0 && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}

export type MentesAnswer = { w: string; a: string };
export type MentesPlay = { uid: string; answers: MentesAnswer[] };
export type MentesGroup = { label: string; uids: string[]; pts: number };

/** Junta las respuestas iguales de una palabra, de la más repetida a la menos. */
function groupAnswers(list: { uid: string; a: string }[]): MentesGroup[] {
  const byKey = new Map<string, { uid: string; a: string }[]>();
  for (const x of list) {
    const k = mentesKey(x.a);
    if (k) byKey.set(k, [...(byKey.get(k) ?? []), x]);
  }
  const heads: { key: string; items: { uid: string; a: string }[] }[] = [];
  for (const [key, items] of [...byKey].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))) {
    const h = heads.find((x) => sameTypo(x.key, key));
    if (h) h.items.push(...items); else heads.push({ key, items: [...items] });
  }
  return heads
    .map(({ items }) => ({ label: items[0].a.trim().toLowerCase(), uids: items.map((x) => x.uid), pts: items.length - 1 }))
    .sort((a, b) => b.pts - a.pts);
}

export type MentesResult = {
  words: { w: string; groups: MentesGroup[] }[];
  points: Record<string, number>;
  /** Con quién ha coincidido más cada uno (puede haber empate; vacío si con nadie). */
  twins: Record<string, { uids: string[]; n: number }>;
};

export function scoreMentes(plays: MentesPlay[]): MentesResult {
  const names = [...new Set(plays.flatMap((p) => p.answers.map((x) => x.w)))];
  const words = names.map((w) => ({
    w, groups: groupAnswers(plays.flatMap((p) => p.answers.filter((x) => x.w === w).slice(0, 1).map((x) => ({ uid: p.uid, a: x.a })))),
  }));
  const points: Record<string, number> = {};
  const pairs: Record<string, Record<string, number>> = {};
  for (const p of plays) { points[p.uid] = 0; pairs[p.uid] = {}; }
  for (const { groups } of words) for (const g of groups) for (const u of g.uids) {
    points[u] += g.pts;
    for (const v of g.uids) if (v !== u) pairs[u][v] = (pairs[u][v] || 0) + 1;
  }
  const twins: MentesResult['twins'] = {};
  for (const [u, m] of Object.entries(pairs)) {
    const n = Math.max(0, ...Object.values(m));
    twins[u] = { n, uids: n ? Object.keys(m).filter((v) => m[v] === n) : [] };
  }
  return { words, points, twins };
}
