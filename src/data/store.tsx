import { VOTE_ID, type ShopVote } from '../content/votoTienda';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth, demoMode } from '../firebase';
import { backend, type Doc } from './backend';
import { dayId, prevSeasonId, seasonId, weekId, DAY } from '../lib/time';
import { applyConfig } from '../lib/economy';
import { shiftWeek } from '../lib/weekly';
import type { Bet, ConocesRound, FeedItem, GameResult, GeoGuess, GeoRound, WorldRound, LiveGame, Holding, Match, Pick, PredAnswer, PredWeek, Purchase, Quedada, Stake, User, Wallet } from '../types';
import { buildDemo } from './demo';
import { demoIsEmpty, demoReset } from './backend';

export type State = {
  ready: boolean;
  uid: string | null;
  me: User | null;
  users: User[];
  userMap: Record<string, User>;
  season: string;
  today: string;
  week: string;
  now: number;
  wallets: Wallet[];
  prevWallets: Wallet[];
  bets: Bet[];
  stakes: Stake[];
  quedadas: Quedada[];
  matches: Match[];
  picks: Pick[];
  purchases: Purchase[];
  feed: FeedItem[];
  geoRounds: GeoRound[];
  worldRounds: WorldRound[];
  live: LiveGame[];
  geoGuesses: GeoGuess[];
  games: GameResult[]; // esta semana y la pasada
  gamesReady: boolean; // ya están las de la semana pasada
  conoces: ConocesRound[];
  predWeeks: PredWeek[];
  predAnswers: PredAnswer[];
  votes: ShopVote[];
  holdings: Holding[];
  seasons: Doc[];
  meta: Record<string, Doc>;
  history: Record<string, Doc>;
};

type Ctx = State & {
  login(email: string, pass: string): Promise<void>;
  logout(): Promise<void>;
  actAs(uid: string): void;
};

const C = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error('sin store');
  return c;
}

/** Estado más reciente, para usar fuera de React (acciones). */
export const live: { s: State | null } = { s: null };

