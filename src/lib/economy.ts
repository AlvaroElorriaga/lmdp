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
  gamesDailyCap: 150,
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
