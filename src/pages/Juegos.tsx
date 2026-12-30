import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../data/store';
import { Top, go, Coins, useAct, Person, Name, Countdown, Seg, toast } from '../components/ui';
import { MapPick, type Pt } from '../components/MapPick';
import { readPhoto } from '../lib/photo';
import {
  canUploadGeo, uploadGeo, guessGeo, geoAuthorFor, earnGame, nameById, unusedPurchase, usePurchase,
  predDeadline, predPayDay, answerPreds, setPredAnswer, payPreds, walletOf, ensureWorldRound, guessWorld,
  loadProgress, saveProgress, conocesAuthorFor, conocesDeadline,
} from '../data/actions';
import { TRIVIA } from '../content/content';
import { TRIVIAL_ESPECIAL } from '../content/trivialEspecial';
import { DIA_ESPECIAL } from '../content/especial';
import WORDS from '../content/palabras-dia.json';
import VALID from '../content/palabras-validas.json';
import { seeded, shuffle } from '../lib/rand';
import { dayId, dayNumber, fmtDayId, DAY, HOUR, madrid } from '../lib/time';
import { distanceM, fmtDist } from '../lib/geo';
import { ECO, FEATURES } from '../lib/economy';
import { WeeklyCard } from './Semana';

export function Juegos() {
  const s = useApp();
  const g = (game: string) => s.games.find((x) => x.game === game && x.day === s.today && x.uid === s.uid);
  const geo = s.geoRounds.find((r) => r.day === s.today);
  const geoDone = geo && s.geoGuesses.some((x) => x.round === geo.id && x.uid === s.uid);
  const w = walletOf(s, s.uid!);
  const earned = w?.gamesDay === s.today ? w.gamesEarned || 0 : 0;
  const pw = s.predWeeks.find((p) => p.week === s.week);
  const predDone = s.predAnswers.some((a) => a.week === s.week && a.uid === s.uid);
  const tomorrow = dayId(s.now + DAY);
  const conToday = s.conoces.find((c) => c.day === s.today);
  const conAuthor = conocesAuthorFor(s, s.today);
  const myTurnTomorrow = conocesAuthorFor(s, tomorrow) === s.uid && s.now < conocesDeadline(tomorrow);
  const preparedTomorrow = s.conoces.some((c) => c.day === tomorrow);
  const conSub = myTurnTomorrow && !preparedTomorrow ? 'Mañana te toca: prepara tus preguntas'
    : conToday ? (conToday.uid === s.uid ? 'Hoy preguntan por ti' : g('conoces') ? `${g('conoces')!.score}/5 hoy` : `Hoy: ${nameById(conToday.uid)}`)
    : conAuthor ? `Hoy le tocaba a ${nameById(conAuthor)}` : 'Cada día, uno';
  const esp = TRIVIAL_ESPECIAL[s.today];
  const sub = DIA_ESPECIAL[s.today]?.sub;
  const cards: [string, string, string, string, boolean][] = [
    ['mundo', '🌍', '¿Dónde es?', g('mundo') ? `${g('mundo')!.score.toLocaleString('es-ES')} puntos hoy` : 'Una foto del mundo', !g('mundo')],
    ['trivial', esp?.em ?? '🧠', esp?.name ?? 'Trivial', g('trivial') ? `${g('trivial')!.score}/10 hoy` : '10 preguntas', !g('trivial')],
    ['palabra', '🔤', 'Palabra del día', g('palabra') ? (g('palabra')!.score <= 6 ? `En ${g('palabra')!.score}` : 'Fallada') : sub ?? '6 intentos', !g('palabra')],
    ['rara', '🦄', 'Palabra rara', g('rara') ? `${g('rara')!.score} puntos hoy` : sub ?? '7 temas', !g('rara')],
    ['mentes', '🔗', 'Mentes conectadas', g('mentes') ? 'Mañana se sabe' : sub ?? '5 palabras, un minuto', !g('mentes')],
    ['masomenos', '⚖️', 'Más o menos', g('masomenos') ? `${g('masomenos')!.score} seguidos hoy` : sub ?? '¿Cuál tiene más?', !g('masomenos')],
    ['conoces', '🤔', '¿Me conoces?', conSub, (myTurnTomorrow && !preparedTomorrow) || (!!conToday && conToday.uid !== s.uid && !g('conoces'))],
    ['predicciones', '🔮', 'Predicciones', predDone ? 'Hechas esta semana' : pw && s.now < predDeadline(pw.week) ? 'Hasta el martes' : 'Cerradas', !predDone && !!pw && s.now < predDeadline(pw.week)],
  ];
  return (
    <>
      <Top title="Juegos" />
      <div className="page">
        {FEATURES.juegos && <>
        <div className="card row"><div className="grow"><div className="bold">Hoy llevas <Coins n={earned} /> de {ECO.gamesDailyCap}</div><div className="dim">Los juegos tienen tope diario para que no compense más que quedar.</div></div></div>
        <div className="grid2">
          {cards.map(([id, em, name, sub, hot]) => (
            <button key={id} className={`card tap game ${hot ? 'hl' : ''}`} style={{ textAlign: 'left' }} onClick={() => go(`#/juego/${id}`)}>
              <span className="em">{em}</span><span className="bold">{name}</span><span className="dim">{sub}</span>
            </button>
          ))}
        </div>
        <WeeklyCard />
        </>}
        <div className="sec"><h2>Más</h2></div>
        <div className="grid2">
          <button className={`card tap game ${!!geo && !geoDone && geo.author !== s.uid ? 'hl' : ''}`} style={{ textAlign: 'left' }} onClick={() => go('#/juego/geo')}><span className="em">📸</span><span className="bold">Fotos de amigos</span><span className="dim">{geo ? (geo.author === s.uid ? 'Tu foto de hoy' : geoDone ? 'Hecho hoy' : `Foto de ${nameById(geo.author)}`) : canUploadGeo(s).ok ? 'Sube la foto de hoy' : `Hoy sube ${nameById(geoAuthorFor(s, s.today))}`}</span></button>
          {FEATURES.casino && <button className="card tap game" style={{ textAlign: 'left' }} onClick={() => go('#/casino')}><span className="em">🎰</span><span className="bold">Casino</span><span className="dim">{ECO.casinoPlays} jugadas al día</span></button>}
        </div>
      </div>
    </>
  );
}

