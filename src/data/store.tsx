import { VOTE_ID, type ShopVote } from '../content/votoTienda';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth, demoMode } from '../firebase';
import { backend, type Doc } from './backend';
import { dayId, prevSeasonId, seasonId, weekId, DAY } from '../lib/time';
import { applyConfig } from '../lib/economy';
import type { Bet, ConocesRound, FeedItem, GameResult, GeoGuess, GeoRound, WorldRound, LiveGame, Holding, Match, Pick, PredAnswer, PredWeek, Purchase, Quedada, Stake, Stock, StockTrade, User, Wallet } from '../types';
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
  games: GameResult[];
  conoces: ConocesRound[];
  predWeeks: PredWeek[];
  predAnswers: PredAnswer[];
  votes: ShopVote[];
  stocks: Stock[];
  holdings: Holding[];
  trades: StockTrade[];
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
  const picks = useCol<Pick>('picks', on, { where: [['season', '==', season]] });
  const purchases = useCol<Purchase>('purchases', on);
  const feed = useCol<FeedItem>('feed', on, { orderDesc: 'at', limit: 60 });
  const geoRounds = useCol<GeoRound>('geo', on, { where: [['day', '>=', twoWeeksAgo]] });
  const worldRounds = useCol<WorldRound>('world', on, { where: [['day', '>=', twoWeeksAgo]] });
  const liveGames = useCol<LiveGame>('live', on, { where: [['day', '>=', weekAgo]] });
  const geoGuesses = useCol<GeoGuess>('geoGuesses', on, { where: [['round', '>=', twoWeeksAgo]] });
  const games = useCol<GameResult>('games', on, { where: [['day', '>=', dayId(now - 35 * DAY)]] });
  const conoces = useCol<ConocesRound>('conoces', on, { where: [['day', '>=', dayId(now - 35 * DAY)]] });
  const predWeeks = useCol<PredWeek>('preds', on, { where: [['week', '>=', twoWeeksAgo]] });
  const predAnswers = useCol<PredAnswer>('predAnswers', on, { where: [['week', '>=', twoWeeksAgo]] });
  const votes = useCol<ShopVote>('votes', on, { where: [['vote', '==', VOTE_ID]] });
  const stocks = useCol<Stock>('stocks', on);
  const holdings = useCol<Holding>('holdings', on, { where: [['season', '>=', prevSeason]] });
  const trades = useCol<StockTrade>('trades', on, { where: [['season', '>=', prevSeason]] });
  const seasons = useCol<Doc>('seasons', on);
  const metaDocs = useCol<Doc>('meta', on);
  const historyDocs = useCol<Doc>('history', on);
  void yesterday;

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
      feed, geoRounds, worldRounds, live: [...liveGames].sort((a, b) => b.createdAt - a.createdAt), geoGuesses, games, conoces, predWeeks, predAnswers, votes, stocks, holdings, trades, seasons, meta, history,
    };
  }, [authReady, uid, users, season, today, week, now, wallets, prevWallets, betsCur, betsPrev, stakesCur, stakesPrev, quedadas, matches, picks, purchases, feed, geoRounds, worldRounds, liveGames, geoGuesses, games, conoces, predWeeks, predAnswers, votes, stocks, holdings, trades, seasons, metaDocs, historyDocs]);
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
