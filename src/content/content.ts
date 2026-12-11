import raw from './trivial.txt?raw';

export type TriviaQ = { q: string; ok: string; bad: string[] };
export const TRIVIA: TriviaQ[] = raw.split('\n').filter(Boolean).map((l) => {
  const [q, ok, ...bad] = l.split('|');
  return { q, ok, bad };
});
