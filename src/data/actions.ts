import { backend, inc, newId, push, type Tx } from './backend';
import { live, type State } from './store';
import { weeklyBoards, winnersOf, shiftWeek, joinNames } from '../lib/weekly';
import { ECO, buildOptions, buildManualOptions, parseOdds, MANUAL_ODDS_MIN, MANUAL_ODDS_MAX, maxStakeFor, payoutFor, probsFromHistory, oddsFor, fmtOdds } from '../lib/economy';
import { DAY, HOUR, dayId, dayNumber, madrid, madridTime, seasonId, weekId, prevSeasonId, seasonName } from '../lib/time';
import { distanceM } from '../lib/geo';
import { seeded, shuffle, pick } from '../lib/rand';
import { QUEDADA_TEMPLATES, CANCIONES, type OptSpec, type Template } from '../content/plantillas';
import { SHOP, NAME_COLORS, type ShopItem } from '../content/tienda';
import { PRED_BANK } from '../content/predicciones';
import { matchesAny } from '../lib/norm';
import type { ConocesQ, ConocesRound } from '../types';
import type { Bet, Match, Option, Purchase, Quedada, Stake, User, Wallet, GeoRound, PredWeek, Stock, WorldRound, LiveGame, MisionSlot, Holding } from '../types';
import { impostorWords, MISIONES, MISION_COINS } from '../content/directo';
import { demoMode } from '../firebase';
import { findWorldPhoto } from '../lib/world';

const S = (): State => live.s!;
const me = () => S().uid!;
export const wid = (season: string, uid: string) => `${season}_${uid}`;

export class UserError extends Error {}
const fail = (m: string): never => { throw new UserError(m); };

/* ---------------- Personas ---------------- */

export function nameOf(u?: User | null, now = Date.now()) {
  if (!u) return '¿?';
  if (u.nickname && u.nickname.until > now) return u.nickname.text;
  return u.name;
}
export function nameById(uid?: string | null) { return uid ? nameOf(S().userMap[uid]) : '¿?'; }
export function emojiOf(u?: User | null, now = Date.now()) {
  if (!u) return '❔';
  if (u.photoUntil && u.photoUntil.until > now) return u.photoUntil.emoji;
  return u.emoji || '🙂';
}

/* ---------------- Ranking ---------------- */

export function walletOf(s: State, uid: string): Wallet | undefined {
  return s.wallets.find((w) => w.uid === uid);
}
export function balanceOf(s: State, uid: string) {
  return walletOf(s, uid)?.balance ?? ECO.startBalance;
}
export function priceOf(s: State, uid: string) {
  return s.stocks.find((x) => x.id === uid)?.price ?? ECO.stockStart;
}
export function portfolioOf(s: State, uid: string) {
  return portfolioIn(s, uid, s.season);
}
export function portfolioIn(s: State, uid: string, season: string) {
  return s.holdings.filter((h) => h.uid === uid && h.qty > 0 && h.season === season).reduce((a, h) => a + h.qty * priceOf(s, h.target), 0);
}
export function ranking(s: State) {
  return s.users
    .map((u) => {
      const balance = balanceOf(s, u.id);
      const stocks = portfolioOf(s, u.id);
      const inPlay = s.stakes.filter((x) => x.uid === u.id && !x.settled && x.season === s.season).reduce((a, x) => a + x.amount, 0);
      return { uid: u.id, balance, stocks, inPlay, total: balance + stocks + inPlay };
    })
    .sort((a, b) => b.total - a.total);
}
export function isLast(s: State, uid: string) {
  const r = ranking(s);
  return r.length > 1 && r[r.length - 1].uid === uid;
}

/* ---------------- Avisos y muro ---------------- */

export async function feedAdd(text: string, kind: string, extra: Record<string, any> = {}) {
  await backend.set('feed', newId(), { at: Date.now(), uid: me(), text, kind, ...extra });
}

/** Deja el aviso en la cola; lo manda al móvil el proceso automático de GitHub. */
export async function notify(to: string[] | 'all', cat: string, title: string, body: string, url = '') {
  if (demoMode) return;
  const list = to === 'all' ? S().users.map((u) => u.id) : to;
  const rec = list.filter((u) => u !== me());
  if (!rec.length) return;
  await backend.set('outbox', newId(), { at: Date.now(), to: rec, cat, title, body, url });
}

/* ---------------- Monedas ---------------- */

async function readWallets(t: Tx, season: string, uids: string[]) {
  const out: Record<string, any> = {};
  for (const u of [...new Set(uids)]) out[u] = await t.get('wallets', wid(season, u));
  return out;
}
function credit(t: Tx, season: string, wallets: Record<string, any>, uid: string, amount: number) {
  if (!amount) return;
  if (wallets[uid]) t.update('wallets', wid(season, uid), { balance: inc(amount) });
  else {
    wallets[uid] = { uid, season, balance: ECO.startBalance + amount };
    t.set('wallets', wid(season, uid), wallets[uid]);
  }
}

export async function claimDaily() {
  const s = S();
  const uid = me();
  const today = dayId();
  const week = weekId();
  return backend.tx(async (t) => {
    const w = await t.get('wallets', wid(s.season, uid));
    let bonus = 0;
    const patch: any = {};
    if (!w || w.lastDaily !== today) { bonus += ECO.daily; patch.lastDaily = today; }
    if (!w || w.lastWeekly !== week) { bonus += ECO.weekly; patch.lastWeekly = week; }
    if (!w) {
      t.set('wallets', wid(s.season, uid), { uid, season: s.season, balance: ECO.startBalance + bonus, ...patch });
      return bonus;
    }
    if (bonus) t.update('wallets', wid(s.season, uid), { ...patch, balance: inc(bonus) });
    return bonus;
  });
}

/* ---------------- Apuestas ---------------- */

export function optionItems(spec: OptSpec, people: string[], withNobody = false) {
  if (spec === 'yesno') return [{ id: 'si', label: 'Sí' }, { id: 'no', label: 'No' }];
  if (spec === 'people') {
    const items = people.map((u) => ({ id: u, label: nameById(u) }));
    return withNobody ? [...items, { id: 'nadie', label: 'Nadie' }] : items;
  }
  return spec.map((label, i) => ({ id: `o${i}`, label }));
}

export type NewBet = {
  title: string;
  items: { id: string; label: string }[];
  kind?: Bet['kind'];
  closesAt: number;
  aboutUid?: string | null;
  secret?: boolean;
  templateId?: string | null;
  quedadaId?: string | null;
  maxStake?: number | null;
  freePrize?: number;
  margin?: number;
  probs?: number[];
  /** Cuotas a mano, en el orden de items. Solo el administrador. */
  manualOdds?: number[] | null;
  id?: string;
};

export function historyProbs(templateId: string | null | undefined, ids: string[]) {
  const h = templateId ? S().history[templateId] : null;
  const counts: Record<string, number> = {};
  let total = 0;
  if (h) for (const id of ids) { counts[id] = h[`c_${id}`] || 0; total += counts[id]; }
  const probs = probsFromHistory(ids, counts);
  const notes = total > 0 ? ids.map((id) => `${counts[id]} de ${h!.total || total}`) : undefined;
  return { probs, notes };
}

export async function createBet(nb: NewBet) {
  const s = S();
  if (!nb.title.trim()) fail('Escribe de qué va la apuesta');
  if (nb.items.length < 2) fail('Hacen falta al menos 2 opciones');
  if (nb.closesAt <= Date.now() + 60000) fail('La apuesta tiene que cerrar dentro de más de un minuto');
  const ids = nb.items.map((i) => i.id);
  const h = nb.probs ? { probs: nb.probs, notes: undefined } : historyProbs(nb.templateId, ids);
  const manual = nb.manualOdds ?? null;
  if (manual) {
    if (!s.me?.isAdmin) fail('Solo el administrador puede poner las cuotas a mano');
    if (manual.length !== nb.items.length || manual.some((o) => parseOdds(String(o)) === null)) fail(`Pon una cuota entre ${fmtOdds(MANUAL_ODDS_MIN)} y ${MANUAL_ODDS_MAX} en cada opción`);
  }
  const options = manual ? buildManualOptions(nb.items, manual) : buildOptions(nb.items, h.probs, nb.margin ?? ECO.margin, h.notes);
  const id = nb.id ?? newId();
  const bet: Omit<Bet, 'id'> = {
    season: seasonId(),
    kind: nb.kind ?? 'normal',
    title: nb.title.trim(),
    options,
    creator: me(),
    createdAt: Date.now(),
    closesAt: nb.closesAt,
    status: 'open',
    aboutUid: nb.aboutUid ?? null,
    secret: !!nb.secret,
    templateId: nb.templateId ?? null,
    quedadaId: nb.quedadaId ?? null,
    maxStake: nb.maxStake ?? null,
    ...(manual ? { manualOdds: true } : {}),
    freePrize: nb.freePrize ?? 0,
    proposals: [],
    votes: {},
  };
  await backend.set('bets', id, bet);
  const to = s.users.map((u) => u.id).filter((u) => !(bet.secret && u === bet.aboutUid));
  await notify(to, bet.kind === 'quedada' || bet.kind === 'votacion' ? 'quedada' : 'apuestas', 'Nueva apuesta', bet.title, `#/apuesta/${id}`);
  return id;
}

export function betIsOpen(b: Bet, now = Date.now()) {
  return b.status === 'open' && now < b.closesAt;
}

export function visibleTo(b: Bet, uid: string) {
  return !(b.secret && b.aboutUid === uid && b.status !== 'resolved');
}

export function myQuedada(s: State, uid = s.uid!) {
  return s.quedadas.find((q) => q.members.includes(uid) && !q.endedAt && Date.now() - q.startedAt < 12 * HOUR) ?? null;
}

export async function placeStake(betId: string, optionId: string, amount: number, free = false) {
  const s = S();
  const uid = me();
  const b0 = s.bets.find((b) => b.id === betId);
  if (!b0) fail('No encuentro la apuesta');
  const bet = b0!;
  if (bet.aboutUid === uid) fail('No puedes apostar sobre ti mismo');
  if (optionId === uid) fail('No puedes apostar a tu favor ni en tu contra');
  if (bet.kind === 'duel' && bet.duel?.participants[uid]) fail('Estás en el duelo: no puedes apostar como espectador');
  if (bet.kind === 'quedada' || bet.kind === 'votacion') {
    const q = s.quedadas.find((x) => x.id === bet.quedadaId);
    if (!q || !q.members.includes(uid)) fail('Solo pueden jugar los que están en la quedada. Únete desde «Quedada».');
  }
  const opt = bet.options.find((o) => o.id === optionId);
  if (!opt) fail('Opción no válida');
  amount = Math.floor(amount);
  if (!free && amount <= 0) fail('Pon una cantidad');
  const stakeId = free ? `${betId}_${uid}_free` : `${betId}_${uid}`;
  await backend.tx(async (t) => {
    const b = (await t.get('bets', betId)) as Bet | null;
    if (!b || !betIsOpen(b)) fail('La apuesta ya está cerrada');
    const prev = await t.get('stakes', stakeId);
    if (prev && !prev.cashedOut) fail(free ? 'Ya has hecho tu pronóstico' : 'Ya has apostado en esta');
    const w = await t.get('wallets', wid(s.season, uid));
    const bal = w?.balance ?? ECO.startBalance;
    if (!free) {
      if (amount > bal) fail('No tienes tantas monedas');
      const max = maxStakeFor(opt!.odds, b!.kind === 'duel' ? ECO.spectatorMax : b!.maxStake);
      if (max != null && amount > max) fail(`En esta el máximo es ${max}`);
      if (w) t.update('wallets', wid(s.season, uid), { balance: inc(-amount) });
      else t.set('wallets', wid(s.season, uid), { uid, season: s.season, balance: ECO.startBalance - amount });
    }
    const st: Omit<Stake, 'id'> = { season: b!.season, betId, uid, optionId, amount: free ? 0 : amount, odds: opt!.odds, free, createdAt: Date.now() };
    t.set('stakes', stakeId, st);
  });
}

