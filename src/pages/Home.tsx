import { useState } from 'react';
import { useApp } from '../data/store';
import { BetCard } from '../components/BetCard';
import { Top, Sheet, Seg, go, Name } from '../components/ui';
import { phase, todo } from '../lib/bets';
import { myQuedada, visibleTo } from '../data/actions';
import { madrid, ago } from '../lib/time';

export function Home() {
  const s = useApp();
  const [tab, setTab] = useState<'open' | 'pending' | 'duels' | 'done'>('open');
  const [menu, setMenu] = useState(false);
  const uid = s.uid!;
  const bets = s.bets.filter((b) => b.kind !== 'match' && visibleTo(b, uid));
  const tasks = todo(s).filter((t) => t.bet.kind !== 'match');
  const taskIds = new Set(tasks.map((t) => t.bet.id));
  const list = bets.filter((b) => {
    const ph = phase(b, s.now);
    if (tab === 'open') return ph === 'open' && b.kind !== 'duel';
    if (tab === 'pending') return (ph === 'closed' || ph === 'voting') && !taskIds.has(b.id);
    if (tab === 'duels') return b.kind === 'duel' && (ph === 'open' || ph === 'pending' || ph === 'closed' || ph === 'voting');
    return ph === 'resolved' || ph === 'cancelled' || ph === 'rejected';
  });
  const q = myQuedada(s);
  const wd = madrid(s.now).wd;
  const night = wd === 5 || wd === 6 || (wd === 0 && madrid(s.now).h < 8) || (wd === 6 && madrid(s.now).h < 8);
  const pin = s.meta.pin && s.meta.pin.until > s.now ? s.meta.pin : null;
  const othersQ = s.quedadas.find((x) => s.now - x.startedAt < 12 * 3600000 && !x.members.includes(uid));

  return (
    <>
      <Top title="LMDP" />
      <div className="page">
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

        {tasks.length > 0 && (
          <>
            <div className="sec"><h2>Te toca</h2><span className="dim">{tasks.length}</span></div>
            {tasks.map((t) => <BetCard key={t.bet.id} b={t.bet} why={t.why} />)}
          </>
        )}

        <Seg value={tab} onChange={setTab} options={[['open', 'Abiertas'], ['duels', 'Duelos'], ['pending', 'Pendientes'], ['done', 'Hechas']]} />
        {list.length === 0 && <div className="empty">{tab === 'open' ? 'No hay apuestas abiertas. Crea una con el +' : 'Nada por aquí.'}</div>}
        {list.slice(0, 40).map((b) => <BetCard key={b.id} b={b} />)}

        {!q && !night && !othersQ && (
          <button className="btn block ghost" onClick={() => go('#/quedada')}>🍻 Abrir quedada</button>
        )}
      </div>
      <button className="fab" onClick={() => setMenu(true)} aria-label="Crear">+</button>
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <h2>Crear</h2>
        <button className="opt" onClick={() => { setMenu(false); go('#/crear'); }}><span style={{ fontSize: 24 }}>🎲</span><div className="grow"><div className="bold">Apuesta</div><div className="dim">Para toda la cuadrilla. La app pone las cuotas.</div></div></button>
        <button className="opt" onClick={() => { setMenu(false); go('#/crear/ideas'); }}><span style={{ fontSize: 24 }}>💡</span><div className="grow"><div className="bold">Del banco de ideas</div><div className="dim">Más de 100 apuestas listas para lanzar</div></div></button>
        <button className="opt" onClick={() => { setMenu(false); go('#/duelo'); }}><span style={{ fontSize: 24 }}>⚔️</span><div className="grow"><div className="bold">Retar a alguien</div><div className="dim">Duelo 1 contra 1 o 2 contra 1</div></div></button>
        <button className="opt" onClick={() => { setMenu(false); go('#/quedada'); }}><span style={{ fontSize: 24 }}>🍻</span><div className="grow"><div className="bold">Quedada</div><div className="dim">Apuestas en directo, solo en persona</div></div></button>
      </Sheet>
    </>
  );
}
