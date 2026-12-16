import type { State } from '../data/store';

export const shiftWeek = (week: string, n: number) => new Date(Date.parse(week) + n * 7 * 86400000).toISOString().slice(0, 10);

export type Board = { id: string; em: string; name: string; unit: string; rows: { uid: string; value: number; days: number }[] };

/** Clasificación de cada juego en una semana (lunes a domingo). Se suma lo de todos los días:
 *  jugar cada día cuenta. */
export function weeklyBoards(s: State, week: string): Board[] {
  const end = shiftWeek(week, 1);
  const inWeek = s.games.filter((g) => g.day >= week && g.day < end);
  const sum = (game: string, val: (score: number) => number) => {
    const acc: Record<string, { value: number; days: number }> = {};
    for (const g of inWeek.filter((x) => x.game === game)) {
      const a = (acc[g.uid] = acc[g.uid] || { value: 0, days: 0 });
      a.value += val(g.score); a.days++;
    }
    return Object.entries(acc).map(([uid, a]) => ({ uid, ...a }));
  };
  // Sorpresa: cuenta las veces que fuiste el más rápido del día.
  const sorpresa: Record<string, { value: number; days: number }> = {};
  const byDay: Record<string, typeof inWeek> = {};
  inWeek.filter((g) => g.game === 'sorpresa').forEach((g) => (byDay[g.day] = [...(byDay[g.day] || []), g]));
  for (const list of Object.values(byDay)) {
    const best = Math.min(...list.map((g) => g.score));
    for (const g of list) {
      const a = (sorpresa[g.uid] = sorpresa[g.uid] || { value: 0, days: 0 });
      a.days++; if (g.score === best) a.value++;
    }
  }
  const coins: Record<string, { value: number; days: number }> = {};
  for (const g of inWeek) { const a = (coins[g.uid] = coins[g.uid] || { value: 0, days: 0 }); a.value += g.coins || 0; a.days++; }
  for (const p of s.predAnswers.filter((x) => x.week === week && x.coins)) { const a = (coins[p.uid] = coins[p.uid] || { value: 0, days: 0 }); a.value += p.coins || 0; }

  const boards: Board[] = [
    { id: 'total', em: '👑', name: 'Rey de los juegos', unit: 'monedas ganadas', rows: Object.entries(coins).map(([uid, a]) => ({ uid, ...a })) },
    { id: 'mundo', em: '🌍', name: '¿Dónde es?', unit: 'puntos', rows: sum('mundo', (x) => x) },
    { id: 'geo', em: '📸', name: 'Fotos de amigos', unit: 'puntos', rows: sum('geo', (x) => x) },
    { id: 'trivial', em: '🧠', name: 'Trivial', unit: 'aciertos', rows: sum('trivial', (x) => x) },
    { id: 'palabra', em: '🔤', name: 'Palabra del día', unit: 'puntos (6 si aciertas a la 1.ª, 1 a la 6.ª)', rows: sum('palabra', (x) => (x <= 6 ? 7 - x : 0)) },
    { id: 'sorpresa', em: '🔔', name: 'Notificación sorpresa', unit: 'veces el más rápido', rows: Object.entries(sorpresa).map(([uid, a]) => ({ uid, ...a })) },
    { id: 'pred', em: '🔮', name: 'Predicciones', unit: 'monedas', rows: s.predAnswers.filter((x) => x.week === week).map((p) => ({ uid: p.uid, value: p.coins || 0, days: 1 })) },
  ];
  for (const b of boards) b.rows = b.rows.filter((r) => r.value > 0).sort((a, c) => c.value - a.value);
  return boards;
}

/** Ganadores (puede haber empate). */
export const winnersOf = (b: Board) => (b.rows.length ? b.rows.filter((r) => r.value === b.rows[0].value).map((r) => r.uid) : []);

export const joinNames = (ns: string[]) => (ns.length <= 1 ? ns.join('') : `${ns.slice(0, -1).join(', ')} y ${ns[ns.length - 1]}`);