/* ---------------- Retirar apuesta (cash out) ---------------- */

export const CASHOUT_GRACE_MIN = 5;

/** Lo que te devuelven si retiras: todo en los primeros 5 minutos; después, menos
 *  cuanto más cerca esté el cierre y cuanto menos probable sea tu opción. Nunca ganas. */
export function cashoutValue(st: Stake, b: Bet, now = Date.now()) {
  if (st.free || st.amount <= 0 || st.settled || st.cashedOut || b.status !== 'open' || now >= b.closesAt) return 0;
  if (now - st.createdAt < CASHOUT_GRACE_MIN * 60000) return st.amount;
  const span = Math.max(1, b.closesAt - st.createdAt);
  const t = Math.max(0, Math.min(1, (b.closesAt - now) / span));
  const p = b.options.find((o) => o.id === st.optionId)?.prob ?? 0.5;
  return Math.floor(st.amount * (0.4 + 0.5 * t) * (0.75 + 0.25 * p));
}

export async function cashOut(st: Stake) {
  const s = S();
  const uid = me();
  if (st.uid !== uid) fail('No es tu apuesta');
  const b = s.bets.find((x) => x.id === st.betId);
  if (!b) fail('No encuentro la apuesta');
  const value = cashoutValue(st, b!);
  if (!value) fail('Ya no se puede retirar');
  await backend.tx(async (t) => {
    const cur = (await t.get('stakes', st.id)) as Stake | null;
    const bet = (await t.get('bets', st.betId)) as Bet | null;
    if (!cur || cur.settled || cur.cashedOut || !bet || !betIsOpen(bet)) fail('Ya no se puede retirar');
    const ws = await readWallets(t, s.season, [uid]);
    t.update('stakes', st.id, { settled: true, cashedOut: true, payout: value, settledAt: Date.now() });
    credit(t, s.season, ws, uid, value);
  });
  await feedAdd(`${nameById(uid)} retira su apuesta de «${b!.title}» y recupera ${value} de ${st.amount}`, 'cashout', { betId: b!.id });
  return value;
}

/** Reparte una apuesta (también duelos). Solo se ejecuta una vez. */
export async function settleBet(betId: string, optionId: string, how: string) {
  const s = S();
  const stakes = s.stakes.filter((x) => x.betId === betId && !x.settled && !x.cashedOut);
  const lastUid = ranking(s);
  const last = lastUid.length > 1 ? lastUid[lastUid.length - 1].uid : null;
  let winners: string[] = [];
  const done = await backend.tx(async (t) => {
    const b = (await t.get('bets', betId)) as Bet | null;
    if (!b || b.status === 'resolved' || b.status === 'cancelled' || b.status === 'rejected') return false;
    const season = s.season;
    const credits: Record<string, number> = {};
    const stakeUpd: [string, any][] = [];
    for (const st of stakes) {
      let pay = 0;
      if (st.optionId === optionId) {
        pay = st.free ? (b.freePrize || ECO.freePrize) * ((st as any).double ? 2 : 1) : payoutFor(st.amount, st.odds, st.uid === last);
      }
      credits[st.uid] = (credits[st.uid] || 0) + pay;
      stakeUpd.push([st.id, { settled: true, payout: pay, settledAt: Date.now(), won: st.optionId === optionId }]);
    }
    if (b.kind === 'duel' && b.duel) {
      const parts = Object.entries(b.duel.participants);
      const pot = parts.reduce((a, [, p]) => a + (p.paid ? p.amount : 0), 0);
      const side = optionId as 'A' | 'B';
      const winSide = parts.filter(([, p]) => p.side === side && p.paid);
      const winTotal = winSide.reduce((a, [, p]) => a + p.amount, 0) || 1;
      for (const [u, p] of winSide) {
        const gross = Math.round((pot * p.amount) / winTotal);
        const profit = gross - p.amount;
        credits[u] = (credits[u] || 0) + gross + (u === last && profit > 0 ? Math.round(profit * ECO.rescue) : 0);
      }
      winners = winSide.map(([u]) => u);
    }
    const ws = await readWallets(t, season, Object.keys(credits));
    const hist = b.templateId ? await t.get('history', b.templateId) : null;
    t.update('bets', betId, { status: 'resolved', result: optionId, resolvedAt: Date.now(), resolvedHow: how });
    for (const [id, patch] of stakeUpd) t.update('stakes', id, patch);
    for (const [u, amt] of Object.entries(credits)) credit(t, season, ws, u, amt);
    if (b.templateId) {
      if (hist) t.update('history', b.templateId, { [`c_${optionId}`]: inc(1), total: inc(1) });
      else t.set('history', b.templateId, { [`c_${optionId}`]: 1, total: 1 });
    }
    return true;
  });
  if (!done) return;
  const bet = s.bets.find((b) => b.id === betId)!;
  const opt = bet.options.find((o) => o.id === optionId);
  const who = [...new Set([...stakes.map((x) => x.uid), ...(bet.duel ? Object.keys(bet.duel.participants) : [])])];
  const text = bet.kind === 'duel' ? `Duelo resuelto: ${bet.duel?.statement}. Gana ${winners.map(nameById).join(' y ')}` : `Resuelta: ${bet.title} → ${opt?.label}`;
  await feedAdd(text, 'resultado', { betId });
  await notify(who, 'resultados', 'Apuesta resuelta', text, `#/apuesta/${betId}`);
}

function duelSideOf(b: Bet, uid: string) { return b.duel?.participants[uid]?.side ?? null; }

/** ¿Basta con las confirmaciones para dar el resultado por bueno? */
export function proposalAccepted(b: Bet, p: { by: string; confirms: string[] }) {
  if (b.kind === 'duel' && b.duel) {
    const side = duelSideOf(b, p.by);
    if (p.confirms.some((c) => side && duelSideOf(b, c) && duelSideOf(b, c) !== side)) return true;
    return p.confirms.filter((c) => !b.duel!.participants[c]).length >= 2;
  }
  return p.confirms.length >= ECO.confirmsNeeded;
}

export async function proposeResult(b: Bet, optionId: string) {
  const uid = me();
  if (b.status === 'resolved') return;
  if (Date.now() < b.closesAt && b.kind !== 'duel' && b.kind !== 'reto') fail('Todavía está abierta: espera a que cierre');
  const props = b.proposals ?? [];
  const same = props.findIndex((p) => p.optionId === optionId);
  if (same >= 0) return confirmResult(b, same);
  const next = [...props, { optionId, by: uid, at: Date.now(), confirms: [] }];
  const patch: any = { proposals: next };
  if (props.length > 0 && b.status !== 'voting') { patch.status = 'voting'; patch.votingSince = Date.now(); }
  await backend.update('bets', b.id, patch);
  const who = b.kind === 'duel' ? Object.keys(b.duel?.participants ?? {}) : 'all';
  await notify(who as any, 'resultados', 'Resultado propuesto', `${b.title}: ${b.options.find((o) => o.id === optionId)?.label}. ¿Lo confirmas?`, `#/apuesta/${b.id}`);
}

export async function confirmResult(b: Bet, idx: number) {
  const uid = me();
  const props = [...(b.proposals ?? [])];
  const p = props[idx];
  if (!p) return;
  if (p.by === uid) fail('No puedes confirmar tu propio resultado');
  if (p.confirms.includes(uid)) fail('Ya lo has confirmado');
  props[idx] = { ...p, confirms: [...p.confirms, uid] };
  await backend.update('bets', b.id, { proposals: props });
  if (proposalAccepted(b, props[idx]) && props.length === 1) await settleBet(b.id, p.optionId, 'confirmado');
}

export function canVote(b: Bet, now = Date.now()) {
  if (b.status === 'resolved' || b.status === 'cancelled' || b.status === 'rejected' || b.status === 'pending') return false;
  if (b.kind === 'votacion') return false;
  if (b.status === 'voting') return true;
  const first = b.proposals?.[0]?.at;
  const since = first ?? b.closesAt;
  return now > b.closesAt && now - since > ECO.voteAfterHours * HOUR;
}

export async function voteResult(b: Bet, optionId: string) {
  const uid = me();
  const votes = { ...(b.votes ?? {}), [uid]: optionId };
  const patch: any = { [`votes.${uid}`]: optionId };
  if (b.status !== 'voting') { patch.status = 'voting'; patch.votingSince = Date.now(); }
  await backend.update('bets', b.id, patch);
  const n = S().users.length;
  const count = Object.values(votes).filter((v) => v === optionId).length;
  if (count > n / 2) await settleBet(b.id, optionId, 'votación');
}

export async function closeVote(b: Bet) {
  const votes = Object.values(b.votes ?? {});
  if (!votes.length) fail('Nadie ha votado todavía');
  const n = S().users.length;
  if (votes.length < n && Date.now() - (b.votingSince ?? 0) < 24 * HOUR) fail('La votación se puede cerrar a las 24 horas o cuando hayan votado todos');
  const counts: Record<string, number> = {};
  votes.forEach((v) => (counts[v] = (counts[v] || 0) + 1));
  const max = Math.max(...Object.values(counts));
  const top = Object.keys(counts).filter((k) => counts[k] === max);
  const win = top.length === 1 ? top[0] : pick(top, seeded(b.id));
  await settleBet(b.id, win, 'votación');
}

export async function roundVote(b: Bet, target: string) {
  const uid = me();
  const q = S().quedadas.find((x) => x.id === b.quedadaId);
  if (!q?.members.includes(uid)) fail('Solo votan los que están en la quedada');
  if (Date.now() > b.closesAt) fail('La votación ya ha cerrado');
  await backend.update('bets', b.id, { [`roundVotes.${uid}`]: target });
}

export async function finishRound(b: Bet) {
  if (Date.now() < b.closesAt) fail('Todavía se está votando');
  const votes = Object.values(b.roundVotes ?? {});
  if (!votes.length) fail('Nadie ha votado');
  const counts: Record<string, number> = {};
  votes.forEach((v) => (counts[v] = (counts[v] || 0) + 1));
  const max = Math.max(...Object.values(counts));
  const top = Object.keys(counts).filter((k) => counts[k] === max);
  const win = top.length === 1 ? top[0] : pick(top, seeded(b.id));
  await settleBet(b.id, win, 'votación de la ronda');
}

