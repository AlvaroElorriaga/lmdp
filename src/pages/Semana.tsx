import { useState } from 'react';
import { useApp } from '../data/store';
import { Top, Seg, Avatar, go } from '../components/ui';
import { nameById } from '../data/actions';
import { weeklyBoards, winnersOf, shiftWeek, joinNames } from '../lib/weekly';
import { fmtDayId } from '../lib/time';

const names = (u: string[]) => joinNames(u.map(nameById));

/** Tarjeta corta en Juegos: ganadores de la semana pasada y quién va primero en esta. */
export function WeeklyCard() {
  const s = useApp();
  const last = weeklyBoards(s, shiftWeek(s.week, -1)).filter((b) => b.rows.length);
  const now = weeklyBoards(s, s.week).find((b) => b.id === 'total');
  return (
    <button className="card tap col" style={{ textAlign: 'left', gap: 4 }} onClick={() => go('#/semana')}>
      <div className="row"><span className="bold grow">🏆 Ganadores de la semana</span><span className="dim">›</span></div>
      {last.length ? <div className="dim">La pasada: {last.slice(0, 4).map((b) => `${b.em} ${names(winnersOf(b))}`).join(' · ')}</div> : <div className="dim">La semana pasada nadie jugó.</div>}
      {now?.rows.length ? <div className="dim">Esta semana va primero {names(winnersOf(now))}</div> : null}
    </button>
  );
}

export function Semana() {
  const s = useApp();
  const [which, setWhich] = useState<'now' | 'last'>('now');
  const week = which === 'now' ? s.week : shiftWeek(s.week, -1);
  const boards = weeklyBoards(s, week);
  return (
    <>
      <Top title="🏆 Ganadores de la semana" backBtn />
      <div className="page">
        <Seg value={which} onChange={setWhich} options={[['now', 'Esta semana'], ['last', 'Semana pasada']]} />
        <div className="dim">Del lunes {fmtDayId(week)} al domingo. Se suma lo de todos los días, así que jugar cada día cuenta.{which === 'now' ? ' Se cierra el domingo a medianoche.' : ''}</div>
        {boards.map((b) => {
          const win = winnersOf(b);
          return (
            <div key={b.id} className="card col" style={{ gap: 6 }}>
              <div className="row"><span style={{ fontSize: 22 }}>{b.em}</span><div className="grow"><div className="bold">{b.name}</div><div className="dim small">{b.unit}</div></div></div>
              {b.rows.length === 0 && <div className="dim">Nadie todavía.</div>}
              {b.rows.slice(0, 8).map((r, i) => (
                <div key={r.uid} className="row">
                  <span style={{ width: 22 }}>{win.includes(r.uid) ? (which === 'last' ? '🏆' : '🥇') : i + 1}</span>
                  <Avatar u={s.userMap[r.uid]} size="sm" />
                  <span className={`grow ${win.includes(r.uid) ? 'bold' : ''}`}>{nameById(r.uid)}</span>
                  <span className="bold">{r.value.toLocaleString('es-ES')}</span>
                  {b.id !== 'pred' && b.id !== 'total' && <span className="dim small" style={{ width: 52, textAlign: 'right' }}>{r.days} día{r.days === 1 ? '' : 's'}</span>}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}
