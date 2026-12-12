import { useEffect, useRef, useState } from 'react';
import { useApp } from '../data/store';
import { Top, useAct, Person, Name, Sheet, go } from '../components/ui';
import {
  createLive, precioGuess, precioResolve, reflexGo, reflexResult, reflexFinish, reflexRanking,
  impostorToVote, impostorVote, impostorResolve, nameById, LIVE_PRIZE,
  misionDraw, misionDone, misionAccuse, misionReveal, misionCheck, misionValid, misionPay, accuseOptions, MISION_MAX, ACCUSE_OK, ACCUSE_BAD,
} from '../data/actions';
import { PRECIO_JUSTO, MISIONES, MISION_COINS, MISION_LABEL } from '../content/directo';
import { ECO, FEATURES } from '../lib/economy';
import type { LiveGame, Quedada } from '../types';

const NAMES: Record<LiveGame['type'], [string, string]> = {
  precio: ['💰', 'El Precio Justo'],
  reflejos: ['⚡', 'Reflejos'],
  impostor: ['🕵️', 'Impostor'],
  mision: ['🎯', 'Misión secreta'],
};

/** Bloque de la página de la quedada para lanzar juegos en directo. */
export function LiveSection({ q }: { q: Quedada }) {
  const s = useApp();
  if (!FEATURES.directo) return null;
  return <LiveSectionIn q={q} s={s} />;
}
function LiveSectionIn({ q, s }: { q: Quedada; s: ReturnType<typeof useApp> }) {
  const { busy, run } = useAct();
  const [precio, setPrecio] = useState(false);
  const [imp, setImp] = useState(false);
  const [custom, setCustom] = useState('');
  const games = s.live.filter((g) => g.quedadaId === q.id);
  const launch = (type: LiveGame['type'], opts?: any) => run(async () => { const id = await createLive(q, type, opts); go(`#/directo/${id}`); });
  return (
    <>
      <div className="sec"><h2>🎲 Juegos en directo</h2></div>
      <div className="grid3">
        <button className="opt" style={{ flexDirection: 'column', gap: 4 }} disabled={busy} onClick={() => setPrecio(true)}><span style={{ fontSize: 26 }}>💰</span><span className="bold tiny">Precio Justo</span></button>
        <button className="opt" style={{ flexDirection: 'column', gap: 4 }} disabled={busy} onClick={() => launch('reflejos')}><span style={{ fontSize: 26 }}>⚡</span><span className="bold tiny">Reflejos</span></button>
        <button className="opt" style={{ flexDirection: 'column', gap: 4 }} disabled={busy} onClick={() => setImp(true)}><span style={{ fontSize: 26 }}>🕵️</span><span className="bold tiny">Impostor</span></button>
      </div>
      <button className="opt" disabled={busy} onClick={() => launch('mision')}><span style={{ fontSize: 26 }}>🎯</span><div className="grow"><div className="bold">Misión secreta</div><div className="dim">Cada uno con su reto oculto toda la noche</div></div></button>
      <div className="dim">Juegan los que están ahora en la quedada. La casa pone {LIVE_PRIZE} monedas por jugador para el que gane (máximo {ECO.liveDailyCap} por persona y día).</div>
      {games.map((g) => (
        <button key={g.id} className="card tap row" style={{ textAlign: 'left' }} onClick={() => go(`#/directo/${g.id}`)}>
          <span style={{ fontSize: 22 }}>{NAMES[g.type][0]}</span>
          <div className="grow"><div className="bold">{NAMES[g.type][1]}{g.type === 'precio' ? `: ${g.q}` : ''}</div><div className="dim">{g.status === 'done' ? 'Terminado' : g.status === 'voting' || g.status === 'review' ? 'Votando' : 'En juego'} · lanzado por {nameById(g.by)}</div></div>
          <span className="gold">{g.status === 'done' ? 'Ver' : 'Jugar'}</span>
        </button>
      ))}
      <Sheet open={precio} onClose={() => setPrecio(false)}>
        <h2>💰 El Precio Justo</h2>
        <div className="dim">Elige algo que podáis comprobar ahora mismo. Gana quien más se acerque.</div>
        <div className="row"><input placeholder="O escribe tu pregunta…" value={custom} onChange={(e) => setCustom(e.target.value)} /><button className="btn small primary" disabled={!custom.trim()} onClick={() => { setPrecio(false); launch('precio', { q: custom, unit: '' }); }}>Lanzar</button></div>
        {PRECIO_JUSTO.map((p) => (
          <button key={p.q} className="opt" onClick={() => { setPrecio(false); launch('precio', p); }}><div className="grow">{p.q}</div><span className="dim">{p.unit}</span></button>
        ))}
      </Sheet>
      <Sheet open={imp} onClose={() => setImp(false)}>
        <h2>🕵️ Impostor</h2>
        <div className="dim">Todos ven la misma palabra menos uno, el impostor. Por turnos, cada uno dice una palabra relacionada sin ser demasiado obvio. Luego votáis quién es el impostor.</div>
        <button className="opt" onClick={() => { setImp(false); launch('impostor', { hint: true }); }}><div className="grow"><div className="bold">Con pista</div><div className="dim">El impostor ve la categoría (lugar, objeto, comida…). Si se libra, gana 20 por cada rival.</div></div></button>
        <button className="opt" onClick={() => { setImp(false); launch('impostor', { hint: false }); }}><div className="grow"><div className="bold">Sin pista</div><div className="dim">El impostor no sabe nada: a escuchar y disimular. Si se libra, gana 30 por cada rival.</div></div></button>
      </Sheet>
    </>
  );
}