export async function cancelBet(b: Bet) {
  const s = S();
  const uid = me();
  const stakes = s.stakes.filter((x) => x.betId === b.id && !x.settled);
  const isAdmin = !!s.me?.isAdmin;
  if (b.creator !== uid && !isAdmin) fail('Solo la puede anular quien la creó');
  if (stakes.some((x) => x.amount > 0) && !isAdmin) fail('Ya hay monedas apostadas: solo Alvaro puede anularla');
  await backend.tx(async (t) => {
    const bet = (await t.get('bets', b.id)) as Bet | null;
    if (!bet || bet.status === 'resolved' || bet.status === 'cancelled' || bet.status === 'rejected') fail('Esta apuesta ya está cerrada');
    const paid = bet!.kind === 'duel' && bet!.duel ? Object.entries(bet!.duel.participants).filter(([, p]) => p.paid && p.amount > 0) : [];
    const ws = await readWallets(t, s.season, [...stakes.map((x) => x.uid), ...paid.map(([u]) => u)]);
    t.update('bets', b.id, { status: 'cancelled' });
    for (const [u, p] of paid) credit(t, s.season, ws, u, p.amount);
    for (const st of stakes) {
      t.update('stakes', st.id, { settled: true, payout: st.amount, refunded: true });
      credit(t, s.season, ws, st.uid, st.amount);
    }
  });
  await feedAdd(`Anulada: ${b.title}`, 'anulada', { betId: b.id });
}

/* ---------------- Duelos ---------------- */

/** Reparte `total` entre `n` personas: el primero pone el redondeo. */
function split(total: number, n: number) {
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => base + (i === 0 ? total - base * n : 0));
}

const names = (uids: string[]) => {
  const ns = uids.map(nameById);
  return ns.length <= 1 ? ns.join('') : `${ns.slice(0, -1).join(', ')} y ${ns.at(-1)}`;
};

/** Duelo de cualquier combinación: tu equipo (tú + compañeros) contra rivales.
 *  Cada lado pone `amount` en total, repartido a partes iguales dentro del lado. */
export async function createDuel(o: { opponents: string[]; partners: string[]; amount: number; statement: string; closesAt: number }) {
  const s = S();
  const uid = me();
  const opps = [...new Set(o.opponents)].filter((u) => u !== uid);
  const partners = [...new Set(o.partners)].filter((u) => u !== uid && !opps.includes(u));
  if (!opps.length) fail('Elige al menos un rival');
  for (const u of opps) {
    const opp = s.userMap[u];
    if (!opp) fail('Rival no válido');
    if (opp.immuneUntil && opp.immuneUntil > Date.now()) fail(`${nameOf(opp)} tiene inmunidad: no se le puede retar esta semana`);
  }
  const amount = Math.floor(o.amount);
  const sideA = [uid, ...partners];
  if (amount < 5 * Math.max(sideA.length, opps.length)) fail(`Con tanta gente, el mínimo son ${5 * Math.max(sideA.length, opps.length)} monedas por lado`);
  if (!o.statement.trim()) fail('Escribe el reto');
  const aAmts = split(amount, sideA.length);
  const bAmts = split(amount, opps.length);
  const myPart = aAmts[0];
  const participants: Record<string, any> = {};
  sideA.forEach((u, i) => (participants[u] = { side: 'A', amount: aAmts[i], accepted: u === uid, paid: u === uid }));
  opps.forEach((u, i) => (participants[u] = { side: 'B', amount: bAmts[i], accepted: false, paid: false }));
  const id = newId();
  const options: Option[] = buildOptions([{ id: 'A', label: `Gana ${names(sideA)}` }, { id: 'B', label: `Gana ${names(opps)}` }], [0.5, 0.5], ECO.spectatorMargin);
  await backend.tx(async (t) => {
    const w = await t.get('wallets', wid(s.season, uid));
    const bal = w?.balance ?? ECO.startBalance;
    if (myPart > bal) fail('No tienes tantas monedas');
    if (w) t.update('wallets', wid(s.season, uid), { balance: inc(-myPart) });
    else t.set('wallets', wid(s.season, uid), { uid, season: s.season, balance: ECO.startBalance - myPart });
    const bet: Omit<Bet, 'id'> = {
      season: s.season, kind: 'duel', title: o.statement.trim(), options, creator: uid, createdAt: Date.now(), closesAt: o.closesAt,
      status: 'pending', proposals: [], votes: {}, maxStake: ECO.spectatorMax,
      duel: { statement: o.statement.trim(), participants, counter: null, rejectedBy: null },
    };
    t.set('bets', id, bet);
  });
  await notify([...opps, ...partners], 'retos', `${nameById(uid)} te reta`, `${o.statement} · ${sideA.length} contra ${opps.length} · ${amount} monedas por lado`, `#/apuesta/${id}`);
  return id;
}

export async function duelAccept(b: Bet) {
  const s = S();
  const uid = me();
  await backend.tx(async (t) => {
    const bet = (await t.get('bets', b.id)) as Bet;
    const p = bet.duel?.participants[uid];
    if (!p || p.accepted) fail('No tienes nada que aceptar');
    if (bet.status !== 'pending') fail('Este duelo ya no está pendiente');
    if (bet.duel?.counter) fail('Hay una contraoferta pendiente');
    const w = await t.get('wallets', wid(s.season, uid));
    const bal = w?.balance ?? ECO.startBalance;
    if (p!.amount > bal) fail('No tienes tantas monedas');
    if (w) t.update('wallets', wid(s.season, uid), { balance: inc(-p!.amount) });
    else t.set('wallets', wid(s.season, uid), { uid, season: s.season, balance: ECO.startBalance - p!.amount });
    const parts = { ...bet.duel!.participants, [uid]: { ...p!, accepted: true, paid: true } };
    const all = Object.values(parts).every((x) => x.accepted);
    t.update('bets', b.id, { 'duel.participants': parts, ...(all ? { status: 'open' } : {}) } as any);
  });
  await feedAdd(`${nameById(uid)} acepta el duelo: ${b.duel?.statement}`, 'duelo', { betId: b.id });
  await notify(Object.keys(b.duel?.participants ?? {}), 'retos', 'Duelo aceptado', `${nameById(uid)} acepta: ${b.duel?.statement}`, `#/apuesta/${b.id}`);
}

export async function duelReject(b: Bet, useUnduel?: Purchase | null) {
  const s = S();
  const uid = me();
  const parts = b.duel?.participants ?? {};
  if (!parts[uid]) fail('No estás en este duelo');
  const isCreator = b.creator === uid;
  await backend.tx(async (t) => {
    const bet = (await t.get('bets', b.id)) as Bet;
    if (bet.status !== 'pending' && !(useUnduel && bet.status === 'open')) fail('Ya no se puede rechazar');
    const paid = Object.entries(bet.duel!.participants).filter(([, p]) => p.paid);
    const ws = await readWallets(t, s.season, paid.map(([u]) => u));
    for (const [u, p] of paid) credit(t, s.season, ws, u, p.amount);
    t.update('bets', b.id, { status: isCreator ? 'cancelled' : 'rejected', 'duel.rejectedBy': isCreator || useUnduel ? null : uid } as any);
    if (useUnduel) t.update('purchases', useUnduel.id, { usedAt: Date.now(), note: b.id });
  });
  if (!isCreator && !useUnduel) await feedAdd(`${nameById(uid)} se ha rajado: ${b.duel?.statement}`, 'rajado', { betId: b.id });
  await notify(Object.keys(parts), 'retos', isCreator ? 'Duelo retirado' : 'Duelo rechazado', b.duel?.statement ?? '', `#/apuesta/${b.id}`);
}

export async function duelCounter(b: Bet, amount: number) {
  const uid = me();
  if (b.duel?.participants[uid]?.side !== 'B') fail('Solo el retado puede contraofertar');
  if (Object.keys(b.duel!.participants).length > 2) fail('En los 2 contra 1 no hay contraoferta');
  amount = Math.floor(amount);
  if (amount < 10) fail('El mínimo son 10 monedas');
  await backend.update('bets', b.id, { 'duel.counter': { by: uid, amount } });
  await notify([b.creator], 'retos', 'Contraoferta', `${nameById(uid)} propone ${amount} monedas: ${b.duel?.statement}`, `#/apuesta/${b.id}`);
}

export async function duelAcceptCounter(b: Bet) {
  const s = S();
  const uid = me();
  const c = b.duel?.counter;
  if (!c || b.creator !== uid) fail('No hay contraoferta');
  await backend.tx(async (t) => {
    const bet = (await t.get('bets', b.id)) as Bet;
    const p = bet.duel!.participants[uid];
    const diff = c!.amount - p.amount;
    const w = await t.get('wallets', wid(s.season, uid));
    if (diff > (w?.balance ?? ECO.startBalance)) fail('No tienes tantas monedas');
    if (w) t.update('wallets', wid(s.season, uid), { balance: inc(-diff) });
    else t.set('wallets', wid(s.season, uid), { uid, season: s.season, balance: ECO.startBalance - diff });
    const parts: Record<string, any> = {};
    for (const [u, x] of Object.entries(bet.duel!.participants)) parts[u] = { ...x, amount: c!.amount };
    t.update('bets', b.id, { 'duel.participants': parts, 'duel.counter': null } as any);
  });
  await notify([c!.by], 'retos', 'Contraoferta aceptada', `Acepta tus ${c!.amount}. Te falta aceptar el duelo.`, `#/apuesta/${b.id}`);
}

/* ---------------- Quedadas ---------------- */

export const QUEDADA_RADIUS = 300;
export const SLOT_OPTIONS = 5;
export const SLOT_VOTE_MINUTES = 3;

const activeQ = (q: Quedada) => !q.endedAt && Date.now() - q.startedAt < 12 * HOUR;

export async function joinOrStartQuedada(pos: { lat: number; lng: number }) {
  const s = S();
  const uid = me();
  const near = s.quedadas.find((q) => activeQ(q) && distanceM(q, pos) <= QUEDADA_RADIUS);
  if (near) {
    if (!near.members.includes(uid)) {
      await backend.update('quedadas', near.id, { members: push(uid) });
      await notify(near.members, 'quedada', 'Quedada', `${nameById(uid)} se ha unido`, '#/quedada');
    }
    return near.id;
  }
  const id = newId();
  const q: Omit<Quedada, 'id'> = { day: dayId(), lat: pos.lat, lng: pos.lng, startedBy: uid, startedAt: Date.now(), members: [uid], launched: 0, extra: 0, endedAt: null, slots: {} };
  await backend.set('quedadas', id, q);
  await feedAdd(`${nameById(uid)} ha empezado una quedada`, 'quedada');
  await notify('all', 'quedada', 'Quedada en marcha', `${nameById(uid)} ha abierto la quedada. Únete desde la app si estás ahí.`, '#/quedada');
  return id;
}

export async function endQuedada(q: Quedada) {
  if (!q.members.includes(me())) fail('Tienes que estar en la quedada');
  await backend.update('quedadas', q.id, { endedAt: Date.now() });
  await feedAdd(`${nameById(me())} ha terminado la quedada`, 'quedada');
}

/** Cuántas apuestas se pueden votar esta noche (3 + las extra de la tienda). */
export function quedadaSlotsTotal(q: Quedada) {
  return ECO.quedadaPerNight + (q.extra || 0);
}
export function quedadaLeft(q: Quedada) {
  return quedadaSlotsTotal(q) - Object.keys(q.slots ?? {}).length;
}

