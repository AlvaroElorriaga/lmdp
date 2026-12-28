import { useState } from 'react';
import { useApp } from '../data/store';
import { Top, useAct, Seg, Sheet, go, Person, Name } from '../components/ui';
import { pickMatch, proposeScore, addMatch } from '../data/actions';
import { fmtDate, fmtTime } from '../lib/time';
import { ECO, fmtOdds } from '../lib/economy';
import { draftOf, draftProblem, isDirty, type Draft } from '../lib/porra';
import type { Match, Pick } from '../types';

const num = (t: string) => (t === '' ? null : +t);
const saveDraft = (m: Match, d: Draft) => pickMatch(m, d.p!, num(d.hg), num(d.ag));
const resultOf = (m: Match) => (m.result ? (m.result.hg > m.result.ag ? '1' : m.result.hg < m.result.ag ? '2' : 'X') : null);

function MatchCard({ m, draft, onDraft }: { m: Match; draft?: Draft; onDraft?: (d: Draft | null) => void }) {
  const s = useApp();
  const { busy, run } = useAct();
  const mine = s.picks.find((p) => p.matchId === m.id && p.uid === s.uid);
  const d = draft ?? draftOf(mine);
  const { p, hg, ag } = d;
  const set = (x: Partial<Draft>) => onDraft?.({ ...d, ...x });
  const dirty = isDirty(d, mine);
  const problem = dirty ? draftProblem(d) : null;
  const [rh, setRh] = useState('');
  const [ra, setRa] = useState('');
  const started = s.now >= m.kickoff;
  const bet = s.bets.find((b) => b.id === `m_${m.id}`);
  const picks = s.picks.filter((x) => x.matchId === m.id);
  const res = resultOf(m);
  return (
    <div className="card col">
      <div className="row dim"><span>{fmtDate(m.kickoff)} · {fmtTime(m.kickoff)}</span><span className="grow" />{started && !m.result && <span className="chip live">En juego o sin resultado</span>}{!started && (dirty ? <span className="chip on">Sin guardar</span> : mine ? <span className="chip ok">✓ Guardado</span> : null)}</div>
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
              return <button key={k} className={p === k ? 'on' : ''} onClick={() => set({ p: k })}>{k}{o && <div className="tiny muted">{fmtOdds(o.odds)}</div>}</button>;
            })}
          </div>
          <div className="row">
            <span className="dim grow">Resultado exacto (opcional)</span>
            <input className="score" inputMode="numeric" value={hg} onChange={(e) => set({ hg: e.target.value.replace(/\D/g, '') })} placeholder="-" />
            <span>-</span>
            <input className="score" inputMode="numeric" value={ag} onChange={(e) => set({ ag: e.target.value.replace(/\D/g, '') })} placeholder="-" />
          </div>
          {problem && <div className="dim red">{problem}</div>}
          <div className="row">
            <button className="btn small grow" disabled={!dirty || !!problem || busy} onClick={() => run(async () => { await saveDraft(m, d); onDraft?.(null); }, 'Guardado')}>{mine ? 'Cambiar solo este' : 'Guardar solo este'}</button>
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

/** Resumen de lo que tengo guardado en unos partidos. */
function MyPicks({ title, matches, picks }: { title: string; matches: Match[]; picks: Record<string, Pick> }) {
  const s = useApp();
  if (!matches.length) return null;
  return (
    <>
      <div className="sec"><h2>{title}</h2><span className="dim">{matches.filter((m) => picks[m.id]).length} de {matches.length} hechos</span></div>
      <div className="card list">
        {matches.map((m) => {
          const x = picks[m.id];
          const res = resultOf(m);
          return (
            <div key={m.id} className="li row">
              <div className="grow">
                <div className="bold">{m.home} - {m.away}</div>
                <div className="dim">{m.result ? `Acabó ${m.result.hg}-${m.result.ag}` : `${fmtDate(m.kickoff)} · ${fmtTime(m.kickoff)}`}{x && m.paid ? ` · ${x.points ? `+${x.points} pt · +${x.coins} monedas` : '0 puntos'}` : ''}</div>
              </div>
              {x ? <span className={`chip ${res ? (x.pick === res ? 'ok' : 'live') : 'on'}`}><b>{x.pick}</b>{x.hg != null && x.ag != null ? ` · ${x.hg}-${x.ag}` : ''}</span> : <span className="dim">{s.now >= m.kickoff ? 'No la hiciste' : 'Sin hacer'}</span>}
            </div>
          );
        })}
      </div>
    </>
  );
}

