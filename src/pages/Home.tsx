import { useState } from 'react';
import { useApp } from '../data/store';
import { BetCard } from '../components/BetCard';
import { Top, Sheet, Seg, go, Name } from '../components/ui';
import { phase, predsToPay, todo } from '../lib/bets';
import { myQuedada, visibleTo } from '../data/actions';
import { madrid, ago, seasonId, prevSeasonId, HOUR } from '../lib/time';
import type { Bet } from '../types';

export function Home() {
  const s = useApp();
  const [tab, setTab] = useState<'open' | 'pending' | 'duels' | 'done'>('open');
  const [menu, setMenu] = useState(false);
  const [fPer, setFPer] = useState<'week' | 'month' | 'prev' | 'all'>('all');
  const [fState, setFState] = useState<'all' | 'resolved' | 'cancelled'>('all');
  const [fKind, setFKind] = useState<'all' | 'normal' | 'quedada' | 'duel'>('all');
  const [fMe, setFMe] = useState<'all' | 'played' | 'won' | 'lost'>('all');
  const [more, setMore] = useState(40);
  const uid = s.uid!;
  const bets = s.bets.filter((b) => b.kind !== 'match' && visibleTo(b, uid));
  const tasks = todo(s).filter((t) => t.bet.kind !== 'match');
  const preds = predsToPay(s);
  const taskIds = new Set(tasks.map((t) => t.bet.id));
  const list = bets.filter((b) => {
    const ph = phase(b, s.now);
    if (tab === 'open') return ph === 'open' && b.kind !== 'duel';
    if (tab === 'pending') return (ph === 'closed' || ph === 'voting') && !taskIds.has(b.id);
    if (tab === 'duels') return b.kind === 'duel' && (ph === 'open' || ph === 'pending' || ph === 'closed' || ph === 'voting');
    if (!(ph === 'resolved' || ph === 'cancelled' || ph === 'rejected')) return false;
    return doneFilter(b);
  }).sort((a, b) => (tab === 'done' ? endOf(b) - endOf(a) : 0));
  function endOf(b: Bet) { return b.resolvedAt ?? b.closesAt; }
  function myResult(b: Bet): 'won' | 'lost' | 'none' | 'played' {
    if (b.kind === 'duel' && b.duel?.participants[uid]) return b.status !== 'resolved' ? 'played' : b.duel.participants[uid].side === b.result ? 'won' : 'lost';
    const st = s.stakes.filter((x) => x.betId === b.id && x.uid === uid && !x.cashedOut);
    if (!st.length) return 'none';
    if (b.status !== 'resolved') return 'played';
    return st.some((x) => x.optionId === b.result) ? 'won' : 'lost';
  }
  function doneFilter(b: Bet) {
    const t = endOf(b);
    if (fPer === 'week' && t < Date.parse(s.week) - HOUR) return false;
    if (fPer === 'month' && seasonId(t) !== s.season) return false;
    if (fPer === 'prev' && seasonId(t) !== prevSeasonId(s.season)) return false;
    if (fState === 'resolved' && b.status !== 'resolved') return false;
    if (fState === 'cancelled' && b.status === 'resolved') return false;
    if (fKind === 'normal' && b.kind !== 'normal') return false;
    if (fKind === 'quedada' && b.kind !== 'quedada' && b.kind !== 'votacion') return false;
    if (fKind === 'duel' && b.kind !== 'duel') return false;
    const r = myResult(b);
    if (fMe === 'played' && r === 'none') return false;
    if (fMe === 'won' && r !== 'won') return false;
    if (fMe === 'lost' && r !== 'lost') return false;
    return true;
  }
  const chips = <T extends string>(v: T, set: (x: T) => void, opts: [T, string][]) => (
    <div className="scrollx">{opts.map(([k, l]) => <button key={k} className={`chip ${v === k ? 'on' : ''}`} onClick={() => { set(k); setMore(40); }}>{l}</button>)}</div>
  );
  const q = myQuedada(s);
  const wd = madrid(s.now).wd;
  const night = wd === 5 || wd === 6 || (wd === 0 && madrid(s.now).h < 8) || (wd === 6 && madrid(s.now).h < 8);
  const pin = s.meta.pin && s.meta.pin.until > s.now ? s.meta.pin : null;
  const othersQ = s.quedadas.find((x) => s.now - x.startedAt < 12 * 3600000 && !x.members.includes(uid));

  return (
    <>
      <Top title="LMDP" />
      <div className="page">
        {!s.votes.some((v) => v.uid === s.uid) && (
          <button className="card tap hl" style={{ textAlign: 'left' }} onClick={() => go('#/votar')}>
            <div className="bold">🗳️ Vota la tienda</div>
            <div className="dim">Qué premios metemos y a qué precio. Han votado {new Set(s.votes.map((v) => v.uid)).size} de {s.users.length}.</div>
          </button>
        )}
        {pin && (
          <div className="card pin">
            <div className="dim">📌 <Name uid={pin.by} /> ha fijado</div>
            <div className="bold" style={{ marginTop: 4 }}>{pin.text}</div>
          </div>
        )}

        {q ? (
          <div className="card tap hl" onClick={() => go('#/quedada')}>
            <div className="row"><span style={{ fontSize: 26 }}>🍻</span><div className="grow"><div className="bold">Quedada en marcha</div><div className="dim">{q.members.length} personas · desde {ago(q.startedAt)}</div></div><span className="gold bold">Entrar ›</span></div>
          </div>
        ) : (night || othersQ) ? (
          <div className="card tap" onClick={() => go('#/quedada')}>
            <div className="row"><span style={{ fontSize: 26 }}>🍻</span><div className="grow"><div className="bold">¿Estás de quedada?</div><div className="dim">{othersQ ? `${othersQ.members.length} ya están dentro. Únete si estás con ellos.` : 'Ábrela para jugar las apuestas en directo de esta noche.'}</div></div><span className="gold bold">›</span></div>
          </div>
        ) : null}

        {tasks.length + preds.length > 0 && (
          <>
            <div className="sec"><h2>Te toca</h2><span className="dim">{tasks.length + preds.length}</span></div>
            {preds.map((p) => {
              const left = p.questions.filter((x) => x.answer == null).length;
              return (
                <button key={p.id} className="card tap hl" style={{ textAlign: 'left' }} onClick={() => go(`#/juego/predicciones${p.week === s.week ? '' : '/anterior'}`)}>
                  <div className="bold">🔮 Reparte las predicciones de {p.week === s.week ? 'esta semana' : 'la semana pasada'}</div>
                  <div className="gold small bold" style={{ marginTop: 4 }}>👉 {left ? `Falta marcar qué pasó en ${left} de ${p.questions.length}` : 'Ya está todo marcado: solo queda repartir'}</div>
                </button>
              );
            })}
            {tasks.map((t) => <BetCard key={t.bet.id} b={t.bet} why={t.why} />)}
          </>
        )}

        <Seg value={tab} onChange={setTab} options={[['open', 'Abiertas'], ['duels', 'Duelos'], ['pending', 'Pendientes'], ['done', 'Hechas']]} />
        {tab === 'done' && (
          <div className="card col" style={{ gap: 6 }}>
            {chips(fPer, setFPer, [['all', 'Todo'], ['week', 'Esta semana'], ['month', 'Este mes'], ['prev', 'Mes pasado']])}
            {chips(fState, setFState, [['all', 'Todas'], ['resolved', 'Resueltas'], ['cancelled', 'Anuladas o rechazadas']])}
            {chips(fKind, setFKind, [['all', 'Cualquier tipo'], ['normal', 'Apuestas'], ['quedada', 'Quedada'], ['duel', 'Duelos']])}
            {chips(fMe, setFMe, [['all', 'De todos'], ['played', 'En las que jugué'], ['won', 'Ganadas'], ['lost', 'Perdidas']])}
            <div className="dim">{list.length} {list.length === 1 ? 'apuesta' : 'apuestas'}{fPer === 'all' ? ' (este mes y el pasado)' : ''}</div>
          </div>
        )}
        {list.length === 0 && <div className="empty">{tab === 'open' ? 'No hay apuestas abiertas. Crea una con el +' : 'Nada por aquí.'}</div>}
        {list.slice(0, more).map((b) => <BetCard key={b.id} b={b} />)}
        {list.length > more && <button className="btn ghost small" onClick={() => setMore(more + 40)}>Ver más ({list.length - more})</button>}

        {!q && !night && !othersQ && (
          <button className="btn block ghost" onClick={() => go('#/quedada')}>🍻 Abrir quedada</button>
        )}
      </div>
      <button className="fab" onClick={() => setMenu(true)} aria-label="Crear">+</button>
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <h2>Crear</h2>
        <button className="opt" onClick={() => { setMenu(false); go('#/crear'); }}><span style={{ fontSize: 24 }}>🎲</span><div className="grow"><div className="bold">Apuesta</div><div className="dim">Para toda la cuadrilla. La app pone las cuotas.</div></div></button>
        <button className="opt" onClick={() => { setMenu(false); go('#/crear/ideas'); }}><span style={{ fontSize: 24 }}>💡</span><div className="grow"><div className="bold">Del banco de ideas</div><div className="dim">Más de 100 apuestas listas para lanzar</div></div></button>
        <button className="opt" onClick={() => { setMenu(false); go('#/duelo'); }}><span style={{ fontSize: 24 }}>⚔️</span><div className="grow"><div className="bold">Retar a alguien</div><div className="dim">Duelos de cualquier combinación: 1 contra 1, 3 contra 2…</div></div></button>
        <button className="opt" onClick={() => { setMenu(false); go('#/quedada'); }}><span style={{ fontSize: 24 }}>🍻</span><div className="grow"><div className="bold">Quedada</div><div className="dim">Apuestas en directo, solo en persona</div></div></button>
      </Sheet>
    </>
  );
}