/** Abre la votación de la apuesta n: 5 preguntas al azar entre las plantillas. */
export async function openSlot(q: Quedada, n: number) {
  const uid = me();
  if (!q.members.includes(uid)) fail('Tienes que estar en la quedada');
  if (n < 1 || n > quedadaSlotsTotal(q)) fail('Ya se han usado las apuestas de esta noche');
  const used = new Set(Object.values(q.slots ?? {}).flatMap((x) => x.options));
  const pool = QUEDADA_TEMPLATES.filter((t) => !t.votacion && !used.has(t.id) && (q.members.length >= 2 || t.opts !== 'people'));
  const options = shuffle(pool, seeded(`${q.id}-${n}-${Date.now()}`)).slice(0, SLOT_OPTIONS).map((t) => t.id);
  await backend.tx(async (t) => {
    const cur = (await t.get('quedadas', q.id)) as Quedada | null;
    if (!cur) fail('No encuentro la quedada');
    if (cur!.slots?.[String(n)]) fail('Esa votación ya está abierta');
    t.update('quedadas', q.id, { [`slots.${n}`]: { options, votes: {}, openedAt: Date.now(), by: uid, betId: null } });
  });
  await notify(q.members, 'quedada', `Apuesta ${n} de la noche`, 'Vota cuál de las 5 preguntas se juega', '#/quedada');
}

export function slotCanClose(q: Quedada, n: number, now = Date.now()) {
  const sl = q.slots?.[String(n)];
  if (!sl || sl.betId) return false;
  return Object.keys(sl.votes).length >= q.members.length || now - sl.openedAt >= SLOT_VOTE_MINUTES * 60000;
}

export async function voteSlot(q: Quedada, n: number, tplId: string) {
  const uid = me();
  if (!q.members.includes(uid)) fail('Solo votan los que están en la quedada');
  const sl = q.slots?.[String(n)];
  if (!sl || sl.betId) fail('Esta votación ya está cerrada');
  await backend.update('quedadas', q.id, { [`slots.${n}.votes.${uid}`]: tplId });
  const votes = { ...sl!.votes, [uid]: tplId };
  if (Object.keys(votes).length >= q.members.length) await closeSlot({ ...q, slots: { ...q.slots, [String(n)]: { ...sl!, votes } } }, n);
}

/** Cierra la votación: gana la pregunta más votada y se lanza la apuesta. */
export async function closeSlot(q: Quedada, n: number) {
  const sl = q.slots?.[String(n)];
  if (!sl) fail('No hay votación');
  if (!slotCanClose(q, n)) fail(`Se cierra cuando voten todos o a los ${SLOT_VOTE_MINUTES} minutos`);
  const counts: Record<string, number> = {};
  Object.values(sl!.votes).forEach((v) => (counts[v] = (counts[v] || 0) + 1));
  const max = Math.max(0, ...Object.values(counts));
  const top = max ? Object.keys(counts).filter((k) => counts[k] === max) : sl!.options;
  const winId = top.length === 1 ? top[0] : pick(top, seeded(`${q.id}-${n}`));
  const tpl = QUEDADA_TEMPLATES.find((t) => t.id === winId)!;
  const betId = `${q.id}_s${n}`; // id fijo: aunque dos móviles cierren a la vez, sale una sola apuesta
  const key = `${q.id}-${n}`;
  if (closingSlots.has(key)) return null;
  closingSlots.add(key);
  try {
  const ok = await backend.tx(async (t) => {
    const cur = (await t.get('quedadas', q.id)) as Quedada | null;
    if (!cur || cur.slots?.[String(n)]?.betId) return false;
    t.update('quedadas', q.id, { [`slots.${n}.betId`]: betId, launched: inc(1) });
    return true;
  });
  if (!ok) return null;
  await launchTemplate(q, tpl, betId);
  return betId;
  } finally { closingSlots.delete(key); }
}
const closingSlots = new Set<string>();

export async function launchTemplate(q: Quedada, tpl: Template, betId?: string) {
  const uid = me();
  if (!q.members.includes(uid)) fail('Tienes que estar en la quedada');
  if (q.members.length < 2 && tpl.opts === 'people') fail('Hace falta que se unan más a la quedada');
  const items = optionItems(tpl.opts, q.members, tpl.opts === 'people' && !tpl.votacion);
  let title = tpl.title;
  if (tpl.id === 'cancion') title = `¿Sonará esta noche en un bar «${pick(CANCIONES, seeded(betId ?? q.id))}»?`;
  return createBet({
    id: betId, title, items, kind: tpl.votacion ? 'votacion' : 'quedada', closesAt: Date.now() + ECO.liveMinutes * 60000,
    templateId: tpl.id, quedadaId: q.id, maxStake: ECO.quedadaMax, freePrize: ECO.freePrize,
  });
}

/* ---------------- Juegos en directo (quedada) ---------------- */

export const LIVE_PRIZE = 10; // monedas por jugador que pone la casa

export async function createLive(q: Quedada, type: LiveGame['type'], opts: { q?: string; unit?: string; hint?: boolean } = {}) {
  const uid = me();
  if (!q.members.includes(uid)) fail('Tienes que estar en la quedada');
  if (q.members.length < (type === 'impostor' || type === 'mision' ? 3 : 2)) fail(type === 'impostor' || type === 'mision' ? 'Hacen falta al menos 3 en la quedada' : 'Hacen falta al menos 2 en la quedada');
  const id = newId();
  const base = { day: dayId(), quedadaId: q.id, type, by: uid, createdAt: Date.now(), players: [...q.members], status: 'playing' as const };
  let g: Omit<LiveGame, 'id'>;
  if (type === 'precio') {
    if (!opts.q?.trim()) fail('Elige o escribe la pregunta');
    g = { ...base, q: opts.q!.trim(), unit: opts.unit ?? '', guesses: {}, real: null, winners: [] };
  } else if (type === 'reflejos') {
    g = { ...base, delayMs: 2500 + Math.floor(Math.random() * 4500), goAt: null, times: {} };
  } else if (type === 'mision') {
    const open = S().live.find((x) => x.type === 'mision' && x.quedadaId === q.id && x.status !== 'done');
    if (open) return open.id;
    g = { ...base, missions: {}, accusations: [], checks: {} };
  } else {
    const used = new Set(S().live.filter((x) => x.type === 'impostor').map((x) => x.word));
    const pool = impostorWords().filter((w) => !used.has(w.word));
    const w = pick(pool.length ? pool : impostorWords());
    g = { ...base, word: w.word, cat: w.cat, hint: !!opts.hint, impostor: pick(q.members), starter: pick(q.members), votes: {}, caught: null };
  }
  await backend.set('live', id, g);
  const names: Record<string, string> = { precio: 'El Precio Justo', reflejos: 'Reflejos', impostor: 'Impostor', mision: 'Misión secreta' };
  await notify(q.members, 'quedada', `🎲 ${names[type]}`, `${nameById(uid)} ha lanzado un juego. ¡Entra ya!`, `#/directo/${id}`);
  return id;
}

async function payLive(g: LiveGame, coins: Record<string, number>, patch: Record<string, any>) {
  const s = S();
  return backend.tx(async (t) => {
    const cur = (await t.get('live', g.id)) as LiveGame | null;
    if (!cur || cur.status === 'done') return false;
    const ws = await readWallets(t, s.season, Object.keys(coins));
    const today = dayId();
    const paid: Record<string, number> = {};
    for (const [u, c] of Object.entries(coins)) {
      const w = ws[u];
      const earned = w?.liveDay === today ? w.liveEarned || 0 : 0;
      const give = c < 0 ? c : Math.max(0, Math.min(c, ECO.liveDailyCap - earned));
      paid[u] = give;
      credit(t, s.season, ws, u, give);
      if (ws[u]) t.update('wallets', wid(s.season, u), { liveDay: today, liveEarned: earned + Math.max(0, give) });
    }
    t.update('live', g.id, { ...patch, status: 'done', coins: paid });
    return true;
  });
}

/* El Precio Justo */
export async function precioGuess(g: LiveGame, n: number) {
  if (g.status !== 'playing') fail('Ya está cerrado');
  if (!g.players.includes(me())) fail('No estabas cuando empezó');
  if (!isFinite(n)) fail('Pon un número');
  await backend.update('live', g.id, { [`guesses.${me()}`]: n });
}
export async function precioResolve(g: LiveGame, real: number) {
  if (!isFinite(real)) fail('Pon el número de verdad');
  const gs = Object.entries(g.guesses ?? {});
  if (gs.length < 2) fail('Tienen que responder al menos 2');
  const best = Math.min(...gs.map(([, v]) => Math.abs(v - real)));
  const winners = gs.filter(([, v]) => Math.abs(v - real) === best).map(([u]) => u);
  const prize = Math.round((LIVE_PRIZE * gs.length) / winners.length);
  const coins: Record<string, number> = {};
  winners.forEach((u) => (coins[u] = prize));
  if (await payLive(g, coins, { real, winners })) await feedAdd(`💰 El Precio Justo: «${g.q}» era ${real}${g.unit ? ' ' + g.unit : ''}. Gana ${winners.map(nameById).join(' y ')}`, 'directo');
}

/* Reflejos */
export async function reflexGo(g: LiveGame) {
  if (g.goAt) return;
  await backend.update('live', g.id, { goAt: Date.now() });
}
export async function reflexResult(g: LiveGame, ms: number) {
  if (g.status !== 'playing') return;
  if (g.times?.[me()] != null) return;
  await backend.update('live', g.id, { [`times.${me()}`]: ms });
  const times = { ...(g.times ?? {}), [me()]: ms };
  if (g.players.every((u) => times[u] != null)) await reflexFinish({ ...g, times });
}
export function reflexRanking(g: LiveGame) {
  const t = g.times ?? {};
  return [...g.players].sort((a, b) => {
    const x = t[a] == null ? 1e9 : t[a] < 0 ? 1e8 : t[a];
    const y = t[b] == null ? 1e9 : t[b] < 0 ? 1e8 : t[b];
    return x - y;
  });
}
export async function reflexFinish(g: LiveGame) {
  const r = reflexRanking(g);
  const win = r[0];
  const lose = r[r.length - 1];
  if ((g.times ?? {})[win] == null || (g.times ?? {})[win] < 0) fail('Nadie ha tocado a tiempo');
  if (await payLive(g, { [win]: LIVE_PRIZE * g.players.length }, {})) await feedAdd(`⚡ Reflejos: el más rápido ${nameById(win)} (${g.times![win]} ms). El más lento: ${nameById(lose)}`, 'directo');
}

/* Impostor */
export async function impostorToVote(g: LiveGame) {
  if (g.status !== 'playing') return;
  await backend.update('live', g.id, { status: 'voting' });
}
export async function impostorVote(g: LiveGame, target: string) {
  const uid = me();
  if (!g.players.includes(uid)) fail('No juegas en esta');
  if (target === uid) fail('No te puedes votar a ti');
  if (g.status !== 'voting') fail('Todavía no se vota');
  await backend.update('live', g.id, { [`votes.${uid}`]: target });
  const votes = { ...(g.votes ?? {}), [uid]: target };
  if (g.players.every((u) => votes[u])) await impostorResolve({ ...g, votes });
}
export async function impostorResolve(g: LiveGame) {
  const votes = Object.values(g.votes ?? {});
  if (!votes.length) fail('Nadie ha votado');
  const counts: Record<string, number> = {};
  votes.forEach((v) => (counts[v] = (counts[v] || 0) + 1));
  const max = Math.max(...Object.values(counts));
  const top = Object.keys(counts).filter((k) => counts[k] === max);
  const caught = top.length === 1 && top[0] === g.impostor;
  const coins: Record<string, number> = {};
  if (caught) g.players.filter((u) => u !== g.impostor).forEach((u) => (coins[u] = LIVE_PRIZE * 2));
  else coins[g.impostor!] = (g.hint ? LIVE_PRIZE * 2 : LIVE_PRIZE * 3) * (g.players.length - 1); // sin pista es más difícil: paga más
  if (await payLive(g, coins, { caught })) await feedAdd(`🕵️ Impostor (${g.word}): ${caught ? `pillado ${nameById(g.impostor)}` : `${nameById(g.impostor)} se ha librado`}`, 'directo');
}

