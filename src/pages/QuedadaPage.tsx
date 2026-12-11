import { useState } from 'react';
import { useApp } from '../data/store';
import { Top, useAct, Person, go, Sheet } from '../components/ui';
import { BetCard } from '../components/BetCard';
import { joinOrStartQuedada, launchTemplate, myQuedada, quedadaLeft, suggestedTemplates, QUEDADA_RADIUS } from '../data/actions';
import { QUEDADA_TEMPLATES } from '../content/plantillas';
import { getPosition, distanceM, fmtDist } from '../lib/geo';
import { demoMode } from '../firebase';
import { ago } from '../lib/time';
import { ECO } from '../lib/economy';

export function QuedadaPage() {
  const s = useApp();
  const { busy, run } = useAct();
  const [all, setAll] = useState(false);
  const q = myQuedada(s);
  const others = s.quedadas.filter((x) => s.now - x.startedAt < 12 * 3600000 && !x.members.includes(s.uid!));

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
            <div className="dim">2. Se lanzan hasta {ECO.quedadaPerNight} apuestas por noche, de cosas que pasan por casualidad. Duran {ECO.liveMinutes} minutos.</div>
            <div className="dim">3. Todos hacen un pronóstico gratis ({ECO.freePrize} monedas si aciertas) y quien quiera apuesta hasta {ECO.quedadaMax}.</div>
            <div className="dim">4. También se vota quién paga la ronda, y la apuesta se resuelve sola.</div>
          </div>
        </div>
      </>
    );
  }

  const bets = s.bets.filter((b) => b.quedadaId === q.id);
  const sug = suggestedTemplates(q);
  const left = quedadaLeft(q);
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

        <div className="card col">
          <div className="row"><div className="grow bold">🍺 ¿Quién paga la ronda?</div></div>
          <div className="dim">Abre la votación y, a la vez, la apuesta. No cuenta para el tope de la noche.</div>
          <button className="btn" disabled={busy} onClick={() => run(async () => { const id = await launchTemplate(q, ronda); go(`#/apuesta/${id}`); })}>Votar quién paga</button>
        </div>

        <div className="sec"><h2>Lanzar apuesta</h2><span className="dim">{left > 0 ? `Quedan ${left} esta noche` : 'Tope alcanzado'}</span></div>
        {left > 0 ? (
          <>
            {sug.map((t) => (
              <button key={t.id} className="opt" disabled={busy} onClick={() => run(async () => { const id = await launchTemplate(q, t); go(`#/apuesta/${id}`); }, 'Lanzada: 10 minutos para jugar')}>
                <div className="grow bold">{t.title}</div><span className="gold">Lanzar</span>
              </button>
            ))}
            <button className="btn ghost small" onClick={() => setAll(true)}>Ver todas ({QUEDADA_TEMPLATES.length - 1})</button>
          </>
        ) : <div className="dim">Con el privilegio «Lanzar una apuesta de quedada extra» de la tienda se puede lanzar otra.</div>}

        {bets.length > 0 && <div className="sec"><h2>Apuestas de esta quedada</h2></div>}
        {bets.map((b) => <BetCard key={b.id} b={b} />)}
      </div>
      <Sheet open={all} onClose={() => setAll(false)}>
        <h2>Plantillas</h2>
        {q.members.length < 2 && <div className="dim">Las de «quién…» aparecen cuando se una alguien más.</div>}
        {QUEDADA_TEMPLATES.filter((t) => !t.votacion && (q.members.length >= 2 || t.opts !== 'people')).map((t) => (
          <button key={t.id} className="opt" disabled={busy} onClick={() => { setAll(false); run(async () => { const id = await launchTemplate(q, t); go(`#/apuesta/${id}`); }, 'Lanzada'); }}>
            <div className="grow">{t.title}</div>
          </button>
        ))}
      </Sheet>
    </>
  );
}
