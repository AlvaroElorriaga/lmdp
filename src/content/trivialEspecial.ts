import type { TriviaQ } from './content';

export type TrivialEspecial = { em: string; name: string; title: string; qs: TriviaQ[] };

const q = (text: string, ok: string, ...bad: string[]): TriviaQ => ({ q: text, ok, bad });

/** Trivials temáticos: ese día sustituyen a las 10 preguntas normales. Siempre 10 preguntas. */
export const TRIVIAL_ESPECIAL: Record<string, TrivialEspecial> = {
  '2026-12-31': {
    em: '🎄', name: 'Trivial de Navidad', title: '10 preguntas de Navidad y Nochevieja',
    qs: [
      q('¿Qué carbonero baja del monte a traer los regalos de Navidad en Euskadi y Navarra?', 'Olentzero', 'Basajaun', 'Apalpador', 'Tió de Nadal'),
      q('¿De qué colegio son los niños que cantan los números de la Lotería de Navidad?', 'San Ildefonso', 'San Isidro', 'Ramiro de Maeztu', 'Nuestra Señora del Pilar'),
      q('¿En qué país se compuso el villancico «Noche de paz»?', 'Austria', 'Alemania', 'Suiza', 'Reino Unido'),
      q('Según la tradición, ¿qué rey mago lleva el oro?', 'Melchor', 'Gaspar', 'Baltasar', 'Artabán'),
      q('En la primera «Solo en casa», ¿a qué ciudad se va la familia sin Kevin?', 'París', 'Londres', 'Miami', 'Roma'),
      q('¿En qué provincia está Jijona, la del turrón?', 'Alicante', 'Valencia', 'Castellón', 'Murcia'),
      q('Según la tradición, ¿qué santo montó el primer belén?', 'San Francisco de Asís', 'San Nicolás', 'San Antonio de Padua', 'San Ignacio de Loyola'),
      q('¿Qué se come en Italia en Nochevieja para atraer el dinero?', 'Lentejas', 'Castañas', 'Higos', 'Garbanzos'),
      q('¿Qué país es el primero en entrar en el Año Nuevo?', 'Kiribati', 'Nueva Zelanda', 'Australia', 'Japón'),
      q('¿En qué edificio está el reloj de las campanadas de la Puerta del Sol?', 'Real Casa de Correos', 'Palacio de Cibeles', 'Palacio Real', 'Edificio Metrópolis'),
    ],
  },
};