/* Misión secreta */
export const MISION_MAX = 3;
export const ACCUSE_OK = 20;
export const ACCUSE_BAD = -10;

export async function misionDraw(g: LiveGame, lvl: 1 | 2 | 3) {
  const uid = me();
  const q = S().quedadas.find((x) => x.id === g.quedadaId);
  if (!q?.members.includes(uid)) fail('Tienes que estar en la quedada');
  await backend.tx(async (t) => {
    const cur = (await t.get('live', g.id)) as LiveGame | null;
    if (!cur || cur.status !== 'playing') fail('El juego ya ha terminado');
    const mine = cur!.missions?.[uid] ?? [];
    if (mine.some((x) => x.state === 'active')) fail('Primero cumple la que tienes');
    if (mine.length >= MISION_MAX) fail(`Ya has tenido ${MISION_MAX} misiones esta noche`);
    const used = new Set(Object.values(cur!.missions ?? {}).flat().map((x) => x.m));
    const pool = MISIONES.map((x, i) => ({ ...x, i })).filter((x) => x.lvl === lvl && !used.has(x.i));
    if (!pool.length) fail('No quedan misiones de ese nivel');
    const m = pick(pool);
    const patch: any = { [`missions.${uid}`]: [...mine, { m: m.i, lvl, state: 'active', at: Date.now(), doneAt: null, burnedBy: null }] };
    if (!cur!.players.includes(uid)) patch.players = [...cur!.players, uid];
    t.update('live', g.id, patch);
  });
}

export async function misionDone(g: LiveGame) {
  const uid = me();
  await backend.tx(async (t) => {
    const cur = (await t.get('live', g.id)) as LiveGame | null;
    if (!cur || cur.status !== 'playing') fail('El juego ya ha terminado');
    const mine = [...(cur!.missions?.[uid] ?? [])];
    const i = mine.findIndex((x) => x.state === 'active');
    if (i < 0) fail('No tienes ninguna misión activa');
    mine[i] = { ...mine[i], state: 'done', doneAt: Date.now() };
    t.update('live', g.id, { [`missions.${uid}`]: mine });
  });
}

/** Las 4 opciones que ve quien acusa: la misión de verdad y 3 del mismo nivel (siempre las mismas para esa misión). */
export function accuseOptions(slot: MisionSlot) {
  const rnd = seeded(`acusar-${slot.m}-${slot.at}`);
  const others = shuffle(MISIONES.map((x, i) => ({ ...x, i })).filter((x) => x.lvl === slot.lvl && x.i !== slot.m), rnd).slice(0, 3).map((x) => x.i);
  return shuffle([slot.m, ...others], rnd);
}

export async function misionAccuse(g: LiveGame, target: string, guess: number) {
  const uid = me();
  if (target === uid) fail('No te puedes acusar a ti');
  let ok = false;
  await backend.tx(async (t) => {
    const cur = (await t.get('live', g.id)) as LiveGame | null;
    if (!cur || cur.status !== 'playing') fail('El juego ya ha terminado');
    const list = [...(cur!.missions?.[target] ?? [])];
    const n = list.findIndex((x) => x.state === 'active');
    if (n < 0) fail(`${nameById(target)} no tiene ninguna misión activa ahora`);
    if ((cur!.accusations ?? []).some((a) => a.by === uid && a.target === target && a.n === n)) fail('Ya le has acusado por esta misión');
    ok = list[n].m === guess;
    if (ok) list[n] = { ...list[n], state: 'burned', burnedBy: uid };
    const patch: any = { accusations: [...(cur!.accusations ?? []), { by: uid, target, n, guess, ok, at: Date.now() }] };
    if (ok) patch[`missions.${target}`] = list;
    t.update('live', g.id, patch);
  });
  await notify([target], 'quedada', '🎯 Misión secreta', ok ? `${nameById(uid)} te ha pillado la misión` : `${nameById(uid)} ha intentado pillarte y ha fallado`, `#/directo/${g.id}`);
  return ok;
}

export async function misionReveal(g: LiveGame) {
  if (g.status !== 'playing') return;
  await backend.update('live', g.id, { status: 'review' });
  await notify(g.players, 'quedada', '🎯 Misión secreta', 'Se revelan las misiones: vota si valen las cumplidas', `#/directo/${g.id}`);
}

export async function misionCheck(g: LiveGame, key: string, okVote: boolean) {
  if (g.status !== 'review') fail('Ahora no se vota');
  if (key.startsWith(me() + '_')) fail('La tuya no la votas tú');
  await backend.update('live', g.id, { [`checks.${key}.${me()}`]: okVote });
}

/** Una misión cumplida vale si no la rechaza la mayoría de los que la han votado. */
export function misionValid(g: LiveGame, key: string) {
  const v = Object.values(g.checks?.[key] ?? {});
  return v.filter((x) => !x).length <= v.length / 2;
}

export async function misionPay(g: LiveGame) {
  if (g.status !== 'review') fail('Primero hay que revelar');
  const coins: Record<string, number> = {};
  const add = (u: string, c: number) => (coins[u] = (coins[u] || 0) + c);
  for (const [u, list] of Object.entries(g.missions ?? {})) {
    list.forEach((x, n) => { if (x.state === 'done' && misionValid(g, `${u}_${n}`)) add(u, MISION_COINS[x.lvl]); });
  }
  for (const a of g.accusations ?? []) add(a.by, a.ok ? ACCUSE_OK : ACCUSE_BAD);
  if (await payLive(g, coins, {})) {
    const best = Object.entries(coins).sort((a, b) => b[1] - a[1])[0];
    await feedAdd(`🎯 Misión secreta terminada${best ? `: gana ${nameById(best[0])} (+${best[1]})` : ''}`, 'directo');
  }
}

/* ---------------- Porra ---------------- */

export async function addMatch(m: { home: string; away: string; kickoff: number; jornada: string; probs?: { h: number; d: number; a: number } | null }) {
  if (!m.home.trim() || !m.away.trim()) fail('Pon los dos equipos');
  if (m.kickoff < Date.now()) fail('El partido tiene que ser en el futuro');
  const id = newId();
  const match: Omit<Match, 'id'> = { jornada: m.jornada, home: m.home.trim(), away: m.away.trim(), kickoff: m.kickoff, probs: m.probs ?? null, result: null, proposal: null, paid: false, source: 'manual' };
  await backend.set('matches', id, match);
  await createMatchBet({ id, ...match });
  return id;
}

export async function createMatchBet(m: Match) {
  const p = m.probs ?? { h: 0.45, d: 0.27, a: 0.28 };
  const exists = await backend.get('bets', `m_${m.id}`);
  if (exists) return;
  await backend.set('bets', `m_${m.id}`, {
    season: seasonId(m.kickoff), kind: 'match', title: `${m.home} - ${m.away}`, matchId: m.id,
    options: buildOptions([{ id: '1', label: m.home }, { id: 'X', label: 'Empate' }, { id: '2', label: m.away }], [p.h, p.d, p.a]),
    creator: me(), createdAt: Date.now(), closesAt: m.kickoff, status: 'open', proposals: [], votes: {}, maxStake: null, freePrize: 0,
  });
}

export async function pickMatch(m: Match, p: '1' | 'X' | '2', hg: number | null, ag: number | null) {
  if (Date.now() >= m.kickoff) fail('El partido ya ha empezado');
  if (hg != null && ag != null) {
    const real = hg > ag ? '1' : hg < ag ? '2' : 'X';
    if (real !== p) fail('El resultado exacto no cuadra con tu 1X2');
  }
  await backend.set('picks', `${m.id}_${me()}`, { matchId: m.id, uid: me(), pick: p, hg, ag, at: Date.now(), season: seasonId(m.kickoff) });
}

export async function proposeScore(m: Match, hg: number, ag: number) {
  const uid = me();
  if (Date.now() < m.kickoff + 100 * 60000) fail('Espera a que termine el partido');
  const pr = m.proposal;
  if (pr && pr.hg === hg && pr.ag === ag && pr.by !== uid) {
    await backend.update('matches', m.id, { result: { hg, ag }, 'proposal.confirms': push(uid) } as any);
    await settleMatch(m.id);
    return;
  }
  await backend.update('matches', m.id, { proposal: { hg, ag, by: uid, confirms: [] } });
}

export async function settleMatch(matchId: string) {
  const s = S();
  const picks = s.picks.filter((p) => p.matchId === matchId);
  const last = ranking(s).at(-1)?.uid;
  const r = await backend.tx(async (t) => {
    const m = (await t.get('matches', matchId)) as Match | null;
    if (!m || m.paid || !m.result) return null;
    const res = m.result.hg > m.result.ag ? '1' : m.result.hg < m.result.ag ? '2' : 'X';
    const credits: Record<string, number> = {};
    const upd: [string, any][] = [];
    for (const p of picks) {
      const exact = p.hg === m.result.hg && p.ag === m.result.ag;
      const ok = p.pick === res;
      let coins = exact ? ECO.porraCoinsExact : ok ? ECO.porraCoins1x2 : 0;
      if (coins && p.uid === last) coins += Math.round(coins * ECO.rescue);
      credits[p.uid] = coins;
      upd.push([p.id, { points: exact ? 3 : ok ? 1 : 0, coins }]);
    }
    const ws = await readWallets(t, s.season, Object.keys(credits));
    t.update('matches', matchId, { paid: true });
    for (const [id, x] of upd) t.update('picks', id, x);
    for (const [u, c] of Object.entries(credits)) credit(t, s.season, ws, u, c);
    return res;
  });
  if (r) {
    const bet = s.bets.find((b) => b.id === `m_${matchId}`);
    if (bet && bet.status !== 'resolved') await settleBet(bet.id, r, 'resultado del partido');
  }
}

/* ---------------- Tienda ---------------- */

export async function buyItem(item: ShopItem) {
  const s = S();
  const uid = me();
  await backend.tx(async (t) => {
    const w = await t.get('wallets', wid(s.season, uid));
    const bal = w?.balance ?? ECO.startBalance;
    if (item.price > bal) fail('No te llega');
    if (w) t.update('wallets', wid(s.season, uid), { balance: inc(-item.price) });
    else t.set('wallets', wid(s.season, uid), { uid, season: s.season, balance: ECO.startBalance - item.price });
    t.set('purchases', newId(), { uid, itemId: item.id, price: item.price, boughtAt: Date.now(), usedAt: null, target: null, note: null });
  });
  await feedAdd(`${nameById(uid)} ha comprado: ${item.name}`, 'tienda');
}

