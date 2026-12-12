import { useApp } from '../data/store';
import type { Bet } from '../types';
import { phase, PHASE_LABEL, KIND_LABEL, potOf } from '../lib/bets';
import { fmtOdds } from '../lib/economy';
import { left } from '../lib/time';
import { nameById } from '../data/actions';
import { Coins, go } from './ui';

export function BetCard({ b, why }: { b: Bet; why?: string }) {
  const s = useApp();
  const ph = phase(b, s.now);
  const [lab, col] = PHASE_LABEL[ph];
  const pot = potOf(s, b);
  const mine = s.stakes.filter((x) => x.betId === b.id && x.uid === s.uid);
  const res = b.options.find((o) => o.id === b.result);
  const top = [...b.options].sort((a, c) => a.odds - c.odds).slice(0, 3);
  return (
    <div className={`card tap ${why ? 'hl' : ''}`} onClick={() => go(`#/apuesta/${b.id}`)}>
      <div className="row" style={{ marginBottom: 6 }}>
        <span className={`badge ${b.kind === 'duel' ? 'red' : b.kind === 'quedada' || b.kind === 'votacion' ? 'purple' : 'blue'}`}>{KIND_LABEL[b.kind]}</span>
        <span className={`badge ${col}`}>{lab}</span>
        {b.secret && <span className="badge purple">Secreta</span>}
        <span className="grow" />
        {ph === 'open' && <span className={`dim ${b.closesAt - s.now < 15 * 60000 ? 'red' : ''}`}>{left(b.closesAt)}</span>}
      </div>
      <div className="bold" style={{ fontSize: 16 }}>{b.title}</div>
      {why && <div className="gold small bold" style={{ marginTop: 4 }}>👉 {why}</div>}
      {b.kind === 'duel' && b.duel ? (
        <div className="dim" style={{ marginTop: 6 }}>
          {Object.entries(b.duel.participants).filter(([, p]) => p.side === 'A').map(([u]) => nameById(u)).join(' y ')} contra {Object.entries(b.duel.participants).filter(([, p]) => p.side === 'B').map(([u]) => nameById(u)).join(' y ')}
          {' · '}<Coins n={Math.max(...Object.values(b.duel.participants).filter((p) => p.side === 'B').map((p) => p.amount))} /> cada lado
        </div>
      ) : ph === 'resolved' ? (
        <div className="small" style={{ marginTop: 6 }}>Resultado: <b className="green">{res?.label}</b></div>
      ) : (
        <div className="scrollx" style={{ marginTop: 8 }}>
          {top.map((o) => <span key={o.id} className="chip">{o.label} <b className="gold">{fmtOdds(o.odds)}</b></span>)}
          {b.options.length > 3 && <span className="chip">+{b.options.length - 3}</span>}
        </div>
      )}
      <div className="row dim" style={{ marginTop: 8 }}>
        {b.kind !== 'duel' && <span>Apostado <Coins n={pot} /></span>}
        {mine.length > 0 && <span className="gold">· Has jugado {mine.map((m) => (m.free ? 'pronóstico' : `${m.amount}`)).join(' + ')}</span>}
      </div>
    </div>
  );
}
