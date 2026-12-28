export type User = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  isAdmin?: boolean;
  createdAt?: number;
  tokens?: string[];
  lastPush?: { at: number; title: string; ok: number; fail: number; err: string } | null;
  notif?: Record<string, boolean>;
  // efectos de la tienda
  crownUntil?: number;
  frameUntil?: number;
  nickname?: { text: string; until: number; by: string } | null;
  nameColor?: { color: string; until: number } | null;
  headline?: { text: string; until: number; by: string } | null;
  photoUntil?: { emoji: string; until: number; by: string } | null;
  immuneUntil?: number;
};

export type Wallet = {
  id: string; // season_uid
  uid: string;
  season: string;
  balance: number;
  lastDaily?: string;
  lastWeekly?: string;
  gamesDay?: string;
  gamesEarned?: number;
  casinoDay?: string;
  casinoPlays?: number;
  liveDay?: string;
  liveEarned?: number;
};

export type Option = { id: string; label: string; prob: number; odds: number; note?: string };

export type BetKind = 'normal' | 'quedada' | 'votacion' | 'duel' | 'match' | 'reto';
export type BetStatus = 'open' | 'voting' | 'resolved' | 'cancelled' | 'pending' | 'rejected';

export type Proposal = { optionId: string; by: string; at: number; confirms: string[] };

export type DuelSide = 'A' | 'B';
export type DuelParticipant = { side: DuelSide; amount: number; accepted: boolean; paid: boolean };

export type Bet = {
  id: string;
  season: string;
  kind: BetKind;
  title: string;
  options: Option[];
  creator: string;
  createdAt: number;
  closesAt: number;
  status: BetStatus;
  aboutUid?: string | null;
  secret?: boolean;
  templateId?: string | null;
  quedadaId?: string | null;
  freePrize?: number;
  maxStake?: number | null;
  manualOdds?: boolean; // cuotas puestas a mano por el administrador
  proposals?: Proposal[];
  votes?: Record<string, string>;
  votingSince?: number | null;
  result?: string | null;
  resolvedAt?: number | null;
  // duelos
  duel?: {
    statement: string;
    participants: Record<string, DuelParticipant>;
    counter?: { by: string; amount: number } | null;
    rejectedBy?: string | null;
  } | null;
  matchId?: string | null;
  // votación de la ronda
  roundVotes?: Record<string, string>;
};

export type Stake = {
  id: string;
  season: string;
  betId: string;
  uid: string;
  optionId: string;
  amount: number; // 0 = pronóstico gratis
  odds: number;
  free?: boolean;
  createdAt: number;
  settled?: boolean;
  payout?: number;
  cashedOut?: boolean;
};

export type Quedada = {
  id: string;
  day: string;
  lat: number;
  lng: number;
  startedBy: string;
  startedAt: number;
  members: string[];
  launched: number;
  extra?: number;
  endedAt?: number | null;
  slots?: Record<string, QuedadaSlot>;
};

/** Una de las 3 apuestas de la noche: se vota entre 5 preguntas. */
export type QuedadaSlot = { options: string[]; votes: Record<string, string>; openedAt: number; by: string; betId?: string | null };

export type WorldRound = { id: string; day: string; photo: string; lat: number; lng: number; credit: string; license: string; page: string; title: string; createdAt: number };

export type Match = {
  id: string;
  jornada: number | string;
  home: string;
  away: string;
  kickoff: number;
  probs?: { h: number; d: number; a: number } | null;
  result?: { hg: number; ag: number } | null;
  proposal?: { hg: number; ag: number; by: string; confirms: string[] } | null;
  paid?: boolean;
  source?: string;
};

export type Pick = { id: string; matchId: string; uid: string; pick: '1' | 'X' | '2'; hg?: number | null; ag?: number | null; at: number; points?: number; coins?: number };

export type Purchase = { id: string; uid: string; itemId: string; price: number; boughtAt: number; usedAt?: number | null; target?: string | null; note?: string | null; deliveredAt?: number | null };

export type FeedItem = { id: string; at: number; uid?: string; text: string; kind: string; betId?: string };

export type GeoRound = {
  id: string; // day
  day: string;
  author: string;
  photo: string;
  phrase?: string;
  answer: { lat: number; lng: number; date: string };
  createdAt: number;
  closesAt: number;
  paid?: boolean;
};

export type GeoGuess = { id: string; round: string; uid: string; lat: number; lng: number; date: string; dist: number; days: number; score: number; at: number };

export type GameResult = { id: string; game: string; day: string; uid: string; score: number; coins: number; at: number; detail?: any };

/** ¿Me conoces?: una pregunta del protagonista. answer: texto de la opción buena, «MM-DD», número, «HH:MM» o uid. */
export type ConocesQ = { q: string; type: 'opciones' | 'fecha' | 'numero' | 'hora' | 'amigo' | 'texto'; options?: string[]; answer: string | number; accepted?: string[] };
export type ConocesRound = { id: string; day: string; uid: string; questions: ConocesQ[]; at: number };

export type PredWeek = { id: string; week: string; questions: { q: string; options: string[]; answer?: number | null; by?: string | null }[]; paid?: boolean };
export type PredAnswer = { id: string; week: string; uid: string; answers: number[]; at: number; coins?: number };

export type Stock = { id: string; price: number; history: { week: string; price: number }[]; week: string };
export type Holding = { id: string; season: string; uid: string; target: string; qty: number; cost: number };
export type StockTrade = { id: string; season: string; week: string; uid: string; target: string; qty: number; price: number; at: number };

/** Juegos en directo de la quedada. */
export type LiveGame = {
  id: string;
  day: string;
  quedadaId: string;
  type: 'precio' | 'reflejos' | 'impostor' | 'mision';
  by: string;
  createdAt: number;
  players: string[];
  status: 'playing' | 'voting' | 'review' | 'done';
  coins?: Record<string, number>;
  // El Precio Justo
  q?: string; unit?: string; guesses?: Record<string, number>; real?: number | null; winners?: string[];
  // Reflejos (ms de reacción; -1 = se adelantó)
  delayMs?: number; goAt?: number | null; times?: Record<string, number>;
  // Impostor
  word?: string; cat?: string; hint?: boolean; impostor?: string; starter?: string; votes?: Record<string, string>; caught?: boolean | null;
  // Misión secreta: misiones de cada uno, acusaciones y votos de «¿vale?» (clave `${uid}_${n}` → uid → sí/no)
  missions?: Record<string, MisionSlot[]>;
  accusations?: { by: string; target: string; n: number; guess: number; ok: boolean; at: number }[];
  checks?: Record<string, Record<string, boolean>>;
};

export type MisionSlot = { m: number; lvl: 1 | 2 | 3; state: 'active' | 'done' | 'burned'; at: number; doneAt?: number | null; burnedBy?: string | null };
