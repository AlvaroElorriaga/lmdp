import { useState } from 'react';
import { useApp } from '../data/store';
import { Top, Seg, useAct, AmountInput } from '../components/ui';
import { casinoCharge, casinoPay, walletOf, balanceOf } from '../data/actions';
import { ECO } from '../lib/economy';

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
type RBet = 'rojo' | 'negro' | 'par' | 'impar' | 'd1' | 'd2' | 'd3' | 'num';

function Ruleta({ bet }: { bet: number }) {
  const { busy, run } = useAct();
  const [kind, setKind] = useState<RBet>('rojo');
  const [num, setNum] = useState(7);
  const [res, setRes] = useState<{ n: number; win: number } | null>(null);
  const [spinning, setSpinning] = useState(false);
  const play = () => run(async () => {
    await casinoCharge(bet);
    setSpinning(true);
    await new Promise((r) => setTimeout(r, 900));
    const n = Math.floor(Math.random() * 37);
    let mult = 0;
    if (n !== 0) {
      if (kind === 'rojo' && RED.has(n)) mult = 2;
      if (kind === 'negro' && !RED.has(n)) mult = 2;
      if (kind === 'par' && n % 2 === 0) mult = 2;
      if (kind === 'impar' && n % 2 === 1) mult = 2;
      if (kind === 'd1' && n <= 12) mult = 3;
      if (kind === 'd2' && n > 12 && n <= 24) mult = 3;
      if (kind === 'd3' && n > 24) mult = 3;
    }
    if (kind === 'num' && n === num) mult = 36;
    await casinoPay(bet * mult);
    setSpinning(false);
    setRes({ n, win: bet * mult });
  });
  return (
    <div className="col">
      <div className="wheel" style={{ background: res ? (res.n === 0 ? '#1f7a3e' : RED.has(res.n) ? '#a32020' : '#15181d') : '#15181d' }}>{spinning ? '…' : res ? res.n : '🎡'}</div>
      {res && !spinning && <div className={`center bold ${res.win ? 'green' : 'red'}`}>{res.win ? `+${res.win}` : `-${bet}`}</div>}
      <div className="chips" style={{ justifyContent: 'center' }}>
        {([['rojo', 'Rojo ×2'], ['negro', 'Negro ×2'], ['par', 'Par ×2'], ['impar', 'Impar ×2'], ['d1', '1-12 ×3'], ['d2', '13-24 ×3'], ['d3', '25-36 ×3'], ['num', 'Número ×36']] as [RBet, string][]).map(([k, l]) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{l}</button>
        ))}
      </div>
      {kind === 'num' && <input type="number" min={0} max={36} value={num} onChange={(e) => setNum(Math.max(0, Math.min(36, +e.target.value)))} />}
      <button className="btn primary" disabled={busy || !bet} onClick={play}>Girar ({bet})</button>
      <div className="dim center">37 números con el cero: la casa gana un 2,7 % a la larga.</div>
    </div>
  );
}

const SYM = [['🍒', 5], ['🍋', 4], ['🔔', 3], ['⭐', 2], ['7️⃣', 1]] as const;
const PAY: Record<string, number> = { '🍒': 4, '🍋': 6, '🔔': 12, '⭐': 30, '7️⃣': 100 };
function spinSym() {
  let r = Math.random() * 15;
  for (const [s, w] of SYM) { if (r < w) return s; r -= w; }
  return '🍒';
}
function Tragaperras({ bet }: { bet: number }) {
  const { busy, run } = useAct();
  const [reels, setReels] = useState(['🍒', '🔔', '7️⃣']);
  const [spin, setSpin] = useState(false);
  const [win, setWin] = useState<number | null>(null);
  const play = () => run(async () => {
    await casinoCharge(bet);
    setSpin(true); setWin(null);
    await new Promise((r) => setTimeout(r, 1000));
    const r = [spinSym(), spinSym(), spinSym()];
    let mult = 0;
    if (r[0] === r[1] && r[1] === r[2]) mult = PAY[r[0]];
    else if (r.filter((x) => x === '🍒').length === 2) mult = 2;
    await casinoPay(bet * mult);
    setReels(r); setSpin(false); setWin(bet * mult);
  });
  return (
    <div className="col">
      <div className="reels">{reels.map((r, i) => <div key={i} className={`reel ${spin ? 'spin' : ''}`}>{spin ? SYM[(i + Date.now()) % 5][0] : r}</div>)}</div>
      {win != null && !spin && <div className={`center bold ${win ? 'green' : 'red'}`}>{win ? `+${win}` : `-${bet}`}</div>}
      <button className="btn primary" disabled={busy || !bet} onClick={play}>Tirar ({bet})</button>
      <div className="dim center">Tres iguales: 🍒×4 · 🍋×6 · 🔔×12 · ⭐×30 · 7️⃣×100. Dos 🍒: ×2. Devuelve un 90 % a la larga.</div>
    </div>
  );
}

