import type { Option } from '../types';

/** Reglas de la economía (todo en un sitio para poder ajustarlo). */
export const ECO = {
  startBalance: 1000,
  daily: 10,
  weekly: 100,
  margin: 0.06, // margen de la casa, como en las casas reales (5-8 %)
  spectatorMargin: 0.15, // apostar en duelos ajenos paga bastante menos
  spectatorMax: 50,
  safeOdds: 1.2, // cuota por debajo de la cual el máximo es bajo
  safeMax: 50,
  quedadaMax: 100,
  quedadaPerNight: 3,
  freePrize: 20,
  liveMinutes: 10,
  rescue: 0.1, // +10 % sobre lo que gane el último
  gamesDailyCap: 250,
  raraWinner: 20, // premio al que más puntos hace en Palabra rara cada día
  momHit: 3, // Más o menos: monedas por acierto
  conocesHit: 10, // ¿Me conoces?: monedas por acierto
  conocesAuthor: 30, // ¿Me conoces?: premio fijo al protagonista por preparar las preguntas
  liveDailyCap: 300, // máximo por noche con los juegos en directo
  casinoPlays: 20,
  casinoMaxBet: 50,
  confirmsNeeded: 2, // además del que propone
  voteAfterHours: 48,
  porraCoins1x2: 20,
  porraCoinsExact: 100,
  stockStart: 100,
  stockMaxQty: 20,
};

/** Valores de fábrica: el panel de administrador guarda cambios en meta/config. */
export const ECO_DEFAULTS = { ...ECO };
export type EcoKey = keyof typeof ECO;

/** Secciones que el administrador puede apagar. */
export const FEATURES = { casino: true, acciones: true, juegos: true, porra: true, directo: true };
export const FEATURES_DEFAULTS = { ...FEATURES };
export type FeatureKey = keyof typeof FEATURES;

/** Aplica la configuración guardada (o la de fábrica si no hay). */
export function applyConfig(cfg?: Record<string, any> | null) {
  Object.assign(ECO, ECO_DEFAULTS);
  Object.assign(FEATURES, FEATURES_DEFAULTS);
  if (!cfg) return;
  for (const k of Object.keys(ECO_DEFAULTS) as EcoKey[]) {
    const v = cfg.eco?.[k];
    if (typeof v === 'number' && isFinite(v)) (ECO as any)[k] = v;
  }
  for (const k of Object.keys(FEATURES_DEFAULTS) as FeatureKey[]) {
    if (typeof cfg.features?.[k] === 'boolean') FEATURES[k] = cfg.features[k];
  }
}

/** Ajustes que se pueden tocar desde el panel, con su explicación. pct = se muestra en %. */
export const ECO_FIELDS: { group: string; items: [EcoKey, string, ('pct' | 'num')?][] }[] = [
  { group: 'Ingresos', items: [['startBalance', 'Saldo inicial de cada temporada'], ['daily', 'Monedas por entrar cada día'], ['weekly', 'Monedas extra cada lunes'], ['rescue', 'Extra para el último sobre lo que gana', 'pct']] },
  { group: 'Cuotas y límites', items: [['margin', 'Margen de la casa en las cuotas', 'pct'], ['safeOdds', 'Cuota «muy clara» (por debajo, máximo bajo)'], ['safeMax', 'Máximo en apuestas muy claras'], ['spectatorMargin', 'Margen extra para espectadores de duelos', 'pct'], ['spectatorMax', 'Máximo como espectador de un duelo']] },
  { group: 'Quedada', items: [['quedadaPerNight', 'Apuestas por noche'], ['quedadaMax', 'Máximo por apuesta de quedada'], ['freePrize', 'Premio del pronóstico gratis'], ['liveMinutes', 'Minutos abiertas para apostar'], ['liveDailyCap', 'Tope diario con juegos en directo']] },
  { group: 'Resultados', items: [['confirmsNeeded', 'Confirmaciones para dar un resultado por bueno'], ['voteAfterHours', 'Horas hasta que se pasa a votación']] },
  { group: 'Juegos y casino', items: [['gamesDailyCap', 'Tope diario con los juegos'], ['raraWinner', 'Premio al ganador diario de Palabra rara'], ['momHit', 'Más o menos: monedas por acierto'], ['conocesHit', '¿Me conoces?: monedas por acierto'], ['conocesAuthor', '¿Me conoces?: premio al protagonista'], ['casinoPlays', 'Jugadas de casino al día'], ['casinoMaxBet', 'Máximo por jugada de casino']] },
  { group: 'Porra y acciones', items: [['porraCoins1x2', 'Monedas por acertar 1X2'], ['porraCoinsExact', 'Monedas por resultado exacto'], ['stockStart', 'Precio inicial de una acción'], ['stockMaxQty', 'Máximo de acciones por persona']] },
];
export const FEATURE_LABELS: Record<FeatureKey, string> = { porra: 'Porra de Liga', juegos: 'Juegos diarios', directo: 'Juegos en directo de la quedada', casino: 'Casino', acciones: 'Acciones de amigos' };