export function LivePage({ id }: { id: string }) {
  const s = useApp();
  const g = s.live.find((x) => x.id === id);
  if (!g) return (<><Top title="Juego" backBtn /><div className="empty">Cargando el juego…</div></>);
  const [em, name] = NAMES[g.type];
  return (
    <>
      <Top title={`${em} ${name}`} backBtn />
      <div className="page">
        {g.type === 'precio' && <Precio g={g} />}
        {g.type === 'reflejos' && <Reflejos g={g} />}
        {g.type === 'impostor' && <Impostor g={g} />}
        {g.type === 'mision' && <MisionGame g={g} />}
        {g.status === 'done' && g.coins && Object.keys(g.coins).length > 0 && (
          <div className="card col">
            <div className="bold">Monedas</div>
            {Object.entries(g.coins).map(([u, c]) => <Person key={u} uid={u} right={<b className={c < 0 ? 'red' : 'green'}>{c > 0 ? '+' : ''}{c}</b>} />)}
          </div>
        )}
        <button className="btn ghost small" onClick={() => go('#/quedada')}>Volver a la quedada</button>
      </div>
    </>
  );
}

/* ---------- El Precio Justo ---------- */
function Precio({ g }: { g: LiveGame }) {
  const s = useApp();
  const { busy, run } = useAct();
  const uid = s.uid!;
  const mine = g.guesses?.[uid];
  const [n, setN] = useState('');
  const [real, setReal] = useState('');
  const answered = Object.keys(g.guesses ?? {});
  const unit = g.unit ? ` ${g.unit}` : '';
  if (g.status === 'done') {
    const list = Object.entries(g.guesses ?? {}).sort((a, b) => Math.abs(a[1] - g.real!) - Math.abs(b[1] - g.real!));
    return (
      <>
        <div className="card col center"><div className="dim">{g.q}</div><div className="big">{g.real}{unit}</div><div className="bold">Gana {g.winners?.map(nameById).join(' y ')}</div></div>
        <div className="card list">{list.map(([u, v]) => <div key={u} className="li"><Person uid={u} sub={`a ${Math.round(Math.abs(v - g.real!) * 100) / 100}${unit}`} right={<b>{v}{unit}</b>} /></div>)}</div>
      </>
    );
  }
  return (
    <>
      <div className="card col"><h2>{g.q}</h2><div className="dim">Pon tu número. Nadie ve el de los demás hasta el final.</div></div>
      {g.players.includes(uid) ? (
        <div className="card col">
          {mine != null && <div className="chip ok">Tu respuesta: {mine}{unit}</div>}
          <div className="row"><input type="number" inputMode="decimal" placeholder={mine != null ? 'Cambiar' : 'Tu número'} value={n} onChange={(e) => setN(e.target.value)} /><button className="btn primary" disabled={busy || n === ''} onClick={() => run(() => precioGuess(g, parseFloat(n.replace(',', '.'))), 'Guardado').then(() => setN(''))}>Enviar</button></div>
        </div>
      ) : <div className="notice">Llegaste después de que empezara: esta te toca mirarla.</div>}
      <div className="card col">
        <div className="bold">Han respondido {answered.length} de {g.players.length}</div>
        <div className="chips">{g.players.map((u) => <span key={u} className={`chip ${answered.includes(u) ? 'ok' : ''}`}>{answered.includes(u) ? '✓ ' : ''}{nameById(u)}</span>)}</div>
      </div>
      <div className="card col">
        <div className="bold">¿Ya lo sabéis?</div>
        <div className="dim">Cuando lo comprobéis, cualquiera pone el número real y se ve quién gana.</div>
        <div className="row"><input type="number" inputMode="decimal" placeholder="Número real" value={real} onChange={(e) => setReal(e.target.value)} /><button className="btn" disabled={busy || real === '' || answered.length < 2} onClick={() => run(() => precioResolve(g, parseFloat(real.replace(',', '.'))), 'Resuelto')}>Resolver</button></div>
      </div>
    </>
  );
}