type Card = { r: number; s: string };
const SUITS = ['♠', '♥', '♦', '♣'];
const deal = (): Card => ({ r: 1 + Math.floor(Math.random() * 13), s: SUITS[Math.floor(Math.random() * 4)] });
const value = (h: Card[]) => {
  let t = 0, aces = 0;
  for (const c of h) { const v = c.r === 1 ? 11 : Math.min(10, c.r); t += v; if (c.r === 1) aces++; }
  while (t > 21 && aces) { t -= 10; aces--; }
  return t;
};
const label = (r: number) => (r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r));
function CardV({ c, hidden }: { c: Card; hidden?: boolean }) {
  if (hidden) return <div className="pcard back" />;
  const red = c.s === '♥' || c.s === '♦';
  return <div className={`pcard ${red ? 'r' : ''}`}><span>{label(c.r)}</span><span style={{ alignSelf: 'flex-end' }}>{c.s}</span></div>;
}
function Blackjack({ bet }: { bet: number }) {
  const { busy, run } = useAct();
  const [p, setP] = useState<Card[]>([]);
  const [d, setD] = useState<Card[]>([]);
  const [stake, setStake] = useState(0);
  const [state, setState] = useState<'idle' | 'play' | 'done'>('idle');
  const [msg, setMsg] = useState('');
  const finish = async (ph: Card[], dh: Card[], st: number) => {
    let dd = [...dh];
    while (value(dd) < 17) dd = [...dd, deal()];
    setD(dd);
    const pv = value(ph), dv = value(dd);
    let pay = 0, m = '';
    if (pv > 21) m = 'Te pasas';
    else if (dv > 21 || pv > dv) { pay = st * 2; m = 'Ganas'; }
    else if (pv === dv) { pay = st; m = 'Empate'; }
    else m = 'Gana la banca';
    await casinoPay(pay);
    setMsg(`${m}${pay > st ? ` +${pay - st}` : pay === st ? '' : ` -${st}`}`);
    setState('done');
  };
  const start = () => run(async () => {
    await casinoCharge(bet);
    const ph = [deal(), deal()], dh = [deal(), deal()];
    setP(ph); setD(dh); setStake(bet); setMsg('');
    if (value(ph) === 21) {
      const pay = value(dh) === 21 ? bet : Math.floor(bet * 2.5);
      await casinoPay(pay);
      setMsg(pay > bet ? `¡Blackjack! +${pay - bet}` : 'Empate');
      setState('done');
    } else setState('play');
  });
  const hit = () => { const ph = [...p, deal()]; setP(ph); if (value(ph) > 21) run(() => finish(ph, d, stake)); };
  return (
    <div className="col">
      <div className="dim">Banca {state === 'done' ? `(${value(d)})` : ''}</div>
      <div className="cards">{d.map((c, i) => <CardV key={i} c={c} hidden={state === 'play' && i === 1} />)}</div>
      <div className="dim">Tú {p.length ? `(${value(p)})` : ''}</div>
      <div className="cards">{p.map((c, i) => <CardV key={i} c={c} />)}</div>
      {msg && <div className={`center bold ${msg.includes('+') || msg.startsWith('¡') ? 'green' : msg === 'Empate' ? '' : 'red'}`}>{msg}</div>}
      {state === 'play' ? (
        <div className="grid2"><button className="btn" onClick={hit}>Pedir</button><button className="btn primary" disabled={busy} onClick={() => run(() => finish(p, d, stake))}>Plantarse</button></div>
      ) : <button className="btn primary" disabled={busy || !bet} onClick={start}>Repartir ({bet})</button>}
      <div className="dim center">La banca pide hasta 17. Blackjack paga 3 a 2.</div>
    </div>
  );
}

export function Casino() {
  const s = useApp();
  const [g, setG] = useState<'r' | 't' | 'b'>('t');
  const [bet, setBet] = useState(10);
  const w = walletOf(s, s.uid!);
  const plays = w?.casinoDay === s.today ? w.casinoPlays || 0 : 0;
  const bal = balanceOf(s, s.uid!);
  return (
    <>
      <Top title="Casino" backBtn />
      <div className="page">
        <div className="card row"><div className="grow"><div className="bold">Jugadas hoy: {plays} de {ECO.casinoPlays}</div><div className="dim">Máximo {ECO.casinoMaxBet} por jugada. La casa siempre gana un poco.</div></div></div>
        <Seg value={g} onChange={setG} options={[['t', 'Tragaperras'], ['r', 'Ruleta'], ['b', 'Blackjack']]} />
        <AmountInput value={bet} onChange={(n) => setBet(Math.min(n, ECO.casinoMaxBet))} max={Math.min(ECO.casinoMaxBet, bal)} quick={[5, 10, 25]} />
        <div className="card">{g === 'r' ? <Ruleta bet={bet} /> : g === 't' ? <Tragaperras bet={bet} /> : <Blackjack bet={bet} />}</div>
      </div>
    </>
  );
}