/* ---------------- Dónde y cuándo ---------------- */

export function GeoGame() {
  const s = useApp();
  const { busy, run } = useAct();
  const round = s.geoRounds.find((r) => r.day === s.today);
  const prev = [...s.geoRounds].filter((r) => r.day !== s.today).sort((a, b) => b.day.localeCompare(a.day));
  const [pin, setPin] = useState<Pt | null>(null);
  const [date, setDate] = useState('');
  const [view, setView] = useState<string | null>(null);
  const [up, setUp] = useState<{ photo: string; lat: number | null; lng: number | null; date: string | null } | null>(null);
  const [upPin, setUpPin] = useState<Pt | null>(null);
  const [upDate, setUpDate] = useState('');
  const [phrase, setPhrase] = useState('');
  const can = canUploadGeo(s);
  const hint = unusedPurchase(s, 'hint');
  const hintUsed = s.purchases.find((p) => p.uid === s.uid && p.itemId === 'hint' && p.note === s.today);
  const shown = view ? s.geoRounds.find((r) => r.id === view) : null;

  if (shown) return <GeoResult r={shown} onBack={() => setView(null)} />;

  const mine = round && s.geoGuesses.find((g) => g.round === round.id && g.uid === s.uid);
  return (
    <>
      <Top title="Fotos de amigos" backBtn />
      <div className="page">
        {!round && (
          <div className="card col">
            <div className="bold">Foto de hoy</div>
            <div className="dim">{can.why}</div>
            {can.ok && !up && (
              <label className="btn primary">📷 Elegir foto de la galería
                <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) run(async () => { const r = await readPhoto(f); setUp(r); if (r.lat != null) setUpPin({ lat: r.lat, lng: r.lng! }); setUpDate(r.date ?? ''); }); }} />
              </label>
            )}
            {can.ok && !up && <div className="dim">En iPhone, en el selector toca «Opciones» y activa «Ubicación» para que la foto lleve el sitio. Si no lo lleva, lo marcas tú.</div>}
            {up && (
              <>
                <img className="photo" src={up.photo} />
                <div className="dim">{up.lat != null ? '📍 La foto traía el sitio. Puedes corregirlo tocando el mapa.' : '📍 La foto no trae el sitio: márcalo en el mapa.'}</div>
                <MapPick value={upPin} onPick={setUpPin} center={upPin ?? undefined} zoom={upPin ? 14 : 6} />
                <label className="label">Fecha exacta {up.date ? '(sacada de la foto)' : '(la foto no la trae)'}</label>
                <input type="date" value={upDate} onChange={(e) => setUpDate(e.target.value)} />
                <input placeholder="Una frase para cuando se descubra (opcional)" value={phrase} onChange={(e) => setPhrase(e.target.value)} />
                <button className="btn primary" disabled={busy || !upPin || !upDate} onClick={() => run(() => uploadGeo({ photo: up.photo, lat: upPin!.lat, lng: upPin!.lng, date: upDate, phrase }), 'Foto publicada. Se borran los datos ocultos de la foto.')}>Publicar foto</button>
              </>
            )}
          </div>
        )}
        {round && (
          <div className="col">
            <div className="row"><div className="grow"><span className="bold">Foto de <Name uid={round.author} /></span><div className="dim">Cierra en <Countdown to={round.closesAt} /></div></div></div>
            <img className="photo" src={round.photo} />
            {round.author === s.uid ? (
              <div className="notice">Es tu foto. Ganas monedas si nadie se acerca mucho. Llevan {s.geoGuesses.filter((g) => g.round === round.id).length} intentos.</div>
            ) : mine ? (
              <div className="card col">
                <div className="bold">Tu intento: {mine.score.toLocaleString('es-ES')} puntos</div>
                <div className="dim">A {fmtDist(mine.dist)} del sitio y {mine.days} días de diferencia. La respuesta se ve mañana.</div>
              </div>
            ) : (
              <>
                {hint && !hintUsed && <button className="btn ghost small" onClick={() => run(() => usePurchase(hint, { text: s.today }), 'Pista desbloqueada')}>💡 Usar pista extra</button>}
                {hintUsed && <div className="notice">💡 Pista: está a unos {fmtDist(Math.round(distanceM(round.answer, { lat: 43.263, lng: -2.935 }) / 1000) * 1000 || 500)} de Bilbao y es del año {round.answer.date.slice(0, 4)}.</div>}
                <div className="dim">Toca el mapa donde crees que es.</div>
                <MapPick value={pin} onPick={setPin} />
                <label className="label">¿Qué día se hizo?</label>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                <button className="btn primary" disabled={busy || !pin || !date} onClick={() => run(() => guessGeo(round, { lat: pin!.lat, lng: pin!.lng, date }), (r) => `${r.score.toLocaleString('es-ES')} puntos · +${r.coins} monedas`)}>Enviar</button>
                <div className="dim">Hasta 5.000 puntos por el sitio (por metros) y 5.000 por la fecha (por días).</div>
              </>
            )}
          </div>
        )}
        {prev.length > 0 && <div className="sec"><h2>Anteriores</h2></div>}
        {prev.map((r) => (
          <button key={r.id} className="card tap row" style={{ textAlign: 'left' }} onClick={() => setView(r.id)}>
            <img src={r.photo} style={{ width: 64, height: 48, objectFit: 'cover', borderRadius: 8 }} />
            <div className="grow"><div className="bold">{fmtDayId(r.day)}</div><div className="dim">Foto de {nameById(r.author)} · {s.now < r.closesAt ? 'abierta' : 'ver solución'}</div></div>
          </button>
        ))}
      </div>
    </>
  );
}