/* ---------- Reflejos ---------- */
function Reflejos({ g }: { g: LiveGame }) {
  const s = useApp();
  const { busy, run } = useAct();
  const uid = s.uid!;
  const mine = g.times?.[uid];
  const [phase, setPhase] = useState<'idle' | 'wait' | 'go' | 'sent'>('idle');
  const t0 = useRef(0);
  const timer = useRef<any>(null);
  const plays = g.players.includes(uid);
  // Cuando alguien pulsa «¡Empezar!», cada móvil espera lo mismo desde que se entera y se pone en verde.
  useEffect(() => {
    if (!g.goAt || !plays || mine != null || phase !== 'idle' || g.status !== 'playing') return;
    if (Date.now() - g.goAt > 30000) return;
    setPhase('wait');
    timer.current = setTimeout(() => { t0.current = performance.now(); setPhase('go'); }, g.delayMs ?? 3000);
    return () => clearTimeout(timer.current);
  }, [g.goAt]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const tap = () => {
    if (phase === 'wait') { clearTimeout(timer.current); setPhase('sent'); reflexResult(g, -1).catch(() => {}); }
    else if (phase === 'go') { const ms = Math.round(performance.now() - t0.current); setPhase('sent'); reflexResult(g, ms).catch(() => {}); }
  };
  if (phase === 'wait' || phase === 'go') {
    return (
      <div onPointerDown={tap} style={{ position: 'fixed', inset: 0, zIndex: 200, background: phase === 'go' ? '#1fbf5b' : '#c0392b', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 42, fontWeight: 800, textAlign: 'center', userSelect: 'none', touchAction: 'manipulation' }}>
        {phase === 'go' ? '¡TOCA!' : 'Espera al verde…'}
      </div>
    );
  }
  const rank = reflexRanking(g);
  const t = g.times ?? {};
  const label = (u: string) => (t[u] == null ? 'Sin tocar' : t[u] < 0 ? 'Se adelantó' : `${t[u]} ms`);
  return (
    <>
      {g.status !== 'done' && !g.goAt && (
        <div className="card col center">
          <div style={{ fontSize: 48 }}>⚡</div>
          <div className="bold">Todos con esta pantalla abierta</div>
          <div className="dim">Cuando alguien pulse «¡Empezar!», los móviles se pondrán en rojo y, en unos segundos, en verde a la vez. Toca en cuanto veas verde. Si tocas en rojo, te has adelantado y pierdes. Gana el más rápido; el más lento, ya sabéis.</div>
          <div className="chips">{g.players.map((u) => <span key={u} className="chip">{nameById(u)}</span>)}</div>
          <button className="btn primary" disabled={busy} onClick={() => run(() => reflexGo(g))}>¡Empezar!</button>
        </div>
      )}
      {g.goAt && g.status !== 'done' && (
        <div className="card col">
          <div className="bold">{mine != null ? `Tu tiempo: ${label(uid)}` : plays ? 'Llegaste tarde a esta ronda' : 'Estás mirando'}</div>
          <div className="dim">Esperando al resto ({Object.keys(t).length} de {g.players.length}).</div>
          {Date.now() - g.goAt > 15000 && <button className="btn" disabled={busy} onClick={() => run(() => reflexFinish(g), 'Terminado')}>Terminar con los que han tocado</button>}
        </div>
      )}
      {(g.goAt || g.status === 'done') && (
        <div className="card list">
          {rank.map((u, i) => <div key={u} className="li"><Person uid={u} sub={i === 0 && t[u] != null && t[u] >= 0 ? '🏆 El más rápido' : i === rank.length - 1 && g.status === 'done' ? '🐢 El más lento' : ''} right={<b>{label(u)}</b>} /></div>)}
        </div>
      )}
    </>
  );
}

/* ---------- Impostor ---------- */
function Impostor({ g }: { g: LiveGame }) {
  const s = useApp();
  const { busy, run } = useAct();
  const uid = s.uid!;
  const [show, setShow] = useState(false);
  const plays = g.players.includes(uid);
  const isImp = g.impostor === uid;
  const votes = g.votes ?? {};
  const counts: Record<string, number> = {};
  Object.values(votes).forEach((v) => (counts[v] = (counts[v] || 0) + 1));
  if (g.status === 'done') {
    return (
      <div className="card col center">
        <div className="dim">La palabra era</div>
        <div className="big">{g.word}</div>
        <div className="bold">El impostor era <Name uid={g.impostor!} /></div>
        <div className={g.caught ? 'green bold' : 'red bold'}>{g.caught ? '¡Pillado!' : 'Se ha librado'}</div>
        <div className="chips">{Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([u, n]) => <span key={u} className="chip">{nameById(u)} · {n}</span>)}</div>
      </div>
    );
  }
  return (
    <>
      <div className="row wrap"><span className="badge purple">{g.hint ? 'Con pista' : 'Sin pista'}</span><span className="badge">{g.players.length} jugadores</span></div>
      {plays ? (
        <button className="card col center" style={{ minHeight: 150, justifyContent: 'center' }} onClick={() => setShow(!show)}>
          {!show ? <><div style={{ fontSize: 40 }}>🂠</div><div className="bold">Toca para ver tu carta</div><div className="dim">Que no te vean la pantalla</div></> : isImp ? (
            <><div style={{ fontSize: 40 }}>🕵️</div><div className="big red">Eres el impostor</div><div className="muted">{g.hint ? <>Pista: es de la categoría <b>{g.cat}</b></> : 'Sin pista: escucha y disimula'}</div><div className="dim">Toca para tapar</div></>
          ) : (
            <><div className="dim">Tu palabra</div><div className="big">{g.word}</div><div className="dim">Toca para tapar</div></>
          )}
        </button>
      ) : <div className="notice">Llegaste después de que empezara: esta te toca mirarla.</div>}
      {g.status === 'playing' && (
        <div className="card col">
          <div className="bold">Empieza {nameById(g.starter)} y seguís en orden</div>
          <div className="dim">Cada uno dice una palabra relacionada, sin ser tan obvio que el impostor la pille. Haced una o dos vueltas y, cuando queráis, a votar.</div>
          <button className="btn primary" disabled={busy} onClick={() => run(() => impostorToVote(g))}>Pasar a votar</button>
        </div>
      )}
      {g.status === 'voting' && (
        <div className="card col">
          <div className="bold">¿Quién es el impostor?</div>
          {plays && g.players.filter((u) => u !== uid).map((u) => (
            <button key={u} className={`opt ${votes[uid] === u ? 'on' : ''}`} disabled={busy} onClick={() => run(() => impostorVote(g, u))}><div className="grow bold">{nameById(u)}</div></button>
          ))}
          <div className="dim">Han votado {Object.keys(votes).length} de {g.players.length}. Si hay empate, el impostor se libra.</div>
          <button className="btn ghost small" disabled={busy || !Object.keys(votes).length} onClick={() => run(() => impostorResolve(g))}>Cerrar votación ya</button>
        </div>
      )}
    </>
  );
}