function useCol<T>(col: string, enabled: boolean, opts?: Parameters<typeof backend.listen>[2], deps: any[] = []): T[] {
  const [docs, setDocs] = useState<T[]>([]);
  useEffect(() => {
    if (!enabled) { setDocs([]); return; }
    return backend.listen(col, (d) => setDocs(d as T[]), opts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, col, JSON.stringify(opts), ...deps]);
  return docs;
}

/** Partidas de la semana pasada: ya no cambian, así que se leen una vez y se guardan en el móvil.
 *  Pedirlas al servidor cada vez que se abre la app agotaba la cuota gratis de Firebase. */
const PAST_KEY = 'lmdp-partidas-pasadas';
function usePastGames(enabled: boolean, from: string, to: string): GameResult[] | null {
  const [res, setRes] = useState<{ range: string; docs: GameResult[] } | null>(null);
  const range = `${from}_${to}`;
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    if (!demoMode) {
      try {
        const saved = JSON.parse(localStorage.getItem(PAST_KEY) || 'null');
        if (saved?.range === range) { setRes(saved); return; }
      } catch { /* copia estropeada: se vuelve a pedir */ }
    }
    backend.list('games', { where: [['day', '>=', from], ['day', '<', to]] }).then((d) => {
      const got = { range, docs: d as unknown as GameResult[] };
      if (alive) setRes(got);
      // Si queda algo sin repartir (Mentes conectadas) todavía va a cambiar: no se guarda.
      if (demoMode || got.docs.some((g) => g.paid === false)) return;
      try { localStorage.setItem(PAST_KEY, JSON.stringify(got)); } catch { /* no cabe */ }
    }).catch((e) => console.warn('Partidas de la semana pasada', e));
    return () => { alive = false; };
  }, [enabled, range]);
  return res?.range === range ? res.docs : null;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (demoMode) {
      if (demoIsEmpty()) demoReset(buildDemo());
      setUid(localStorage.getItem('lmdp-demo-uid') || 'alvaro');
      setAuthReady(true);
      return;
    }
    return onAuthStateChanged(auth!, (u) => { setUid(u?.uid ?? null); setAuthReady(true); });
  }, []);

  const season = seasonId(now);
  const prevSeason = prevSeasonId(season);
  const today = dayId(now);
  const week = weekId(now);
  const on = !!uid;
  const weekAgo = dayId(now - 8 * DAY);
  const twoWeeksAgo = dayId(now - 15 * DAY);
  const yesterday = dayId(now - DAY);

  const users = useCol<User>('users', on);
  const wallets = useCol<Wallet>('wallets', on, { where: [['season', '==', season]] });
  const prevWallets = useCol<Wallet>('wallets', on, { where: [['season', '==', prevSeason]] });
  const betsCur = useCol<Bet>('bets', on, { where: [['season', '==', season]] });
  const betsPrev = useCol<Bet>('bets', on, { where: [['season', '==', prevSeason]] });
  const stakesCur = useCol<Stake>('stakes', on, { where: [['season', '==', season]] });
  const stakesPrev = useCol<Stake>('stakes', on, { where: [['season', '==', prevSeason]] });
  const quedadas = useCol<Quedada>('quedadas', on, { where: [['day', '>=', weekAgo]] });
  const matchesSince = useMemo(() => Date.now() - 20 * DAY, [today]);
  const matches = useCol<Match>('matches', on, { where: [['kickoff', '>=', matchesSince]] });
  const picks = useCol<Pick>('picks', on, { where: [['season', '>=', season]] }); // >=: la jornada puede caer ya en el mes que viene
  const purchases = useCol<Purchase>('purchases', on);
  const feed = useCol<FeedItem>('feed', on, { orderDesc: 'at', limit: 25 });
  const geoRounds = useCol<GeoRound>('geo', on, { where: [['day', '>=', twoWeeksAgo]] });
  const worldRounds = useCol<WorldRound>('world', on, { where: [['day', '>=', twoWeeksAgo]] });
  const liveGames = useCol<LiveGame>('live', on, { where: [['day', '>=', weekAgo]] });
  const geoGuesses = useCol<GeoGuess>('geoGuesses', on, { where: [['round', '>=', twoWeeksAgo]] });
  // En directo solo esta semana (los lunes también el domingo, que aún se está repartiendo).
  const liveFrom = yesterday < week ? yesterday : week;
  const lastWeek = shiftWeek(week, -1);
  const gamesNow = useCol<GameResult>('games', on, { where: [['day', '>=', liveFrom]] });
  const gamesPast = usePastGames(on, lastWeek, liveFrom);
  const games = useMemo(() => [...(gamesPast ?? []), ...gamesNow], [gamesPast, gamesNow]);
  const conoces = useCol<ConocesRound>('conoces', on, { where: [['day', '>=', dayId(now - 35 * DAY)]] });
  const predWeeks = useCol<PredWeek>('preds', on, { where: [['week', '>=', twoWeeksAgo]] });
  const predAnswers = useCol<PredAnswer>('predAnswers', on, { where: [['week', '>=', twoWeeksAgo]] });
  const votes = useCol<ShopVote>('votes', on, { where: [['vote', '==', VOTE_ID]] });
  const holdings = useCol<Holding>('holdings', on, { where: [['season', '>=', prevSeason]] });
  const seasons = useCol<Doc>('seasons', on);
  // Solo lo que se usa: en «meta» se van acumulando marcas de cada día.
  const metaMain = useCol<Doc>('meta', on, { ids: ['config', 'pin', `semana_${lastWeek}`, ...[1, 2, 3].map((k) => `rara_${dayId(now - k * DAY)}`)] });
  // Cambia cada pocos minutos y solo lo enseña el panel de administrador.
  const metaAvisos = useCol<Doc>('meta', on && !!users.find((u) => u.id === uid)?.isAdmin, { ids: ['avisos'] });
  const metaDocs = useMemo(() => [...metaMain, ...metaAvisos], [metaMain, metaAvisos]);
  const historyDocs = useCol<Doc>('history', on);

  const ref = useRef<State | null>(null);
  const state: State = useMemo(() => {
    const userMap: Record<string, User> = {};
    users.forEach((u) => (userMap[u.id] = u));
    const meta: Record<string, Doc> = {};
    metaDocs.forEach((m) => (meta[m.id] = m));
    applyConfig(meta.config);
    const history: Record<string, Doc> = {};
    historyDocs.forEach((m) => (history[m.id] = m));
    const sortedUsers = [...users].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return {
      ready: authReady,
      uid,
      me: uid ? userMap[uid] ?? null : null,
      users: sortedUsers,
      userMap,
      season, today, week, now,
      wallets, prevWallets,
      bets: [...betsCur, ...betsPrev].sort((a, b) => b.createdAt - a.createdAt),
      stakes: [...stakesCur, ...stakesPrev],
      quedadas, matches: [...matches].sort((a, b) => a.kickoff - b.kickoff), picks, purchases,
      feed, geoRounds, worldRounds, live: [...liveGames].sort((a, b) => b.createdAt - a.createdAt), geoGuesses, games, gamesReady: !!gamesPast, conoces, predWeeks, predAnswers, votes, holdings, seasons, meta, history,
    };
  }, [authReady, uid, users, season, today, week, now, wallets, prevWallets, betsCur, betsPrev, stakesCur, stakesPrev, quedadas, matches, picks, purchases, feed, geoRounds, worldRounds, liveGames, geoGuesses, games, gamesPast, conoces, predWeeks, predAnswers, votes, holdings, seasons, metaDocs, historyDocs]);
  ref.current = state;
  live.s = state;

  const ctx: Ctx = {
    ...state,
    async login(email, pass) {
      if (demoMode) return;
      await signInWithEmailAndPassword(auth!, email.trim(), pass);
    },
    async logout() {
      if (demoMode) return;
      await signOut(auth!);
    },
    actAs(id) {
      localStorage.setItem('lmdp-demo-uid', id);
      setUid(id);
    },
  };
  return <C.Provider value={ctx}>{children}</C.Provider>;
}