export async function usePurchase(p: Purchase, opts: { target?: string | null; text?: string | null; betId?: string | null; stakeId?: string | null; color?: string | null }) {
  const s = S();
  const uid = me();
  const item = SHOP.find((i) => i.id === p.itemId)!;
  if (p.usedAt) fail('Ya está usado');
  if (item.target && !opts.target) fail('Elige a quién');
  if (item.text && item.effect && !opts.text?.trim() && item.effect !== 'photo') fail('Escribe el texto');
  const until = Date.now() + (item.days ?? 1) * DAY;
  const t = opts.target ?? null;
  switch (item.effect) {
    case 'crown': await backend.update('users', uid, { crownUntil: until }); break;
    case 'frame': await backend.update('users', uid, { frameUntil: until }); break;
    case 'immune': await backend.update('users', uid, { immuneUntil: until }); break;
    case 'nickname': await backend.update('users', t!, { nickname: { text: opts.text!.trim().slice(0, 24), until, by: uid } }); break;
    case 'headline': await backend.update('users', t!, { headline: { text: opts.text!.trim().slice(0, 80), until, by: uid } }); break;
    case 'nameColor': await backend.update('users', t!, { nameColor: { color: opts.color || pick(NAME_COLORS), until } }); break;
    case 'photo': await backend.update('users', t!, { photoUntil: { emoji: (opts.text || '🤡').trim().slice(0, 4), until, by: uid } }); break;
    case 'pin': await backend.set('meta', 'pin', { text: opts.text!.trim().slice(0, 140), by: uid, until }); break;
    case 'extraQuedada': {
      const q = myQuedada(s);
      if (!q) fail('Tienes que estar en una quedada');
      await backend.update('quedadas', q!.id, { extra: inc(1) });
      break;
    }
    case 'freeDouble': {
      const st = s.stakes.find((x) => x.id === opts.stakeId);
      if (!st || !st.free || st.settled || st.uid !== uid) fail('Elige uno de tus pronósticos gratis sin resolver');
      await backend.update('stakes', st!.id, { double: true });
      break;
    }
    case 'insurance': {
      const st = s.stakes.find((x) => x.id === opts.stakeId);
      if (!st || st.uid !== uid || !st.settled || st.payout || st.amount <= 0 || (st as any).insured) fail('Elige una apuesta perdida');
      await backend.tx(async (tx) => {
        const ws = await readWallets(tx, s.season, [uid]);
        credit(tx, s.season, ws, uid, Math.round(st!.amount / 2));
        tx.update('stakes', st!.id, { insured: true });
      });
      break;
    }
    case 'peek': if (!opts.betId) fail('Elige la apuesta'); break;
    case 'hint': case 'geoTurn': case 'unduel': break;
    default: break;
  }
  await backend.update('purchases', p.id, { usedAt: Date.now(), target: t, note: opts.text ?? opts.betId ?? opts.stakeId ?? null });
  const txt = `${nameById(uid)} usa «${item.name}»${t ? ` con ${nameById(t)}` : ''}${opts.text && item.effect !== 'pin' ? `: ${opts.text}` : ''}`;
  await feedAdd(txt, 'canje');
  await notify('all', 'tienda', item.real ? 'Premio del bote' : 'Privilegio canjeado', txt, '#/tienda');
}

export function unusedPurchase(s: State, itemId: string) {
  return s.purchases.find((p) => p.uid === s.uid && p.itemId === itemId && !p.usedAt) ?? null;
}

/* ---------------- Juegos ---------------- */

export async function earnGame(game: string, day: string, score: number, coins: number, detail: any = null) {
  const s = S();
  const uid = me();
  const id = `${game}_${day}_${uid}`;
  const last = isLast(s, uid);
  return backend.tx(async (t) => {
    if (await t.get('games', id)) fail('Ya has jugado hoy');
    const w = await t.get('wallets', wid(s.season, uid));
    const today = dayId();
    const earned = w?.gamesDay === today ? w.gamesEarned || 0 : 0;
    let give = Math.max(0, Math.min(Math.round(coins), ECO.gamesDailyCap - earned));
    if (last && give > 0) give += Math.round(give * ECO.rescue);
    t.set('games', id, { game, day, uid, score, coins: give, at: Date.now(), season: s.season, detail });
    const patch = { gamesDay: today, gamesEarned: earned + give };
    if (w) t.update('wallets', wid(s.season, uid), { ...patch, balance: inc(give) });
    else t.set('wallets', wid(s.season, uid), { uid, season: s.season, balance: ECO.startBalance + give, ...patch });
    return give;
  });
}

export function geoAuthorFor(s: State, day: string) {
  const order = [...s.users].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.id.localeCompare(b.id));
  if (!order.length) return null;
  return order[dayNumber(madridTime(day, 12)) % order.length].id;
}

export function canUploadGeo(s: State) {
  const today = s.today;
  if (s.geoRounds.some((r) => r.day === today)) return { ok: false, why: 'Hoy ya hay foto' };
  if (geoAuthorFor(s, today) === s.uid) return { ok: true, why: 'Te toca hoy' };
  if (madrid().h >= 14) return { ok: true, why: 'Nadie ha subido la de hoy: puede subirla cualquiera' };
  if (unusedPurchase(s, 'geoTurn')) return { ok: true, why: 'Tienes el privilegio de subirla fuera de turno', usesTurn: true };
  return { ok: false, why: `Hoy le toca a ${nameById(geoAuthorFor(s, today))}. Si no la sube antes de las 14:00, puede cualquiera.` };
}

export async function uploadGeo(r: { photo: string; lat: number; lng: number; date: string; phrase: string }) {
  const s = S();
  const c = canUploadGeo(s);
  if (!c.ok) fail(c.why);
  const day = dayId();
  const round: Omit<GeoRound, 'id'> = { day, author: me(), photo: r.photo, phrase: r.phrase.trim(), answer: { lat: r.lat, lng: r.lng, date: r.date }, createdAt: Date.now(), closesAt: Date.now() + 24 * HOUR, paid: false };
  await backend.set('geo', day, round);
  if ((c as any).usesTurn) { const p = unusedPurchase(s, 'geoTurn'); if (p) await backend.update('purchases', p.id, { usedAt: Date.now() }); }
  await notify('all', 'geo', 'Dónde y cuándo', `Nueva foto de ${nameById(me())}. Tienes 24 horas.`, '#/juego/geo');
}

export function geoPlaceScore(m: number) {
  return Math.round(5000 * Math.max(0, 1 - Math.log10(1 + m / 50) / Math.log10(1 + 2e7 / 50)));
}
export function geoDateScore(days: number) {
  return Math.round(5000 * Math.max(0, 1 - Math.log10(1 + days) / Math.log10(1 + 3650)));
}

export async function guessGeo(r: GeoRound, g: { lat: number; lng: number; date: string }) {
  const uid = me();
  if (r.author === uid) fail('Es tu foto');
  if (Date.now() > r.closesAt) fail('La ronda ya ha cerrado');
  const dist = distanceM(r.answer, g);
  const days = Math.round(Math.abs(Date.parse(g.date) - Date.parse(r.answer.date)) / DAY);
  const score = geoPlaceScore(dist) + geoDateScore(days);
  const id = `${r.id}_${uid}`;
  if (await backend.get('geoGuesses', id)) fail('Ya has jugado esta');
  await backend.set('geoGuesses', id, { round: r.id, uid, lat: g.lat, lng: g.lng, date: g.date, dist, days, score, at: Date.now() });
  const coins = await earnGame('geo', r.day, score, (score / 10000) * 60, { dist, days });
  return { dist, days, score, coins };
}

export async function settleGeoAuthor(r: GeoRound) {
  const s = S();
  if (r.paid || Date.now() < r.closesAt) return;
  const guesses = s.geoGuesses.filter((g) => g.round === r.id);
  const best = guesses.reduce((a, g) => Math.max(a, g.score), 0);
  const coins = guesses.length ? Math.round((1 - best / 10000) * 60) : 0;
  await backend.tx(async (t) => {
    const cur = (await t.get('geo', r.id)) as GeoRound | null;
    if (!cur || cur.paid) return;
    const ws = await readWallets(t, s.season, [r.author]);
    t.update('geo', r.id, { paid: true, authorCoins: coins });
    credit(t, s.season, ws, r.author, coins);
  });
}

/* ¿Dónde es? (foto al azar del mundo, la misma para todos cada día) */
export async function ensureWorldRound() {
  const s = S();
  const day = s.today;
  if (s.worldRounds.some((r) => r.day === day)) return;
  const ph = demoMode
    ? { photo: (await import('./demoPhoto')).DEMO_PHOTO, lat: 43.2627, lng: -2.9253, credit: 'Modo prueba', license: '—', page: '', title: 'Bilbao' }
    : await findWorldPhoto(day);
  await backend.tx(async (t) => {
    if (await t.get('world', day)) return;
    t.set('world', day, { day, ...ph, createdAt: Date.now() });
  });
}

export async function guessWorld(r: WorldRound, g: { lat: number; lng: number }) {
  const uid = me();
  const id = `${r.day}w_${uid}`;
  if (await backend.get('geoGuesses', id)) fail('Ya has jugado la de hoy');
  const dist = distanceM(r, g);
  const score = geoPlaceScore(dist);
  await backend.set('geoGuesses', id, { round: `${r.day}w`, uid, lat: g.lat, lng: g.lng, date: '', dist, days: 0, score, at: Date.now() });
  const coins = await earnGame('mundo', r.day, score, (score / 5000) * 50, { dist });
  return { dist, score, coins };
}

/* Partidas a medias: se guardan en la nube para que salir y volver no permita empezar de cero
   (ni en otro móvil). Una por juego, día y persona. */
const progId = (game: string, day: string) => `${game}_${day}_${me()}`;
export async function loadProgress<T = any>(game: string, day: string): Promise<T | null> {
  const d = await backend.get('progress', progId(game, day));
  return d ? (d.data as T) : null;
}
export async function saveProgress(game: string, day: string, data: any) {
  await backend.set('progress', progId(game, day), { game, day, uid: me(), at: Date.now(), data });
}

/* Palabra rara: al ganador de cada día (el que más puntos hizo) le cae un premio al día siguiente. */
export async function settleRara(day: string) {
  const s = S();
  if (day >= s.today || s.meta[`rara_${day}`]) return;
  const list = s.games.filter((g) => g.game === 'rara' && g.day === day);
  if (!list.length) return;
  const best = Math.max(...list.map((g) => g.score));
  if (best <= 0) return;
  const winners = list.filter((g) => g.score === best).map((g) => g.uid);
  const done = await backend.tx(async (t) => {
    if (await t.get('meta', `rara_${day}`)) return false;
    const ws = await readWallets(t, s.season, winners);
    t.set('meta', `rara_${day}`, { winners, points: best, prize: ECO.raraWinner, at: Date.now() });
    for (const u of winners) credit(t, s.season, ws, u, ECO.raraWinner);
    return true;
  });
  if (done) await feedAdd(`🦄 ${joinNames(winners.map(nameById))} ganó la Palabra rara del ${Number(day.slice(8))} con ${best} puntos (+${ECO.raraWinner})`, 'juego');
}

/* ¿Me conoces?: cada día le toca a uno, por turno. Prepara sus 5 preguntas antes de las 23:00 del día anterior. */
export function conocesAuthorFor(s: State, day: string) {
  const order = [...s.users].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.id.localeCompare(b.id));
  if (!order.length) return null;
  return order[(dayNumber(madridTime(day, 12)) + 3) % order.length].id;
}
export const conocesDeadline = (day: string) => madridTime(dayId(madridTime(day, 12) - DAY), 23, 0);