export function Porra() {
  const s = useApp();
  const { busy, run } = useAct();
  const [tab, setTab] = useState<'next' | 'mine' | 'past' | 'table'>('next');
  const [add, setAdd] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [f, setF] = useState({ home: '', away: '', date: '', jornada: '' });
  // Solo la jornada en curso (la del primer partido sin resultado); los añadidos a mano siempre.
  const lig = s.matches.filter((m) => !m.result && m.source === 'football-data');
  const firstOpen = lig.find((m) => m.kickoff > s.now - 3 * 3600000) ?? lig[0];
  const curJ = firstOpen?.jornada;
  const next = s.matches.filter((m) => (m.source === 'football-data' ? curJ != null && m.jornada === curJ : !m.result || !m.paid));
  const past = s.matches.filter((m) => m.result).reverse();
  const myPicks = Object.fromEntries(s.picks.filter((p) => p.uid === s.uid).map((p) => [p.matchId, p]));
  const setDraft = (id: string, d: Draft | null) => setDrafts((all) => { const n = { ...all }; if (d) n[id] = d; else delete n[id]; return n; });
  // Lo marcado y aún sin guardar, en partidos que no han empezado.
  const unsaved = next.filter((m) => s.now < m.kickoff && drafts[m.id] && isDirty(drafts[m.id], myPicks[m.id]));
  const ready = unsaved.filter((m) => !draftProblem(drafts[m.id]));
  const nMatches = (n: number) => `${n} ${n === 1 ? 'partido' : 'partidos'}`;
  const saveAll = async () => {
    const rs = await Promise.allSettled(ready.map((m) => saveDraft(m, drafts[m.id])));
    const ok = ready.filter((_, i) => rs[i].status === 'fulfilled');
    setDrafts((all) => { const n = { ...all }; for (const m of ok) if (n[m.id] === drafts[m.id]) delete n[m.id]; return n; });
    const bad = rs.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    if (bad) throw bad.reason;
    return ok.length;
  };
  const nextIds = new Set(next.map((m) => m.id));
  const others = s.matches.filter((m) => myPicks[m.id] && !nextIds.has(m.id)).reverse();
  const table = s.users.map((u) => {
    const ps = s.picks.filter((p) => p.uid === u.id);
    return { uid: u.id, pts: ps.reduce((a, p) => a + (p.points || 0), 0), exact: ps.filter((p) => p.points === 3).length, coins: ps.reduce((a, p) => a + (p.coins || 0), 0) };
  }).sort((a, b) => b.pts - a.pts || b.exact - a.exact);
  return (
    <>
      <Top title="Porra" />
      <div className="page">
        <Seg value={tab} onChange={setTab} options={[['next', 'Jornada'], ['mine', 'Mi porra'], ['past', 'Jugados'], ['table', 'Tabla']]} />
        {tab === 'next' && (
          <>
            <div className="dim">1X2 bien: 1 punto y {ECO.porraCoins1x2} monedas. Resultado exacto: 3 puntos y {ECO.porraCoinsExact}. Se cierra al empezar cada partido.</div>
            {curJ != null && <div className="bold">Jornada {curJ}</div>}
            {next.length === 0 && <div className="empty">Todavía no hay partidos cargados. Llegan solos cada semana; también se pueden añadir a mano.</div>}
            {next.map((m) => <MatchCard key={m.id} m={m} draft={drafts[m.id]} onDraft={(d) => setDraft(m.id, d)} />)}
            <button className="btn ghost small" onClick={() => setAdd(true)}>+ Añadir partido a mano</button>
            {unsaved.length > 0 && (
              <div className="savebar">
                <button className="btn primary block" disabled={busy || !ready.length} onClick={() => run(saveAll, (n) => `Porra guardada: ${nMatches(n)}`)}>
                  {ready.length ? `Guardar ${nMatches(ready.length)}` : 'Revisa lo que has marcado'}{ready.length > 0 && ready.length < unsaved.length ? ` (${unsaved.length - ready.length} por revisar)` : ''}
                </button>
              </div>
            )}
          </>
        )}
        {tab === 'mine' && (
          <>
            {unsaved.length > 0 && <div className="notice">Tienes {nMatches(unsaved.length)} sin guardar. <a onClick={() => setTab('next')}>Ir a guardar</a></div>}
            <MyPicks title={curJ != null ? `Jornada ${curJ}` : 'Próximos partidos'} matches={next} picks={myPicks} />
            <MyPicks title="Otros partidos" matches={others} picks={myPicks} />
            {!next.length && !others.length && <div className="empty">Aún no has hecho ninguna porra.</div>}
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