/* ---------------- ¿Dónde es? (mundo) ---------------- */

export function WorldGame() {
  const s = useApp();
  const { busy, run } = useAct();
  const [pin, setPin] = useState<Pt | null>(null);
  const [err, setErr] = useState('');
  const round = s.worldRounds.find((r) => r.day === s.today);
  useEffect(() => {
    if (round || !s.me) return;
    setErr('');
    ensureWorldRound().catch((e) => setErr(e.message || 'No se ha podido cargar la foto'));
  }, [round?.id, s.me?.id]);
  const mine = round && s.geoGuesses.find((g) => g.round === `${round.day}w` && g.uid === s.uid);
  const all = round ? s.geoGuesses.filter((g) => g.round === `${round.day}w`).sort((a, b) => b.score - a.score) : [];
  const prev = [...s.worldRounds].filter((r) => r.day !== s.today).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 7);
  const [zoom, setZoom] = useState(false);
  return (
    <>
      <Top title="¿Dónde es?" backBtn />
      <div className="page">
        {!round ? (
          <div className="card col center">
            {err ? <><div className="red">{err}</div><button className="btn" onClick={() => { setErr(''); ensureWorldRound().catch((e) => setErr(e.message)); }}>Reintentar</button></> : <div className="dim">Buscando la foto de hoy…</div>}
          </div>
        ) : (
          <>
            <img className="photo" src={round.photo} onClick={() => setZoom(true)} style={{ cursor: 'zoom-in' }} />
            <div className="tiny dim">Foto: {round.credit} · {round.license} · Wikimedia Commons</div>
            {mine ? (
              <>
                <div className="card col">
                  <div className="bold">{mine.score.toLocaleString('es-ES')} puntos · a {fmtDist(mine.dist)}</div>
                  <div className="dim">Era: {round.title}{round.page && <> · <a href={round.page} target="_blank" rel="noreferrer">ver la foto</a></>}</div>
                </div>
                <MapPick points={[{ lat: round.lat, lng: round.lng, color: '#3ddc84', label: '✓' }, ...all.map((g) => ({ lat: g.lat, lng: g.lng, color: s.userMap[g.uid]?.color, label: s.userMap[g.uid]?.name }))]} lines={all.map((g) => [{ lat: round.lat, lng: round.lng }, g] as [Pt, Pt])} center={{ lat: round.lat, lng: round.lng }} zoom={3} />
                <div className="card list">{all.map((g) => <div key={g.id} className="li"><Person uid={g.uid} sub={fmtDist(g.dist)} right={<b className="num">{g.score.toLocaleString('es-ES')}</b>} /></div>)}</div>
              </>
            ) : (
              <>
                <div className="dim">Toca el mapa donde crees que se hizo la foto. Una sola oportunidad. Hasta 5.000 puntos según lo cerca que caigas (hasta 50 monedas).</div>
                <MapPick value={pin} onPick={setPin} center={{ lat: 25, lng: 0 }} zoom={1} />
                <button className="btn primary" disabled={busy || !pin} onClick={() => run(() => guessWorld(round, pin!), (r) => `${r.score.toLocaleString('es-ES')} puntos · a ${fmtDist(r.dist)} · +${r.coins} monedas`)}>Enviar</button>
              </>
            )}
          </>
        )}
        {prev.length > 0 && <div className="sec"><h2>Días anteriores</h2></div>}
        {prev.map((r) => {
          const gs = s.geoGuesses.filter((g) => g.round === `${r.day}w`).sort((a, b) => b.score - a.score);
          return (
            <div key={r.id} className="card row">
              <img src={r.photo} style={{ width: 64, height: 48, objectFit: 'cover', borderRadius: 8 }} />
              <div className="grow"><div className="bold">{fmtDayId(r.day)} · {r.title}</div><div className="dim">{gs[0] ? `Ganó ${nameById(gs[0].uid)} (${fmtDist(gs[0].dist)})` : 'Nadie jugó'}</div></div>
            </div>
          );
        })}
      </div>
      {zoom && round && <div onClick={() => setZoom(false)} style={{ position: 'fixed', inset: 0, background: '#000', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><img src={round.photo} style={{ maxWidth: '100%', maxHeight: '100%' }} /></div>}
    </>
  );
}

function GeoResult({ r, onBack }: { r: import('../types').GeoRound; onBack: () => void }) {
  const s = useApp();
  const open = s.now < r.closesAt;
  const gs = s.geoGuesses.filter((g) => g.round === r.id).sort((a, b) => b.score - a.score);
  const pts: Pt[] = open ? [] : [{ ...r.answer, color: '#3ddc84', label: '✓' }, ...gs.map((g) => ({ lat: g.lat, lng: g.lng, color: s.userMap[g.uid]?.color, label: s.userMap[g.uid]?.name }))];
  return (
    <>
      <Top title={fmtDayId(r.day)} right={<button className="btn small" onClick={onBack}>Volver</button>} />
      <div className="page">
        <img className="photo" src={r.photo} />
        {open ? <div className="notice">Sigue abierta. La solución se ve al cerrar.</div> : (
          <>
            <div className="card"><div className="bold">📍 Era el {fmtDayId(r.answer.date)}</div>{r.phrase && <div className="muted" style={{ marginTop: 4 }}>«{r.phrase}» — {nameById(r.author)}</div>}</div>
            <MapPick points={pts} lines={gs.map((g) => [r.answer, g] as [Pt, Pt])} />
          </>
        )}
        <div className="card list">
          {gs.length === 0 && <div className="empty">Nadie jugó.</div>}
          {gs.map((g) => <div key={g.id} className="li"><Person uid={g.uid} sub={open ? '' : `${fmtDist(g.dist)} · ${g.days} días`} right={<b className="num">{g.score.toLocaleString('es-ES')}</b>} /></div>)}
        </div>
      </div>
    </>
  );
}

/* ---------------- Trivial ---------------- */

const triviaOrder = shuffle(TRIVIA.map((_, i) => i), seeded('trivial-orden'));
function triviaFor(day: string) {
  const n = dayNumber(Date.parse(day) + 12 * HOUR);
  const start = (n * 10) % triviaOrder.length;
  const esp = TRIVIAL_ESPECIAL[day];
  return Array.from({ length: 10 }, (_, k) => {
    const q = esp ? esp.qs[k] : TRIVIA[triviaOrder[(start + k) % triviaOrder.length]];
    return { ...q, answers: shuffle([q.ok, ...q.bad], seeded(`${day}-${k}`)) };
  });
}

/** Partida guardada en la nube: undefined = cargando. Al salir y volver se sigue donde se dejó. */
export function useProgress<T>(game: string, day: string): [T | null | undefined, (v: T) => void] {
  const [v, setV] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    setV(undefined);
    loadProgress<T>(game, day).then((d) => { if (alive) setV(d); }).catch(() => { if (alive) setV(null); });
    return () => { alive = false; };
  }, [game, day]);
  const save = (nv: T) => { setV(nv); saveProgress(game, day, nv).catch((e) => toast(e.message || 'No se ha podido guardar', 'err')); };
  return [v, save];
}