/** Probabilidades a partir del historial (con suavizado; sin historial = todas iguales). */
export function probsFromHistory(optionIds: string[], counts: Record<string, number>) {
  const total = optionIds.reduce((s, id) => s + (counts[id] || 0), 0);
  const k = optionIds.length;
  return optionIds.map((id) => ((counts[id] || 0) + 1) / (total + k));
}

export function normalize(ps: number[]) {
  const s = ps.reduce((a, b) => a + b, 0) || 1;
  return ps.map((p) => p / s);
}

/** Cuota = 1 / (probabilidad × (1 + margen)), como una casa de apuestas real. */
export function oddsFor(p: number, margin = ECO.margin) {
  const o = 1 / (Math.max(0.001, p) * (1 + margin));
  return Math.max(1.01, Math.round(o * 100) / 100);
}

export function buildOptions(items: { id: string; label: string }[], probs?: number[], margin = ECO.margin, notes?: string[]): Option[] {
  const ps = normalize(probs ?? items.map(() => 1));
  return items.map((it, i) => ({ id: it.id, label: it.label, prob: ps[i], odds: oddsFor(ps[i], margin), ...(notes?.[i] ? { note: notes[i] } : {}) }));
}

/** Límites de las cuotas puestas a mano por el administrador. */
export const MANUAL_ODDS_MIN = 1.01;
export const MANUAL_ODDS_MAX = 1000;

/** Lee una cuota escrita a mano («2,5» o «2.5»). null = no vale. */
export function parseOdds(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$/.test(t)) return null;
  const o = Math.round(Number(t) * 100) / 100;
  return o >= MANUAL_ODDS_MIN && o <= MANUAL_ODDS_MAX ? o : null;
}

/** Opciones con cuotas a mano: se respetan tal cual; la probabilidad (para «Retirar») sale de ellas. */
export function buildManualOptions(items: { id: string; label: string }[], odds: number[]): Option[] {
  const ps = normalize(odds.map((o) => 1 / o));
  return items.map((it, i) => ({ id: it.id, label: it.label, prob: ps[i], odds: odds[i] }));
}

/** Máximo que se puede apostar a una opción. null = sin límite (all-in permitido). */
export function maxStakeFor(odds: number, betMax?: number | null) {
  let m: number | null = betMax ?? null;
  if (odds < ECO.safeOdds) m = m == null ? ECO.safeMax : Math.min(m, ECO.safeMax);
  return m;
}

export function payoutFor(amount: number, odds: number, isLast: boolean) {
  const gross = Math.round(amount * odds);
  const profit = gross - amount;
  return gross + (isLast && profit > 0 ? Math.round(profit * ECO.rescue) : 0);
}

export function fmtCoins(n: number) {
  return Math.round(n).toLocaleString('es-ES');
}

export function fmtOdds(o: number) {
  return o.toFixed(2).replace('.', ',');
}
