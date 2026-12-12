import { useEffect } from 'react';
import { useApp } from '../data/store';
import { Top, useAct, Person, go, Countdown } from '../components/ui';
import { BetCard } from '../components/BetCard';
import { joinOrStartQuedada, launchTemplate, myQuedada, quedadaSlotsTotal, openSlot, voteSlot, closeSlot, slotCanClose, endQuedada, QUEDADA_RADIUS, SLOT_VOTE_MINUTES, nameById } from '../data/actions';
import type { Quedada } from '../types';
import { LiveSection } from './Directo';
import { QUEDADA_TEMPLATES } from '../content/plantillas';
import { getPosition, distanceM, fmtDist } from '../lib/geo';
import { demoMode } from '../firebase';
import { ago } from '../lib/time';
import { ECO } from '../lib/economy';

export function QuedadaPage() {
  const s = useApp();
  const { busy, run } = useAct();
  const q = myQuedada(s);
  const others = s.quedadas.filter((x) => !x.endedAt && s.now - x.startedAt < 12 * 3600000 && !x.members.includes(s.uid!));

  const join = () => run(async () => {
    let pos;
    try { pos = await getPosition(); } catch (e) {
      if (!demoMode) throw e;
      pos = { lat: 43.2614 + Math.random() * 0.0005, lng: -2.9351 + Math.random() * 0.0005 };
    }
    return joinOrStartQuedada(pos);
  }, 'Estás en la quedada');

  if (!q) {
    return (
      <>
        <Top title="Quedada" backBtn />
        <div className="page">
          <div className="card col center" style={{ padding: 22 }}>
            <div style={{ fontSize: 52 }}>🍻</div>
            <h2>¿Estáis de quedada?</h2>
            <div className="muted">Las apuestas de quedada solo se juegan en persona y en directo. La app mira tu ubicación una vez para comprobar que estás a menos de {QUEDADA_RADIUS} metros de los demás.</div>
            <button className="btn primary block" disabled={busy} onClick={join}>{others.length ? 'Unirme a la quedada' : 'Empezar quedada'}</button>
            {demoMode && <div className="dim">Modo prueba: si no hay ubicación, se usa una de Bilbao.</div>}
          </div>
          {others.map((o) => (
            <div key={o.id} className="card">
              <div className="bold">Quedada abierta por {s.userMap[o.startedBy]?.name}</div>
              <div className="dim">{o.members.length} personas · {ago(o.startedAt)}</div>
            </div>
          ))}
          <div className="card col">
            <div className="bold">Cómo va</div>
            <div className="dim">1. Uno abre la quedada y los demás se unen al llegar.</div>
            <div className="dim">2. Cada noche hay {ECO.quedadaPerNight} apuestas. Para cada una salen 5 preguntas de cosas que pasan por casualidad y se vota cuál se juega.</div>
            <div className="dim">3. Con la pregunta ganadora se abre la apuesta {ECO.liveMinutes} minutos: todos hacen un pronóstico gratis ({ECO.freePrize} monedas si aciertas) y quien quiera apuesta hasta {ECO.quedadaMax}.</div>
            <div className="dim">4. También se puede votar quién paga la ronda (no cuenta para las {ECO.quedadaPerNight}).</div>
            <div className="dim">5. La quedada dura hasta que alguien la termina, o 12 horas como mucho.</div>
          </div>
        </div>
      </>
    );
  }

  const bets = s.bets.filter((b) => b.quedadaId === q.id);
  const total = quedadaSlotsTotal(q);
  const ronda = QUEDADA_TEMPLATES.find((t) => t.votacion)!;
  return (
    <>
      <Top title="Quedada" backBtn />
      <div className="page">
        <div className="card col">
          <div className="row"><div className="grow bold">En la quedada ({q.members.length})</div><span className="dim">{ago(q.startedAt)}</span></div>
          {q.members.map((u) => <Person key={u} uid={u} />)}
          <button className="btn ghost small" disabled={busy} onClick={join}>Actualizar mi ubicación</button>
          {others.map((o) => <div key={o.id} className="dim">Hay otra quedada a {fmtDist(distanceM(o, q))}.</div>)}
        </div>

        <div className="sec"><h2>Apuestas de la noche</h2><span className="dim">{Object.keys(q.slots ?? {}).length} de {total}</span></div>
        {Array.from({ length: total }, (_, i) => <Slot key={i} q={q} n={i + 1} />)}

        <div className="card col">
          <div className="row"><div className="grow bold">🍺 ¿Quién paga la ronda?</div></div>
          <div className="dim">Abre la votación y, a la vez, la apuesta. No cuenta para las {ECO.quedadaPerNight} de la noche.</div>
          <button className="btn" disabled={busy} onClick={() => run(async () => { const id = await launchTemplate(q, ronda); go(`#/apuesta/${id}`); })}>Votar quién paga</button>
        </div>

        <LiveSection q={q} />

        {bets.length > 0 && <div className="sec"><h2>Apuestas de esta quedada</h2></div>}
        {bets.map((b) => <BetCard key={b.id} b={b} />)}

        <button className="btn ghost small red" disabled={busy} onClick={() => confirm('¿Terminar la quedada para todos? Las apuestas abiertas siguen hasta resolverse.') && run(() => endQuedada(q), 'Quedada terminada')}>Terminar quedada</button>
      </div>
    </>
  );
}

