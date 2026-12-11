/** Plantillas de quedada: solo cosas fortuitas que nadie puede provocar. Votadas en la cuadrilla. */
export type OptSpec = 'people' | 'yesno' | string[];
export type Template = { id: string; title: string; opts: OptSpec; votacion?: boolean };

export const QUEDADA_TEMPLATES: Template[] = [
  { id: 'conocido', title: '¿Quién se encuentra antes con un conocido?', opts: 'people' },
  { id: 'n-conocidos', title: '¿Cuántos conocidos nos encontraremos?', opts: ['Ninguno', '1 o 2', '3 o más'] },
  { id: 'familiar', title: '¿Nos encontraremos con un familiar de alguno?', opts: 'yesno' },
  { id: 'profe-jefe', title: '¿Nos encontraremos con un profesor o jefe de alguno?', opts: 'yesno' },
  { id: 'ex', title: '¿Se encuentra alguien con un ex?', opts: 'yesno' },
  { id: 'desconocido-saluda', title: '¿Nos saludará alguien que ninguno conoce?', opts: 'yesno' },
  { id: 'confunden', title: '¿A quién confunden antes con otra persona?', opts: 'people' },
  { id: 'llamada', title: '¿A quién le llaman antes al móvil? (no cuentan llamadas de la cuadrilla)', opts: 'people' },
  { id: 'llamada-aita', title: '¿A quién le llama antes su madre o su padre?', opts: 'people' },
  { id: 'llamada-trabajo', title: '¿Llamará a alguien alguien del trabajo?', opts: 'yesno' },
  { id: 'invitan', title: '¿Nos invitan a algo en algún bar?', opts: 'yesno' },
  { id: 'dni', title: '¿Nos pedirán el DNI en algún sitio?', opts: 'yesno' },
  { id: 'cola', title: '¿Habrá cola para entrar en algún sitio?', opts: 'yesno' },
  { id: 'cancion', title: '¿Sonará esta noche en un bar la canción elegida por la app?', opts: 'yesno' },
  { id: 'reggaeton', title: '¿Sonará reguetón en el primer bar?', opts: 'yesno' },
  { id: 'futbol-tele', title: '¿Habrá fútbol en la tele del primer bar?', opts: 'yesno' },
  { id: 'gol-bar', title: '¿Habrá gol en el partido que echen mientras estamos en el bar?', opts: 'yesno' },
  { id: 'equivocado', title: '¿Nos traerán algo equivocado?', opts: 'yesno' },
  { id: 'camarero', title: '¿Se le caerá algo a un camarero cerca de nosotros?', opts: 'yesno' },
  { id: 'cumple', title: '¿Habrá un cumpleaños celebrándose en algún bar donde estemos?', opts: 'yesno' },
  { id: 'cierre', title: '¿Cerrará algún bar con nosotros dentro?', opts: 'yesno' },
  { id: 'lluvia', title: '¿Lloverá mientras estamos fuera?', opts: 'yesno' },
  { id: 'lluvia-salir', title: '¿Empezará a llover justo al salir de un bar?', opts: 'yesno' },
  { id: 'foto', title: '¿Nos pedirá alguien de fuera que le hagamos una foto?', opts: 'yesno' },
  { id: 'direccion', title: '¿Nos preguntará alguien por una dirección?', opts: 'yesno' },
  { id: 'pregunta-calle', title: '¿A quién le preguntan algo por la calle antes?', opts: 'people' },
  { id: 'fuego', title: '¿Nos pedirán fuego o un cigarro?', opts: 'yesno' },
  { id: 'despedida', title: '¿Veremos una despedida de soltero o soltera?', opts: 'yesno' },
  { id: 'disfraz', title: '¿Veremos a alguien disfrazado?', opts: 'yesno' },
  { id: 'famoso', title: '¿Veremos a un famoso o a un jugador del Athletic?', opts: 'yesno' },
  { id: 'sirena', title: '¿Pasará una ambulancia o la policía con sirena?', opts: 'yesno' },
  { id: 'perro', title: '¿Habrá un perro dentro de algún bar?', opts: 'yesno' },
  { id: 'cantando', title: '¿Pasará un grupo cantando por la calle?', opts: 'yesno' },
  { id: 'fiesta-calle', title: '¿Habrá un concierto o fiesta en la calle por donde vamos?', opts: 'yesno' },
  { id: 'ronda', title: '¿A quién le toca pagar la ronda?', opts: 'people', votacion: true },
];

export const CANCIONES = [
  'Bohemian Rhapsody', 'Despacito', 'Mr. Brightside', 'La Bamba', 'Dancing Queen', 'Gasolina', 'Sweet Caroline', 'Wonderwall',
  'Bailando', 'Livin\' on a Prayer', 'Macarena', 'Don\'t Stop Me Now', 'Waka Waka', 'Corazón Partío', 'Mamma Mia', 'Thriller',
  'Feel Good Inc.', 'Uptown Funk', 'Tusa', 'Shape of You', 'Seven Nation Army', 'Clandestino', 'La Flaca', 'Rosalía: Despechá',
];