export async function saveConoces(day: string, questions: ConocesQ[]) {
  const s = S();
  const uid = me();
  if (conocesAuthorFor(s, day) !== uid) fail('No te toca');
  if (Date.now() > conocesDeadline(day)) fail('Se ha pasado la hora (las 23:00 del día anterior)');
  if (questions.length !== 5) fail('Tienen que ser 5 preguntas');
  questions.forEach((q, i) => {
    const n = `Pregunta ${i + 1}: `;
    if (!q.q.trim()) fail(`${n}falta la pregunta`);
    if (q.type === 'opciones' && (q.options?.length !== 4 || q.options.some((o) => !o.trim()) || new Set(q.options.map((o) => o.trim().toLowerCase())).size !== 4)) fail(`${n}pon 4 opciones distintas`);
    if (q.type === 'opciones' && !q.options!.includes(String(q.answer))) fail(`${n}marca la opción buena`);
    if (q.type === 'texto' && !(q.accepted?.some((a) => a.trim()))) fail(`${n}escribe al menos una respuesta buena`);
    if (q.type === 'numero' && !Number.isFinite(Number(q.answer))) fail(`${n}pon el número`);
    if (q.type === 'fecha' && !/^\d{2}-\d{2}$/.test(String(q.answer))) fail(`${n}elige el día y el mes`);
    if (q.type === 'hora' && !/^\d{2}:\d{2}$/.test(String(q.answer))) fail(`${n}pon la hora`);
    if (q.type === 'amigo' && !s.userMap[String(q.answer)]) fail(`${n}elige al amigo`);
  });
  const clean = questions.map((q) => ({
    q: q.q.trim(), type: q.type, answer: q.type === 'numero' ? Number(q.answer) : q.type === 'texto' ? q.accepted!.map((a) => a.trim()).filter(Boolean)[0] : String(q.answer),
    ...(q.type === 'opciones' ? { options: q.options!.map((o) => o.trim()) } : {}),
    ...(q.type === 'texto' ? { accepted: q.accepted!.map((a) => a.trim()).filter(Boolean) } : {}),
  }));
  const first = !(await backend.get('conoces', day));
  await backend.set('conoces', day, { day, uid, questions: clean, at: Date.now() });
  if (first) {
    await earnGame('conoces-autor', day, 0, ECO.conocesAuthor).catch(() => 0);
    await feedAdd(`🤔 ${nameById(uid)} ya ha preparado sus preguntas de ¿Me conoces? para mañana`, 'juego');
  }
}

/** ¿Está bien contestada? */
export function conocesRight(q: ConocesQ, a: any) {
  if (a == null || a === '') return false;
  switch (q.type) {
    case 'numero': return Number(a) === Number(q.answer);
    case 'hora': {
      const m = (x: string) => { const [h, mi] = String(x).split(':').map(Number); return h * 60 + mi; };
      const d = Math.abs(m(a) - m(String(q.answer)));
      return Math.min(d, 1440 - d) <= 15;
    }
    case 'texto': return matchesAny(String(a), q.accepted ?? [String(q.answer)]);
    default: return String(a) === String(q.answer);
  }
}

export async function answerConoces(r: ConocesRound, answers: any[]) {
  if (r.uid === me()) fail('Son tus preguntas');
  const hits = r.questions.filter((q, i) => conocesRight(q, answers[i])).length;
  const coins = await earnGame('conoces', r.day, hits, hits * ECO.conocesHit, { answers });
  return { hits, coins };
}

/** Días en los que al protagonista se le olvidó preparar las preguntas (desde que se juega). */
export function conocesForgotten(s: State) {
  const days = s.conoces.map((c) => c.day).sort();
  if (!days.length) return [] as { day: string; uid: string }[];
  const out: { day: string; uid: string }[] = [];
  for (let t = madridTime(days[0], 12); dayId(t) < s.today; t += DAY) {
    const d = dayId(t);
    if (!s.conoces.some((c) => c.day === d)) { const u = conocesAuthorFor(s, d); if (u) out.push({ day: d, uid: u }); }
  }
  return out.reverse();
}

/* Predicciones semanales */
export function predDeadline(week: string) { return madridTime(dayId(Date.parse(week) + DAY + 12 * HOUR), 23, 59); }
export function predPayDay(week: string) { return madridTime(dayId(Date.parse(week) + 6 * DAY + 12 * HOUR), 0, 0); }

export async function ensurePredWeek() {
  const s = S();
  if (s.predWeeks.some((p) => p.week === s.week)) return;
  const rnd = seeded(`preds-${s.week}`);
  const qs = shuffle(PRED_BANK, rnd).slice(0, 5).map((q) => ({
    q: q.q,
    options: q.options[0] === '@people' ? s.users.map((u) => u.name) : q.options,
    answer: null, by: null,
  }));
  await backend.tx(async (t) => {
    if (await t.get('preds', s.week)) return;
    t.set('preds', s.week, { week: s.week, questions: qs, paid: false });
  });
}

export async function answerPreds(week: string, answers: number[]) {
  if (Date.now() > predDeadline(week)) fail('Ya se ha cerrado: las predicciones se hacen hasta el martes por la noche');
  if (answers.some((a) => a == null || a < 0)) fail('Responde las 5');
  await backend.set('predAnswers', `${week}_${me()}`, { week, uid: me(), answers, at: Date.now() });
}

export async function setPredAnswer(pw: PredWeek, qi: number, ans: number) {
  if (Date.now() < predDeadline(pw.week)) fail('Primero tienen que cerrarse las respuestas (martes noche)');
  const qs = pw.questions.map((q, i) => (i === qi ? { ...q, answer: ans, by: me() } : q));
  await backend.update('preds', pw.id, { questions: qs });
}

export async function payPreds(pw: PredWeek) {
  const s = S();
  if (Date.now() < predPayDay(pw.week)) fail('Se reparte a partir del domingo');
  if (pw.questions.some((q) => q.answer == null)) fail('Faltan respuestas por marcar');
  const answers = s.predAnswers.filter((a) => a.week === pw.week);
  const last = ranking(s).at(-1)?.uid;
  await backend.tx(async (t) => {
    const cur = (await t.get('preds', pw.id)) as PredWeek | null;
    if (!cur || cur.paid) return;
    const credits: Record<string, number> = {};
    for (const a of answers) {
      const ok = a.answers.filter((x, i) => x === cur.questions[i].answer).length;
      let c = ok * 20 + (ok === 5 ? 50 : 0);
      if (c && a.uid === last) c += Math.round(c * ECO.rescue);
      credits[a.uid] = c;
    }
    const ws = await readWallets(t, s.season, Object.keys(credits));
    t.update('preds', pw.id, { paid: true });
    for (const a of answers) t.update('predAnswers', a.id, { coins: credits[a.uid] });
    for (const [u, c] of Object.entries(credits)) credit(t, s.season, ws, u, c);
  });
  await feedAdd('Predicciones de la semana repartidas', 'predicciones');
}

/* Casino */
export async function casinoCharge(bet: number) {
  const s = S();
  const uid = me();
  bet = Math.floor(bet);
  if (bet < 1) fail('Apuesta algo');
  if (bet > ECO.casinoMaxBet) fail(`Máximo ${ECO.casinoMaxBet} por jugada`);
  await backend.tx(async (t) => {
    const w = await t.get('wallets', wid(s.season, uid));
    const today = dayId();
    const plays = w?.casinoDay === today ? w.casinoPlays || 0 : 0;
    if (plays >= ECO.casinoPlays) fail(`Ya has hecho tus ${ECO.casinoPlays} jugadas de hoy`);
    const bal = w?.balance ?? ECO.startBalance;
    if (bet > bal) fail('No tienes tantas monedas');
    const patch = { casinoDay: today, casinoPlays: plays + 1 };
    if (w) t.update('wallets', wid(s.season, uid), { ...patch, balance: inc(-bet) });
    else t.set('wallets', wid(s.season, uid), { uid, season: s.season, balance: ECO.startBalance - bet, ...patch });
  });
}
export async function casinoPay(amount: number) {
  if (amount <= 0) return;
  const s = S();
  await backend.tx(async (t) => {
    const ws = await readWallets(t, s.season, [me()]);
    credit(t, s.season, ws, me(), Math.round(amount));
  });
}

/* ---------------- Acciones ---------------- */

export async function ensureStocks() {
  const s = S();
  for (const u of s.users) {
    if (s.stocks.some((x) => x.id === u.id)) continue;
    await backend.tx(async (t) => {
      if (await t.get('stocks', u.id)) return;
      t.set('stocks', u.id, { price: ECO.stockStart, history: [{ week: s.week, price: ECO.stockStart }], week: s.week });
    });
  }
}

export function weekActivity(s: State, uid: string, from: number, to: number) {
  const inW = (ts?: number) => ts != null && ts >= from && ts < to;
  let profit = 0;
  for (const st of s.stakes) if (st.uid === uid && st.settled && inW((st as any).settledAt)) profit += (st.payout || 0) - st.amount;
  for (const b of s.bets) {
    if (b.kind !== 'duel' || b.status !== 'resolved' || !inW(b.resolvedAt ?? undefined)) continue;
    const p = b.duel?.participants[uid];
    if (p) profit += p.side === b.result ? p.amount : -p.amount;
  }
  const quedadas = s.quedadas.filter((q) => q.members.includes(uid) && inW(q.startedAt)).length;
  const porra = s.picks.filter((p) => p.uid === uid && inW(s.matches.find((m) => m.id === p.matchId)?.kickoff)).reduce((a, p) => a + (p.points || 0), 0);
  const demand = s.trades.filter((t) => t.target === uid && inW(t.at)).reduce((a, t) => a + t.qty, 0);
  return { profit, quedadas, porra, demand };
}

export function stockChange(a: ReturnType<typeof weekActivity>) {
  const pct = a.profit / 2000 + a.quedadas * 0.03 + a.porra * 0.01 + a.demand * 0.004;
  return Math.max(-0.25, Math.min(0.25, pct));
}

export async function weeklyStocks() {
  const s = S();
  const to = Date.parse(s.week) - 1 * HOUR; // aprox. lunes 0:00 en Madrid
  for (const st of s.stocks) {
    if (st.week === s.week) continue;
    const from = Date.parse(st.week) - 1 * HOUR;
    const a = weekActivity(s, st.id, from, to);
    const next = Math.max(10, Math.round(st.price * (1 + stockChange(a))));
    await backend.tx(async (t) => {
      const cur = (await t.get('stocks', st.id)) as Stock | null;
      if (!cur || cur.week === s.week) return;
      t.update('stocks', st.id, { price: next, week: s.week, history: [...(cur.history || []), { week: s.week, price: next }].slice(-52), lastChange: next - cur.price });
    });
  }
}

export async function tradeStock(target: string, qty: number) {
  const s = S();
  const uid = me();
  qty = Math.trunc(qty);
  if (!qty) return;
  const price = priceOf(s, target);
  const hid = `${s.season}_${uid}_${target}`;
  await backend.tx(async (t) => {
    const h = await t.get('holdings', hid);
    const have = h?.qty || 0;
    if (have + qty > ECO.stockMaxQty) fail(`Máximo ${ECO.stockMaxQty} acciones de cada persona`);
    if (have + qty < 0) fail('No tienes tantas');
    const w = await t.get('wallets', wid(s.season, uid));
    const bal = w?.balance ?? ECO.startBalance;
    const cost = qty * price;
    if (cost > bal) fail('No tienes tantas monedas');
    if (w) t.update('wallets', wid(s.season, uid), { balance: inc(-cost) });
    else t.set('wallets', wid(s.season, uid), { uid, season: s.season, balance: ECO.startBalance - cost });
    const avg = have > 0 ? (h!.cost || 0) / have : price;
    const newCost = qty > 0 ? (h?.cost || 0) + cost : Math.round(avg * (have + qty));
    if (h) t.update('holdings', hid, { qty: have + qty, cost: newCost });
    else t.set('holdings', hid, { season: s.season, uid, target, qty, cost: newCost });
    t.set('trades', newId(), { season: s.season, week: s.week, uid, target, qty, price, at: Date.now() });
  });
}