/* ---------- Misión secreta ---------- */
function MisionGame({ g }: { g: LiveGame }) {
  const s = useApp();
  const { busy, run } = useAct();
  const uid = s.uid!;
  const [show, setShow] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const mine = g.missions?.[uid] ?? [];
  const active = mine.find((x) => x.state === 'active');
  const q = s.quedadas.find((x) => x.id === g.quedadaId);
  const people = [...new Set([...(q?.members ?? []), ...g.players])];
  const activeOf = (u: string) => (g.missions?.[u] ?? []).find((x) => x.state === 'active');

  if (g.status !== 'playing') {
    const rows = Object.entries(g.missions ?? {}).flatMap(([u, list]) => list.map((x, n) => ({ u, n, x, key: `${u}_${n}` })));
    return (
      <>
        <div className="card col"><div className="bold">{g.status === 'review' ? 'Misiones reveladas' : 'Resultado'}</div><div className="dim">{g.status === 'review' ? 'Votad si las cumplidas valen. Cuenta como válida salvo que la rechace la mayoría de los que votan.' : ''}</div></div>
        {rows.map(({ u, x, key }) => {
          const v = g.checks?.[key] ?? {};
          const valid = misionValid(g, key);
          return (
            <div key={key} className="card col">
              <div className="row"><Name uid={u} /><span className="grow" /><span className="badge">{MISION_LABEL[x.lvl]}</span></div>
              <div className="bold">{MISIONES[x.m]?.t}</div>
              <div className="dim">{x.state === 'done' ? `Cumplida · ${MISION_COINS[x.lvl]} monedas${valid ? '' : ' (rechazada)'}` : x.state === 'burned' ? `Pillada por ${nameById(x.burnedBy)}` : 'Sin cumplir'}</div>
              {x.state === 'done' && g.status === 'review' && u !== uid && (
                <div className="grid2">
                  <button className={`btn small ${v[uid] === true ? 'green' : ''}`} disabled={busy} onClick={() => run(() => misionCheck(g, key, true))}>👍 Vale ({Object.values(v).filter(Boolean).length})</button>
                  <button className={`btn small ${v[uid] === false ? 'red' : ''}`} disabled={busy} onClick={() => run(() => misionCheck(g, key, false))}>👎 No vale ({Object.values(v).filter((b) => !b).length})</button>
                </div>
              )}
            </div>
          );
        })}
        {(g.accusations ?? []).length > 0 && (
          <div className="card col">
            <div className="bold">Acusaciones</div>
            {(g.accusations ?? []).map((a, i) => <div key={i} className="dim">{nameById(a.by)} acusó a {nameById(a.target)}: {a.ok ? `✅ acertó (+${ACCUSE_OK})` : `❌ falló (${ACCUSE_BAD})`}</div>)}
          </div>
        )}
        {g.status === 'review' && <button className="btn primary" disabled={busy} onClick={() => run(() => misionPay(g), 'Monedas repartidas')}>Repartir monedas</button>}
      </>
    );
  }

  return (
    <>
      <div className="card col">
        <div className="bold">Tu misión</div>
        {active ? (
          <button className="card col center" style={{ minHeight: 120, justifyContent: 'center' }} onClick={() => setShow(!show)}>
            {show ? <><span className="badge">{MISION_LABEL[active.lvl]} · {MISION_COINS[active.lvl]} monedas</span><div className="bold" style={{ fontSize: 20 }}>{MISIONES[active.m]?.t}</div><div className="dim">Toca para tapar</div></> : <><div style={{ fontSize: 36 }}>🎯</div><div className="bold">Toca para verla</div><div className="dim">Que nadie vea tu pantalla</div></>}
          </button>
        ) : mine.length >= MISION_MAX ? <div className="dim">Ya has tenido las {MISION_MAX} de esta noche.</div> : (
          <>
            <div className="dim">Elige la dificultad. Si la cumples sin que te pillen: fácil {MISION_COINS[1]}, media {MISION_COINS[2]}, difícil {MISION_COINS[3]}. Hasta {MISION_MAX} misiones por noche.</div>
            <div className="grid3">{([1, 2, 3] as const).map((l) => <button key={l} className="btn" disabled={busy} onClick={() => run(() => misionDraw(g, l).then(() => setShow(true)))}>{MISION_LABEL[l]}</button>)}</div>
          </>
        )}
        {active && <button className="btn green" disabled={busy} onClick={() => confirm('¿La has cumplido? Al final los demás votan si vale.') && run(() => misionDone(g), '¡Cumplida! Pide otra cuando quieras')}>✅ Cumplida</button>}
        {mine.length > 0 && <div className="dim">Llevas: {mine.map((x) => (x.state === 'done' ? '✅' : x.state === 'burned' ? '🔥' : '⏳')).join(' ')}</div>}
      </div>

      <div className="card col">
        <div className="bold">🔎 Acusar</div>
        <div className="dim">¿Sospechas que alguien está haciendo su misión? Elige a quién y adivina cuál es entre 4. Si aciertas, se la quemas y ganas {ACCUSE_OK}. Si fallas, pierdes {-ACCUSE_BAD}.</div>
        <div className="chips">{people.filter((u) => u !== uid).map((u) => <button key={u} className={`chip ${target === u ? 'on' : ''}`} disabled={!activeOf(u)} onClick={() => setTarget(target === u ? null : u)}>{nameById(u)}{activeOf(u) ? '' : ' · sin misión'}</button>)}</div>
        {target && activeOf(target) && accuseOptions(activeOf(target)!).map((m) => (
          <button key={m} className="opt" disabled={busy} onClick={() => confirm(`¿Acusar a ${nameById(target)} de «${MISIONES[m].t}»?`) && run(async () => { const ok = await misionAccuse(g, target, m); setTarget(null); return ok; }, (ok) => (ok ? `¡Pillado! +${ACCUSE_OK}` : `Fallaste (${ACCUSE_BAD})`))}>
            <div className="grow">{MISIONES[m].t}</div>
          </button>
        ))}
      </div>

      <div className="card col">
        <div className="dim">Misiones cumplidas en la mesa: {Object.values(g.missions ?? {}).flat().filter((x) => x.state === 'done').length}. Al final de la noche, cualquiera revela y se reparte.</div>
        <button className="btn ghost small" disabled={busy} onClick={() => confirm('¿Terminar la misión secreta y revelar todas?') && run(() => misionReveal(g))}>Terminar y revelar</button>
      </div>
    </>
  );
}
