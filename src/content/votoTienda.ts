import { SHOP } from './tienda';

/** Votación de la tienda con la cuadrilla. Cambiar VOTE_ID empieza una votación nueva. */
export const VOTE_ID = 'tienda-1';

export const MONEY_OPTIONS: [string, string, string][] = [
  ['none', 'Sin dinero', 'Solo premios y prendas: nadie pone un euro.'],
  ['last', 'Paga el último', 'Sin bote. El último del mes invita a una caña al campeón.'],
  ['pot', 'Bote común', '3 € al mes cada uno (24 € entre todos) para premios reales de la tienda.'],
];

export type VoteItem = { id: string; name: string; price: number; isNew?: boolean };

/** Ideas nuevas que no están todavía en la tienda. */
const NEW_ITEMS: VoteItem[] = [
  { id: 'v_noDrive', name: 'Librarte de conducir una noche', price: 900 },
  { id: 'v_errand', name: 'Librarte de los recados de la noche (hielo, ir a por la cena…)', price: 300 },
  { id: 'v_photo', name: 'Elegir la foto de grupo de la noche', price: 200 },
  { id: 'v_toast', name: 'Que alguien dé un brindis o discurso delante de todos', price: 350 },
  { id: 'v_song', name: 'Que alguien cante una canción entera (coche o karaoke)', price: 500 },
  { id: 'v_outfit', name: 'Que alguien lleve algo ridículo una hora (gorro, gafas…)', price: 450 },
  { id: 'v_shield', name: 'Comodín: anular una prenda que te pongan', price: 500 },
  { id: 'v_teams', name: 'Hacer los equipos del próximo juego (fútbol, cartas…)', price: 250 },
  { id: 'v_rule', name: 'Rey de la noche: pones una norma que todos cumplen (p. ej. nadie dice «tío»)', price: 700 },
  { id: 'v_wall', name: 'Mandar a alguien al muro de la vergüenza un día', price: 250 },
  { id: 'v_time', name: 'Decidir la hora de quedar', price: 300 },
];

export const FREE_ITEMS: VoteItem[] = [
  ...SHOP.filter((i) => !i.real).map((i) => ({ id: i.id, name: i.name, price: i.price })),
  ...NEW_ITEMS.map((i) => ({ ...i, isNew: true })),
].sort((a, b) => a.price - b.price);

/** Premios con dinero real (solo si gana «Bote común»). Precio ≈ 600 monedas por euro. */
export const REAL_ITEMS: (VoteItem & { euros: string })[] = [
  { id: 'r_zurito', name: 'Un zurito', price: 900, euros: '1,5 €' },
  { id: 'cana', name: 'Una caña', price: 1500, euros: '2,5 €' },
  { id: 'r_chupito', name: 'Un chupito', price: 1500, euros: '2,5 €' },
  { id: 'pintxo', name: 'Un pintxo', price: 1800, euros: '3 €' },
  { id: 'r_kalimotxo', name: 'Un kalimotxo o vermut', price: 1800, euros: '3 €' },
  { id: 'r_desayuno', name: 'Desayuno de resaca (café y pintxo de tortilla)', price: 2400, euros: '4 €' },
  { id: 'cubata', name: 'Un cubata', price: 4800, euros: '8 €' },
  { id: 'racion', name: 'Una ración para compartir', price: 7200, euros: '12 €' },
  { id: 'r_ronda', name: 'Ronda de chupitos para todos', price: 9600, euros: '16 €' },
];

export const LIMIT_OPTIONS: [string, string][] = [['1', '1 al mes'], ['2', '2 al mes'], ['none', 'Sin límite (si se acaba el bote, al mes siguiente)']];

export type Want = 'yes' | 'no';
export type PriceView = 'cheap' | 'ok' | 'expensive';
export type ShopVote = {
  id: string; vote: string; uid: string; at: number;
  money?: string | null; limit?: string | null;
  items?: Record<string, Want>; price?: Record<string, PriceView>; ideas?: string;
};