function Slot({ q, n }: { q: Quedada; n: number }) {
  const s = useApp();
  const { busy, run } = useAct();
  const sl = q.slots?.[String(n)];
  const canClose = slotCanClose(q, n, s.now);
  useEffect(() => {
    // Si se acaba el tiempo, el primero que tenga la app abierta la cierra (sin duplicar).
    if (sl && !sl.betId && canClose) closeSlot(q, n).catch(() => {});
  }, [canClose, sl?.betId]);
  if (!sl) {
    const prevOpen = n === 1 || !!q.slots?.[String(n - 1)];
    return (
      <div className="card row">
        <div className="grow"><div className="bold">Apuesta {n}</div><div className="dim">{prevOpen ? 'Sin votar todavía' : 'Después de la anterior'}</div></div>
        <button className="btn small primary" disabled={busy || !prevOpen} onClick={() => run(() => openSlot(q, n), 'Votación abierta')}>Votar pregunta</button>
      </div>
    );
  }
  if (sl.betId) {
    const b = s.bets.find((x) => x.id === sl.betId);
    return (
      <button className="card tap row" style={{ textAlign: 'left' }} onClick={() => go(`#/apuesta/${sl.betId}`)}>
        <div className="grow"><div className="dim">Apuesta {n} · elegida por votación</div><div className="bold">{b?.title ?? 'Abriendo…'}</div></div>
        <span className="gold">Ver</span>
      </button>
    );
  }
  const counts: Record<string, number> = {};
  Object.values(sl.votes).forEach((v) => (counts[v] = (counts[v] || 0) + 1));
  const mine = sl.votes[s.uid!];
  return (
    <div className="card col">
      <div className="row"><div className="grow bold">Apuesta {n}: ¿cuál jugamos?</div><span className="dim">{Object.keys(sl.votes).length} de {q.members.length} votos</span></div>
      {sl.options.map((id) => {
        const t = QUEDADA_TEMPLATES.find((x) => x.id === id);
        if (!t) return null;
        return (
          <button key={id} className={`opt ${mine === id ? 'on' : ''}`} disabled={busy} onClick={() => run(() => voteSlot(q, n, id))}>
            <div className="grow">{t.title}</div><span className="dim">{counts[id] || 0}</span>
          </button>
        );
      })}
      <div className="dim">Se decide cuando voten todos o a los {SLOT_VOTE_MINUTES} minutos (<Countdown to={sl.openedAt + SLOT_VOTE_MINUTES * 60000} />). Si hay empate, la app elige al azar entre las empatadas. Abierta por {nameById(sl.by)}.</div>
      {canClose && <button className="btn primary" disabled={busy} onClick={() => run(async () => { const id = await closeSlot(q, n); if (id) go(`#/apuesta/${id}`); })}>Cerrar votación y lanzar</button>}
    </div>
  );
}
