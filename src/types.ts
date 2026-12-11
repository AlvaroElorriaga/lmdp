export type User = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  isAdmin?: boolean;
  createdAt?: number;
  tokens?: string[];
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
};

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

export type Purchase = { id: string; uid: string; itemId: string; price: number; boughtAt: number; usedAt?: number | null; target?: string | null; note?: string | null };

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

export type PredWeek = { id: string; week: string; questions: { q: string; options: string[]; answer?: number | null; by?: string | null }[]; paid?: boolean };
export type PredAnswer = { id: string; week: string; uid: string; answers: number[]; at: number; coins?: number };

export type Stock = { id: string; price: number; history: { week: string; price: number }[]; week: string };
export type Holding = { id: string; season: string; uid: string; target: string; qty: number; cost: number };
export type StockTrade = { id: string; season: string; week: string; uid: string; target: string; qty: number; price: number; at: number };