/* ---------------- Temporadas ---------------- */

export async function recordSeason() {
  const s = S();
  const prev = prevSeasonId(s.season);
  if (s.seasons.some((x) => x.id === prev) || !s.prevWallets.length) return;
  // Igual que el ranking del mes: saldo + acciones (a su precio al cerrar) + lo que quedó en juego.
  const rank = [...s.prevWallets].map((w) => {
    const stocks = portfolioIn(s, w.uid, prev);
    const inPlay = s.stakes.filter((x) => x.uid === w.uid && !x.settled && !x.cashedOut && x.season === prev).reduce((a, x) => a + x.amount, 0);
    return { uid: w.uid, balance: w.balance + stocks + inPlay, cash: w.balance, stocks, inPlay };
  }).sort((a, b) => b.balance - a.balance);
  const created = await backend.tx(async (t) => {
    if (await t.get('seasons', prev)) return false;
    t.set('seasons', prev, { champion: rank[0].uid, ranking: rank, at: Date.now() });
    return true;
  });
  if (created) await feedAdd(`${nameById(rank[0].uid)} es campeón de ${seasonName(prev)}: título, trofeo, primera ronda pagada del bote y elige el plan del primer sábado`, 'campeon');
}

/* ---------------- Administrador ---------------- */

function needAdmin() { if (!S().me?.isAdmin) fail('Solo el administrador'); }

/** mode: give = sumar, take = restar, set = dejar el saldo exacto. */
export async function adminAdjust(uid: string, amount: number, mode: 'give' | 'take' | 'set', reason: string, announce: boolean) {
  needAdmin();
  const s = S();
  amount = Math.round(amount);
  if (!isFinite(amount) || amount < 0) fail('Pon una cantidad válida');
  let delta = 0;
  await backend.tx(async (t) => {
    const w = await t.get('wallets', wid(s.season, uid));
    const bal = w?.balance ?? ECO.startBalance;
    delta = mode === 'give' ? amount : mode === 'take' ? -amount : amount - bal;
    if (w) t.update('wallets', wid(s.season, uid), { balance: inc(delta) });
    else t.set('wallets', wid(s.season, uid), { uid, season: s.season, balance: ECO.startBalance + delta });
  });
  if (announce && delta) await feedAdd(`👑 El admin ${delta > 0 ? `da ${delta}` : `quita ${-delta}`} monedas a ${nameById(uid)}${reason.trim() ? `: ${reason.trim()}` : ''}`, 'admin');
  return delta;
}

/** Quitar acciones a alguien. refund: 'value' = se le paga lo que valen hoy, 'cost' = lo que pagó, 'none' = se pierden. */
export async function adminRemoveHolding(hid: string, refund: 'value' | 'cost' | 'none') {
  needAdmin();
  const s = S();
  let back = 0, who = '';
  await backend.tx(async (t) => {
    const h = (await t.get('holdings', hid)) as Holding | null;
    if (!h || !h.qty) fail('Ya no tiene esas acciones');
    who = h!.uid;
    back = refund === 'value' ? h!.qty * priceOf(s, h!.target) : refund === 'cost' ? Math.round(h!.cost || 0) : 0;
    const ws = await readWallets(t, s.season, [h!.uid]);
    t.update('holdings', hid, { qty: 0, cost: 0 });
    credit(t, s.season, ws, h!.uid, back);
  });
  return back ? `Quitadas. Le devuelves ${back} a ${nameById(who)}` : 'Quitadas sin devolver nada';
}

/** Quitar una apuesta concreta de alguien (aunque siga abierta). refund = devolverle lo apostado o no. */
export async function adminRemoveStake(stakeId: string, refund: boolean) {
  needAdmin();
  const s = S();
  let back = 0, who = '';
  await backend.tx(async (t) => {
    const st = (await t.get('stakes', stakeId)) as Stake | null;
    if (!st || st.settled || st.cashedOut) fail('Esa apuesta ya no está en juego');
    who = st!.uid;
    back = refund ? st!.amount : 0;
    const ws = await readWallets(t, s.season, [st!.uid]);
    t.update('stakes', stakeId, { settled: true, payout: back, refunded: refund, removedByAdmin: true, settledAt: Date.now() });
    credit(t, s.season, ws, st!.uid, back);
  });
  return back ? `Quitada. Le devuelves ${back} a ${nameById(who)}` : 'Quitada sin devolver nada';
}

export async function adminSaveConfig(cfg: { eco: Record<string, number>; features: Record<string, boolean> }) {
  needAdmin();
  await backend.set('meta', 'config', { ...cfg, by: me(), at: Date.now() });
}

export async function adminSetAdmin(uid: string, on: boolean) {
  needAdmin();
  if (uid === me() && !on) fail('No te quites el admin a ti mismo');
  await backend.update('users', uid, { isAdmin: on });
}

export async function adminDelivered(p: Purchase) {
  needAdmin();
  await backend.update('purchases', p.id, { deliveredAt: Date.now() });
}

export async function adminResolve(b: Bet, optionId: string) {
  needAdmin();
  await settleBet(b.id, optionId, 'administrador');
}

/* ---------------- Arreglos concretos ---------------- */

export type StuckStake = { st: Stake; bet: Bet | null; why: 'anulada' | 'rechazada' | 'resuelta' | 'no existe' };

/** Monedas «en juego» que ya no deberían estarlo: la apuesta está anulada, resuelta o ya no existe. */
export function stuckStakes(s: State): StuckStake[] {
  const out: StuckStake[] = [];
  for (const st of s.stakes) {
    if (st.settled || st.cashedOut) continue;
    const bet = s.bets.find((b) => b.id === st.betId) ?? null;
    if (!bet) out.push({ st, bet, why: 'no existe' });
    else if (bet.status === 'cancelled') out.push({ st, bet, why: 'anulada' });
    else if (bet.status === 'rejected') out.push({ st, bet, why: 'rechazada' });
    else if (bet.status === 'resolved') out.push({ st, bet, why: 'resuelta' });
  }
  return out;
}

/** Lo que tiene alguien en juego ahora mismo (apuestas y duelos), para enseñarlo desglosado. */
export function inPlayOf(s: State, uid: string) {
  const stakes = s.stakes.filter((x) => x.uid === uid && !x.settled && !x.cashedOut && x.season === s.season);
  const stuck = new Set(stuckStakes(s).map((x) => x.st.id));
  return stakes.map((st) => ({ st, bet: s.bets.find((b) => b.id === st.betId) ?? null, stuck: stuck.has(st.id) }));
}

/** Arregla una apuesta individual atascada: si la apuesta se anuló o no existe, devuelve lo apostado;
 *  si se resolvió, paga lo que tocaba. Solo toca ese registro. */
export async function repairStake(stakeId: string) {
  needAdmin();
  const s = S();
  let msg = '';
  await backend.tx(async (t) => {
    const st = (await t.get('stakes', stakeId)) as Stake | null;
    if (!st || st.settled || st.cashedOut) { msg = 'Ya estaba bien'; return; }
    const bet = (await t.get('bets', st.betId)) as Bet | null;
    const ws = await readWallets(t, s.season, [st.uid]);
    if (!bet || bet.status === 'cancelled' || bet.status === 'rejected') {
      t.update('stakes', stakeId, { settled: true, payout: st.amount, refunded: true, settledAt: Date.now() });
      credit(t, s.season, ws, st.uid, st.amount);
      msg = st.amount ? `Devueltas ${st.amount} a ${nameById(st.uid)}` : 'Arreglada';
    } else if (bet.status === 'resolved' && bet.result) {
      const won = st.optionId === bet.result;
      const pay = won ? (st.free ? (bet.freePrize || ECO.freePrize) * ((st as any).double ? 2 : 1) : payoutFor(st.amount, st.odds, false)) : 0;
      t.update('stakes', stakeId, { settled: true, payout: pay, settledAt: Date.now(), won });
      credit(t, s.season, ws, st.uid, pay);
      msg = pay ? `Pagadas ${pay} a ${nameById(st.uid)}` : 'Arreglada (había perdido)';
    } else {
      fail('Esa apuesta sigue abierta: no está atascada');
    }
  });
  return msg;
}

export async function repairAllStakes() {
  needAdmin();
  const list = stuckStakes(S());
  let n = 0;
  for (const x of list) { await repairStake(x.st.id); n++; }
  return n;
}

/** Quedadas de días anteriores que se quedaron sin terminar. */
export function staleQuedadas(s: State) {
  return s.quedadas.filter((q) => !q.endedAt && q.day < s.today);
}
export async function adminEndQuedada(id: string) {
  needAdmin();
  await backend.update('quedadas', id, { endedAt: Date.now() });
}

/** Borra los avisos guardados de una persona (por si tiene móviles viejos). Tendrá que volver a activarlos. */
export async function adminClearTokens(uid: string) {
  needAdmin();
  await backend.update('users', uid, { tokens: [] });
}

/* ---------------- Trabajos pendientes al abrir ---------------- */

/** Los lunes: anuncia en el muro los ganadores de la semana anterior (una sola vez). */
async function announceWeekly() {
  const s = S();
  const prev = shiftWeek(s.week, -1);
  if (s.meta[`semana_${prev}`]) return;
  const boards = weeklyBoards(s, prev).filter((b) => b.rows.length);
  if (!boards.length) return;
  const created = await backend.tx(async (t) => {
    if (await t.get('meta', `semana_${prev}`)) return false;
    t.set('meta', `semana_${prev}`, { at: Date.now() });
    return true;
  });
  if (!created) return;
  const txt = boards.map((b) => `${b.em} ${b.name}: ${joinNames(winnersOf(b).map(nameById))}`).join(' · ');
  await feedAdd(`🏆 Ganadores de la semana: ${txt}`, 'semana');
}

let running = false;
export async function runLazyJobs() {
  const s = S();
  if (running || !s?.uid || !s.me) return;
  running = true;
  try {
    const jobs: (() => Promise<any>)[] = [
      () => recordSeason(),
      () => announceWeekly(),
      () => ensureStocks(),
      () => weeklyStocks(),
      () => ensurePredWeek(),
      ...s.matches.filter((m) => m.result && !m.paid).map((m) => () => settleMatch(m.id)),
      ...s.geoRounds.filter((r) => !r.paid && Date.now() > r.closesAt).map((r) => () => settleGeoAuthor(r)),
      ...[1, 2, 3].map((k) => dayId(Date.now() - k * DAY)).map((d) => () => settleRara(d)),
      ...s.matches.filter((m) => !s.bets.some((b) => b.id === `m_${m.id}`) && m.kickoff > Date.now()).map((m) => () => createMatchBet(m)),
    ];
    for (const j of jobs) { try { await j(); } catch (e) { console.warn(e); } }
  } finally { running = false; }
}

export { oddsFor, SHOP, QUEDADA_TEMPLATES };
