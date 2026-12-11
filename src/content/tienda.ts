/** Tienda: todo cuesta. Lo comprado se guarda y se canjea cuando quieras. */
export type ShopEffect = 'crown' | 'frame' | 'headline' | 'nameColor' | 'nickname' | 'photo' | 'pin' | 'immune' | 'hint' | 'freeDouble' | 'extraQuedada' | 'insurance' | 'peek' | 'unduel' | 'geoTurn' | null;
export type ShopItem = { id: string; name: string; price: number; real?: boolean; target?: boolean; text?: string; effect: ShopEffect; days?: number };

export const SHOP: ShopItem[] = [
  { id: 'pin', name: 'Fijar un mensaje en el inicio de la app durante un día', price: 100, effect: 'pin', text: 'Mensaje', days: 1 },
  { id: 'frame', name: 'Marco dorado en tu perfil durante un mes', price: 100, effect: 'frame', days: 30 },
  { id: 'crown', name: 'Corona en la app durante una semana', price: 150, effect: 'crown', days: 7 },
  { id: 'headline', name: 'Escribir un titular en el perfil de alguien durante una semana', price: 150, effect: 'headline', target: true, text: 'Titular', days: 7 },
  { id: 'nameColor', name: 'Cambiar el color del nombre de alguien durante una semana', price: 150, effect: 'nameColor', target: true, days: 7 },
  { id: 'hint', name: 'Pista extra en el GeoGuessr del día', price: 150, effect: 'hint' },
  { id: 'seats', name: 'Elegir quién se sienta dónde en la cena', price: 200, effect: null },
  { id: 'nickname', name: 'Poner un mote a alguien durante una semana', price: 200, effect: 'nickname', target: true, text: 'Mote', days: 7 },
  { id: 'geoTurn', name: 'Subir la foto del GeoGuessr fuera de turno', price: 200, effect: 'geoTurn' },
  { id: 'music', name: 'Elegir la música en la quedada', price: 250, effect: null },
  { id: 'photo', name: 'Poner la foto de perfil de alguien durante una semana', price: 250, effect: 'photo', target: true, text: 'Emoji nuevo', days: 7 },
  { id: 'freeDouble', name: 'Doblar el premio de un pronóstico gratis', price: 250, effect: 'freeDouble' },
  { id: 'accent', name: 'Que alguien hable con acento durante una ronda', price: 300, effect: null, target: true, text: 'Qué acento' },
  { id: 'unduel', name: 'Echarte atrás de un duelo sin quedar como rajado', price: 300, effect: 'unduel' },
  { id: 'extraQuedada', name: 'Lanzar una apuesta de quedada extra esa noche', price: 300, effect: 'extraQuedada' },
  { id: 'peek', name: 'Ver a qué apuesta la gente antes de que cierre (una apuesta)', price: 300, effect: 'peek' },
  { id: 'noPhone', name: 'Prohibir a alguien mirar el móvil durante 30 minutos', price: 350, effect: null, target: true },
  { id: 'vetoBar', name: 'Vetar un bar durante la noche', price: 350, effect: null, text: 'Qué bar' },
  { id: 'challenge', name: 'Mandar un reto que el otro tiene que cumplir', price: 400, effect: null, target: true, text: 'El reto' },
  { id: 'insurance', name: 'Seguro: recuperar la mitad de una apuesta perdida', price: 400, effect: 'insurance' },
  { id: 'lastBar', name: 'Elegir el último bar', price: 400, effect: null, text: 'Qué bar' },
  { id: 'firstBar', name: 'Elegir el primer bar', price: 500, effect: null, text: 'Qué bar' },
  { id: 'immune', name: 'Inmunidad: no te pueden retar en una semana', price: 600, effect: 'immune', days: 7 },
  { id: 'butler', name: 'Que alguien te traiga las bebidas de la barra toda una noche', price: 600, effect: null, target: true },
  { id: 'forceDuel', name: 'Obligar a alguien a aceptar un duelo', price: 700, effect: null, target: true },
  { id: 'dinner', name: 'Elegir el sitio de la cena', price: 800, effect: null, text: 'Dónde' },
  { id: 'saturday', name: 'Elegir el plan del sábado', price: 900, effect: null, text: 'El plan' },
  { id: 'cana', name: 'Una caña pagada del bote común', price: 1500, real: true, effect: null },
  { id: 'pintxo', name: 'Un pintxo pagado del bote común', price: 2000, real: true, effect: null },
  { id: 'cubata', name: 'Un cubata pagado del bote común', price: 2500, real: true, effect: null },
  { id: 'racion', name: 'Una ración para compartir pagada del bote común', price: 3000, real: true, effect: null },
];

export const NAME_COLORS = ['#ff5c8a', '#7cf29c', '#5cc8ff', '#ffb347', '#c38bff', '#ff6b4a'];