type TriviaProg = { i: number; score: number; deadline: number; picked: string | null };

export function Trivia() {
  const s = useApp();
  const { run } = useAct();
  const esp = TRIVIAL_ESPECIAL[s.today];
  const qs = useMemo(() => triviaFor(s.today), [s.today]);
  const done = s.games.find((g) => g.game === 'trivial' && g.day === s.today && g.uid === s.uid);
  const [prog, setProg] = useProgress<TriviaProg>('trivial', s.today);
  const { i, score, deadline, picked } = prog ?? { i: -1, score: 0, deadline: 0, picked: null };
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(t); }, []);
  const q = qs[i];
  const timeLeft = Math.max(0, deadline - Date.now());
  useEffect(() => {
    if (prog && i >= 0 && i < 10 && !picked && timeLeft === 0 && deadline) setProg({ ...prog, picked: '__tiempo' });
  }, [timeLeft, i, picked, deadline]);
  const paid = useRef(false);
  const finish = (sc: number) => { if (paid.current) return; paid.current = true; run(() => earnGame('trivial', s.today, sc, sc * 5), (c) => `+${c} monedas`); };
  // Si se cerró la app justo al acabar, se cobra al volver.
  useEffect(() => { if (prog && prog.i >= 10 && !done) finish(prog.score); }, [prog?.i, !!done]);
  const nextQ = () => {
    if (i + 1 >= 10) { setProg({ i: 10, score, deadline: 0, picked: null }); finish(score); return; }
    setProg({ i: i + 1, score, deadline: Date.now() + 15000, picked: null });
  };
  const choose = (a: string) => { if (prog && !picked) setProg({ ...prog, picked: a, score: a === q.ok ? score + 1 : score }); };
  const today = s.games.filter((g) => g.game === 'trivial' && g.day === s.today).sort((a, b) => b.score - a.score);
  return (
    <>
      <Top title={esp?.name ?? 'Trivial'} backBtn />
      <div className="page">
        {prog === undefined && !done ? <div className="card center dim">Cargando…</div> : done || i >= 10 ? (
          <>
            <div className="card center col"><div className="big">{done?.score ?? score}/10</div><div className="dim">Mañana, 10 preguntas nuevas.</div></div>
            <div className="card list">{today.map((g) => <div key={g.id} className="li"><Person uid={g.uid} right={<b>{g.score}/10</b>} /></div>)}</div>
          </>
        ) : i < 0 ? (
          <div className="card col center">
            <div style={{ fontSize: 48 }}>{esp?.em ?? '🧠'}</div>
            <h2>{esp?.title ?? '10 preguntas de cultura general'}</h2>
            <div className="dim">15 segundos cada una. 5 monedas por acierto. Las mismas para todos hoy. Solo una partida al día: si sales a medias, al volver sigues donde lo dejaste y el reloj no se para.</div>
            <button className="btn primary" onClick={nextQ}>Empezar</button>
          </div>
        ) : (
          <div className="col">
            <div className="row"><span className="dim grow">Pregunta {i + 1} de 10 · {score} aciertos</span><span className={`timer ${timeLeft < 5000 ? 'red' : ''}`}>{Math.ceil(timeLeft / 1000)} s</span></div>
            <div className="bar"><div style={{ width: `${(timeLeft / 15000) * 100}%` }} /></div>
            <h2 style={{ margin: '8px 0' }}>{q.q}</h2>
            {q.answers.map((a) => {
              const cls = picked ? (a === q.ok ? 'win' : a === picked ? 'on' : '') : '';
              return <button key={a} className={`opt ${cls}`} disabled={!!picked} onClick={() => choose(a)}><span className="bold">{a}</span></button>;
            })}
            {picked && <div className={picked === q.ok ? 'green bold' : 'red bold'}>{picked === q.ok ? '¡Bien!' : picked === '__tiempo' ? `Tiempo. Era: ${q.ok}` : `Era: ${q.ok}`}</div>}
            {picked && <button className="btn primary" onClick={nextQ}>{i === 9 ? 'Terminar' : 'Siguiente'}</button>}
          </div>
        )}
      </div>
    </>
  );
}

