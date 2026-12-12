import { useState } from 'react';
import { useApp } from '../data/store';
import { Top, useAct, Seg, Sheet, go, Person, Name } from '../components/ui';
import { pickMatch, proposeScore, addMatch } from '../data/actions';
import { fmtDate, fmtTime } from '../lib/time';
import { ECO, fmtOdds } from '../lib/economy';
import type { Match } from '../types';

function MatchCard({ m }: { m: Match }) {
  const s = useApp();
  const { busy, run } = useAct();
  const mine = s.picks.find((p) => p.matchId === m.id && p.uid === s.uid);
  const [p, setP] = useState<'1' | 'X' | '2' | null>(mine?.pick ?? null);
  const [hg, setHg] = useState<string>(mine?.hg != null ? String(mine.hg) : '');
  const [ag, setAg] = useState<string>(mine?.ag != null ? String(mine.ag) : '');
  const [rh, setRh] = useState('');
  const [ra, setRa] = useState('');
  const started = s.now >= m.kickoff;
  const bet = s.bets.find((b) => b.id === `m_${m.id}`);
  const picks = s.picks.filter((x) => x.matchId === m.id);
  const res = m.result ? (m.result.hg > m.result.ag ? '1' : m.result.hg < m.result.ag ? '2' : 'X') : null;
  return (
    <div className="card col">
      <div className="row dim"><span>{fmtDate(m.kickoff)} · {fmtTime(m.kickoff)}</span><span className="grow" />{started && !m.result && <span className="chip live">En juego o sin resultado</span>}</div>
      <div className="match">
        <div className="bold">{m.home}</div>
        <div className="bold big" style={{ fontSize: 22 }}>{m.result ? `${m.result.hg} - ${m.result.ag}` : 'vs'}</div>
        <div className="bold right">{m.away}</div>
      </div>
      {!started && (
        <>
          <div className="pk">
            {(['1', 'X', '2'] as const).map((k) => {
              const o = bet?.options.find((x) => x.id === k);
              return <button key={k} className={p === k ? 'on' : ''} onClick={() => setP(k)}>{k}{o && <div className="tiny muted">{fmtOdds(o.odds)}</div>}</button>;
            })}
          </div>
          <div className="row">
            <span className="dim grow">Resultado exacto (opcional)</span>
            <input className="score" inputMode="numeric" value={hg} onChange={(e) => setHg(e.target.value.replace(/\D/g, ''))} placeholder="-" />
            <span>-</span>
            <input className="score" inputMode="numeric" value={ag} onChange={(e) => setAg(e.target.value.replace(/\D/g, ''))} placeholder="-" />
          </div>
          <div className="row">
            <button className="btn primary small grow" disabled={!p || busy} onClick={() => run(() => pickMatch(m, p!, hg === '' ? null : +hg, ag === '' ? null : +ag), 'Guardado')}>{mine ? 'Cambiar porra' : 'Guardar porra'}</button>
            {bet && <button className="btn small" onClick={() => go(`#/apuesta/${bet.id}`)}>Apostar monedas</button>}
          </div>
        </>
      )}
      {started && (
        <div className="list">
          {picks.length === 0 && <div className="dim">Nadie hizo porra.</div>}
          {picks.map((x) => (
            <div key={x.id} className="li"><Person uid={x.uid} sub={`${x.pick}${x.hg != null ? ` · ${x.hg}-${x.ag}` : ''}`} right={m.paid ? <span className={x.coins ? 'green bold' : 'dim'}>{x.points ? `+${x.points} pt · +${x.coins}` : '0'}</span> : res ? <span className={x.pick === res ? 'green' : 'red'}>{x.pick === res ? '✓' : '✗'}</span> : null} /></div>
          ))}
        </div>
      )}
      {started && !m.result && s.now > m.kickoff + 100 * 60000 && (
        <div className="col">
          {m.proposal && <div className="notice"><Name uid={m.proposal.by} /> dice que acabó {m.proposal.hg}-{m.proposal.ag}. Si es así, pon lo mismo para confirmarlo.</div>}
          <div className="row">
            <span className="dim grow">Resultado final</span>
            <input className="score" inputMode="numeric" value={rh} onChange={(e) => setRh(e.target.value.replace(/\D/g, ''))} placeholder="-" />
            <span>-</span>
            <input className="score" inputMode="numeric" value={ra} onChange={(e) => setRa(e.target.value.replace(/\D/g, ''))} placeholder="-" />
            <button className="btn small" disabled={busy || rh === '' || ra === ''} onClick={() => run(() => proposeScore(m, +rh, +ra), 'Apuntado')}>OK</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Porra() {
  const s = useApp();
  const { busy, run } = useAct();
  const [tab, setTab] = useState<'next' | 'past' | 'table'>('next');
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ home: '', away: '', date: '', jornada: '' });
  // Solo la jornada en curso (la del primer partido sin resultado); los añadidos a mano siempre.
  const lig = s.matches.filter((m) => !m.result && m.source === 'football-data');
  const firstOpen = lig.find((m) => m.kickoff > s.now - 3 * 3600000) ?? lig[0];
  const curJ = firstOpen?.jornada;
  const next = s.matches.filter((m) => (m.source === 'football-data' ? curJ != null && m.jornada === curJ : !m.result || !m.paid));
  const past = s.matches.filter((m) => m.result).reverse();
  const table = s.users.map((u) => {
    const ps = s.picks.filter((p) => p.uid === u.id);
    return { uid: u.id, pts: ps.reduce((a, p) => a + (p.points || 0), 0), exact: ps.filter((p) => p.points === 3).length, coins: ps.reduce((a, p) => a + (p.coins || 0), 0) };
  }).sort((a, b) => b.pts - a.pts || b.exact - a.exact);
  return (
    <>
      <Top title="Porra" />
      <div className="page">
        <Seg value={tab} onChange={setTab} options={[['next', 'Jornada'], ['past', 'Jugados'], ['table', 'Clasificación']]} />
        {tab === 'next' && (
          <>
            <div className="dim">1X2 bien: 1 punto y {ECO.porraCoins1x2} monedas. Resultado exacto: 3 puntos y {ECO.porraCoinsExact}. Se cierra al empezar cada partido.</div>
            {curJ != null && <div className="bold">Jornada {curJ}</div>}
            {next.length === 0 && <div className="empty">Todavía no hay partidos cargados. Llegan solos cada semana; también se pueden añadir a mano.</div>}
            {next.map((m) => <MatchCard key={m.id} m={m} />)}
            <button className="btn ghost small" onClick={() => setAdd(true)}>+ Añadir partido a mano</button>
          </>
        )}
        {tab === 'past' && (past.length ? past.map((m) => <MatchCard key={m.id} m={m} />) : <div className="empty">Sin partidos jugados aún.</div>)}
        {tab === 'table' && (
          <div className="card list">
            {table.map((r, i) => (
              <div key={r.uid} className="li"><span className="dim" style={{ width: 18 }}>{i + 1}</span><div className="grow"><Person uid={r.uid} sub={`${r.exact} exactos · ${r.coins} monedas`} right={<b className="num">{r.pts} pt</b>} /></div></div>
            ))}
          </div>
        )}
      </div>
      <Sheet open={add} onClose={() => setAdd(false)}>
        <h2>Añadir partido</h2>
        <div className="grid2"><input placeholder="Local" value={f.home} onChange={(e) => setF({ ...f, home: e.target.value })} /><input placeholder="Visitante" value={f.away} onChange={(e) => setF({ ...f, away: e.target.value })} /></div>
        <input type="datetime-local" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <input placeholder="Jornada (opcional)" value={f.jornada} onChange={(e) => setF({ ...f, jornada: e.target.value })} />
        <div className="dim">Sin cuotas de casas reales, la app pone 45 % local, 27 % empate y 28 % visitante.</div>
        <button className="btn primary" disabled={busy} onClick={() => run(async () => { await addMatch({ home: f.home, away: f.away, kickoff: new Date(f.date).getTime() || 0, jornada: f.jornada }); setAdd(false); }, 'Partido añadido')}>Añadir</button>
      </Sheet>
    </>
  );
}
