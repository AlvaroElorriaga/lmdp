import type { Bet, Stake } from '../types';
import type { State } from '../data/store';
import { canVote, predPayDay, visibleTo } from '../data/actions';

export type Phase = 'open' | 'closed' | 'voting' | 'pending' | 'resolved' | 'cancelled' | 'rejected';
export function phase(b: Bet, now = Date.now()): Phase {
  if (b.status === 'resolved' || b.status === 'cancelled' || b.status === 'rejected' || b.status === 'pending') return b.status;
  if (b.status === 'voting' || canVote(b, now)) return 'voting';
  if (now < b.closesAt) return 'open';
  return 'closed';
}

export const PHASE_LABEL: Record<Phase, [string, string]> = {
  open: ['Abierta', 'green'],
  closed: ['Falta el resultado', 'gold'],
  voting: ['Votación', 'purple'],
  pending: ['Esperando respuesta', 'blue'],
  resolved: ['Resuelta', ''],
  cancelled: ['Anulada', 'red'],
  rejected: ['Rechazado', 'red'],
};

export const KIND_LABEL: Record<string, string> = { normal: 'Apuesta', quedada: 'Quedada', votacion: 'Ronda', duel: 'Duelo', match: 'Liga', reto: 'Reto' };

export function stakesOf(s: State, betId: string): Stake[] {
  return s.stakes.filter((x) => x.betId === betId && !x.cashedOut);
}

export function potOf(s: State, b: Bet) {
  let p = stakesOf(s, b.id).reduce((a, x) => a + x.amount, 0);
  if (b.duel) p += Object.values(b.duel.participants).reduce((a, x) => a + (x.paid ? x.amount : 0), 0);
  return p;
}

/** Predicciones que el administrador ya puede repartir (esta semana o la anterior, si alguien respondió). */
export function predsToPay(s: State) {
  if (!s.me?.isAdmin) return [];
  const prev = s.predWeeks.map((p) => p.week).filter((w) => w < s.week).sort().pop();
  return s.predWeeks.filter((p) => (p.week === s.week || p.week === prev) && !p.paid && s.now >= predPayDay(p.week) && s.predAnswers.some((a) => a.week === p.week));
}

/** Cosas que me tocan a mí ahora. */
export function todo(s: State) {
  const uid = s.uid!;
  const out: { bet: Bet; why: string }[] = [];
  for (const b of s.bets) {
    if (!visibleTo(b, uid)) continue;
    const ph = phase(b, s.now);
    if (b.kind === 'duel' && b.duel) {
      const p = b.duel.participants[uid];
      if (ph === 'pending' && p && !p.accepted && !b.duel.counter) { out.push({ bet: b, why: `${b.creator === uid ? 'Tu duelo' : 'Te han retado'}: acepta o rájate` }); continue; }
      if (ph === 'pending' && b.duel.counter && b.creator === uid) { out.push({ bet: b, why: `Contraoferta de ${b.duel.counter.amount}` }); continue; }
    }
    if (b.kind === 'votacion' && ph === 'open' && !b.roundVotes?.[uid]) {
      const q = s.quedadas.find((x) => x.id === b.quedadaId);
      if (q?.members.includes(uid)) { out.push({ bet: b, why: 'Vota quién paga la ronda' }); continue; }
    }
    if (ph === 'closed' && (b.proposals?.length ?? 0) > 0) {
      const p = b.proposals![0];
      if (p.by !== uid && !p.confirms.includes(uid)) { out.push({ bet: b, why: 'Confirma el resultado' }); continue; }
    }
    if (ph === 'closed' && !(b.proposals?.length) && b.kind !== 'match' && b.kind !== 'votacion') { out.push({ bet: b, why: 'Ha cerrado: di qué ha pasado' }); continue; }
    if (b.kind === 'votacion' && ph === 'closed') { out.push({ bet: b, why: 'Mira a quién le toca pagar' }); continue; }
    if (ph === 'voting' && !b.votes?.[uid]) out.push({ bet: b, why: 'Vota el resultado' });
  }
  return out;
}