/* ---------------- Palabra del día ---------------- */

const VALID_SET = new Set(VALID as string[]);
const wordOrder = shuffle((WORDS as string[]).map((_, i) => i), seeded('palabra-orden'));
function wordFor(day: string) { return DIA_ESPECIAL[day]?.palabra ?? (WORDS as string[])[wordOrder[dayNumber(Date.parse(day) + 12 * HOUR) % wordOrder.length]]; }
function colorize(guess: string, word: string) {
  const res = Array(5).fill('b');
  const rest: Record<string, number> = {};
  for (let i = 0; i < 5; i++) { if (guess[i] === word[i]) res[i] = 'g'; else rest[word[i]] = (rest[word[i]] || 0) + 1; }
  for (let i = 0; i < 5; i++) if (res[i] !== 'g' && rest[guess[i]]) { res[i] = 'y'; rest[guess[i]]--; }
  return res.join('');
}
const KB = ['qwertyuiop', 'asdfghjklñ', '<zxcvbnm>'];

export function Wordle() {
  const s = useApp();
  const { run } = useAct();
  const word = wordFor(s.today);
  // Los intentos se guardan en la nube: cambiar de móvil o borrar datos no da intentos nuevos.
  const [prog, setProg] = useProgress<{ guesses: string[] }>('palabra', s.today);
  const guesses = prog?.guesses ?? (prog === null ? JSON.parse(localStorage.getItem(`lmdp-palabra-${s.today}-${s.uid}`) || '[]') as string[] : []);
  const setGuesses = (g: string[]) => setProg({ guesses: g });
  const [cur, setCur] = useState('');
  const done = s.games.find((g) => g.game === 'palabra' && g.day === s.today && g.uid === s.uid);
  const won = guesses.includes(word);
  const over = won || guesses.length >= 6;
  const letters: Record<string, string> = {};
  guesses.forEach((g) => colorize(g, word).split('').forEach((c, i) => { const l = g[i]; if (c === 'g' || (c === 'y' && letters[l] !== 'g') || !letters[l]) letters[l] = c; }));
  const submit = () => {
    if (cur.length !== 5) return;
    if (!VALID_SET.has(cur)) { toast('Esa palabra no está en el diccionario', 'err'); return; }
    const next = [...guesses, cur];
    setGuesses(next); setCur('');
    const w = cur === word;
    if (w || next.length >= 6) {
      const coins = w ? [60, 50, 40, 30, 20, 10][next.length - 1] : 0;
      run(() => earnGame('palabra', s.today, w ? next.length : 7, coins, { grid: next.map((g) => colorize(g, word)) }), (c) => (w ? `¡Bien! +${c} monedas` : `Era «${word.toUpperCase()}»`));
    }
  };
  const press = (k: string) => {
    if (over || done || prog === undefined) return;
    if (k === '<') setCur(cur.slice(0, -1));
    else if (k === '>') submit();
    else if (cur.length < 5) setCur(cur + k);
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Enter') press('>'); else if (e.key === 'Backspace') press('<'); else if (/^[a-zñ]$/i.test(e.key)) press(e.key.toLowerCase()); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });
  const rows = Array.from({ length: 6 }, (_, r) => guesses[r] ?? (r === guesses.length ? cur.padEnd(5) : '     '));
  const others = s.games.filter((g) => g.game === 'palabra' && g.day === s.today && g.uid !== s.uid);
  return (
    <>
      <Top title="Palabra del día" backBtn />
      <div className="page">
        <div className="dim center">Adivina la palabra de 5 letras. Verde: letra en su sitio. Amarillo: está, pero en otro sitio. Gris: no está.</div>
        <div className="wordle">
          {rows.map((g, r) => {
            const col = r < guesses.length ? colorize(guesses[r], word) : '';
            return <div key={r} className="wr">{g.split('').map((ch, i) => <div key={i} className={`wc ${col[i] ?? (ch.trim() ? 'f' : '')}`}>{ch.trim()}</div>)}</div>;
          })}
        </div>
        {(over || done) ? (
          <div className="card center col">
            <div className="bold">{won ? `¡Conseguido en ${guesses.length}!` : done && !guesses.length ? 'Ya has jugado hoy' : `Era «${word.toUpperCase()}»`}</div>
            {others.length > 0 && <div className="list">{others.map((g) => <div key={g.id} className="li"><Person uid={g.uid} right={<span className="mini">{(g.detail?.grid ?? []).join('').split('').map((c: string, i: number) => <i key={i} className={c} />)}</span>} sub={g.score <= 6 ? `En ${g.score}` : 'Fallada'} /></div>)}</div>}
          </div>
        ) : (
          <div className="kb">
            {KB.map((row) => (
              <div key={row} className="kr">
                {row.split('').map((k) => <button key={k} className={`${letters[k] ?? ''} ${k === '<' || k === '>' ? 'wide' : ''}`} onClick={() => press(k)}>{k === '<' ? '⌫' : k === '>' ? 'Enviar' : k}</button>)}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

/* ---------------- Predicciones ---------------- */

export function Predicciones() {
  const s = useApp();
  const { busy, run } = useAct();
  const [tab, setTab] = useState<'cur' | 'prev'>(location.hash.endsWith('/anterior') ? 'prev' : 'cur');
  const weeks = [...s.predWeeks].sort((a, b) => b.week.localeCompare(a.week));
  const pw = tab === 'cur' ? weeks.find((w) => w.week === s.week) : weeks.find((w) => w.week < s.week);
  const mine = pw && s.predAnswers.find((a) => a.week === pw.week && a.uid === s.uid);
  const [ans, setAns] = useState<number[]>([]);
  const all = pw ? s.predAnswers.filter((a) => a.week === pw.week) : [];
  const open = pw && s.now < predDeadline(pw.week);
  const admin = !!s.me?.isAdmin;
  void madrid;
  return (
    <>
      <Top title="Predicciones" backBtn />
      <div className="page">
        <Seg value={tab} onChange={setTab} options={[['cur', 'Esta semana'], ['prev', 'La anterior']]} />
        <div className="dim">5 preguntas cada lunes. Se responden gratis hasta el martes a las 23:59 y el administrador marca qué pasó y reparte desde el domingo: 20 monedas por acierto y 50 extra si aciertas las 5.</div>
        {!pw && <div className="empty">No hay predicciones de esa semana.</div>}
        {pw && pw.questions.map((q, i) => {
          const chosen = mine ? mine.answers[i] : ans[i];
          return (
            <div key={i} className="card col">
              <div className="bold">{i + 1}. {q.q}</div>
              <div className="chips">
                {q.options.map((o, k) => {
                  const right = q.answer === k;
                  return <button key={k} className={`chip ${chosen === k ? 'on' : ''} ${right ? 'ok' : ''}`} disabled={!open || !!mine} onClick={() => { const a = [...ans]; a[i] = k; setAns(a); }}>{right && '✓ '}{o}</button>;
                })}
              </div>
              {admin && !open && !pw.paid && (
                <div className="row wrap">
                  <span className="dim">👑 ¿Qué pasó?</span>
                  {q.options.map((o, k) => <button key={k} className={`chip ${q.answer === k ? 'ok' : ''}`} onClick={() => run(() => setPredAnswer(pw, i, k))}>{o}</button>)}
                  {q.by && <span className="dim">· lo marcó {nameById(q.by)}</span>}
                </div>
              )}
            </div>
          );
        })}
        {pw && open && !mine && <button className="btn primary" disabled={busy} onClick={() => run(() => answerPreds(pw.week, Array.from({ length: 5 }, (_, i) => ans[i] ?? -1)), 'Guardadas')}>Guardar predicciones</button>}
        {pw && !open && !pw.paid && !admin && <div className="notice">Pendiente de que el administrador marque las respuestas y reparta.</div>}
        {admin && pw && !open && !pw.paid && s.now >= predPayDay(pw.week) && <button className="btn primary" disabled={busy} onClick={() => run(() => payPreds(pw), 'Repartido')}>Repartir monedas</button>}
        {pw && <div className="card list">{all.map((a) => <div key={a.id} className="li"><Person uid={a.uid} sub={pw.paid ? `${a.answers.filter((x, i) => x === pw.questions[i].answer).length} de 5` : 'Ha respondido'} right={a.coins != null ? <b className="green">+{a.coins}</b> : null} /></div>)}</div>}
      </div>
    </>
  );
}
