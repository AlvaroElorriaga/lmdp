import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../data/store';
import { Top, useAct, Person, Sheet, toast, Avatar } from '../components/ui';
import { earnGame, nameById, conocesAuthorFor, conocesDeadline, saveConoces, answerConoces } from '../data/actions';
import { conocesHits, conocesRight } from '../lib/conoces';
import { useProgress } from './Juegos';
import { RARA_PER_DAY, RARA_SECONDS, raraThemesFor, checkRara, rarityName, type RaraWord } from '../content/rara';
import { MOM_ROUNDS, MOM_SECONDS, momRoundsFor, fmtMom } from '../content/masomenos';
import { CONOCES_IDEAS, CONOCES_QUESTIONS, CONOCES_TYPES, type ConocesType } from '../content/meconoces';
import { ECO } from '../lib/economy';
import { seeded, shuffle } from '../lib/rand';
import { dayId, fmtDayId, fmtTime, DAY, madridTime } from '../lib/time';
import type { ConocesQ, ConocesRound } from '../types';

/** Reloj que se refresca 4 veces por segundo mientras el juego está abierto. */
function useTick(ms = 250) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), ms); return () => clearInterval(t); }, [ms]);
}

function Timer({ left, total }: { left: number; total: number }) {
  return (
    <>
      <div className="row"><span className="grow" /><span className={`timer ${left < 5000 ? 'red' : ''}`}>{Math.ceil(left / 1000)} s</span></div>
      <div className="bar"><div style={{ width: `${(left / total) * 100}%` }} /></div>
    </>
  );
}

/* ---------------- Palabra rara ---------------- */

/** Todas las palabras que valían en un tema, de la más rara a la más común. La tuya, resaltada. */
function RaraList({ words, mine }: { words: RaraWord[]; mine?: string }) {
  const groups: [number, string][] = [[10, '🦄 Muy raras · 10'], [6, 'Raras · 6'], [3, 'Normales · 3'], [1, 'Comunes · 1']];
  return (
    <div className="card col" style={{ gap: 10 }}>
      <div className="bold">Palabras que valían ({words.length})</div>
      {groups.map(([pts, label]) => {
        const ws = words.filter((w) => w.pts === pts).sort((a, b) => a.main.localeCompare(b.main, 'es'));
        if (!ws.length) return null;
        return (
          <div key={pts} className="col" style={{ gap: 4 }}>
            <div className="dim small">{label} ({ws.length})</div>
            <div className="chips">{ws.map((w) => <span key={w.main} className={`chip ${w.main === mine ? 'on' : ''}`}>{w.main}</span>)}</div>
          </div>
        );
      })}
    </div>
  );
}

type RaraRes = { word: string; pts: number };
type RaraProg = { k: number; deadline: number; res: (RaraRes | null)[]; between: boolean };

export function PalabraRara() {
  const s = useApp();
  const { run } = useAct();
  useTick();
  const themes = useMemo(() => raraThemesFor(s.today), [s.today]);
  const done = s.games.find((g) => g.game === 'rara' && g.day === s.today && g.uid === s.uid);
  const [prog, setProg] = useProgress<RaraProg>('rara', s.today);
  const [text, setText] = useState('');
  const [maybe, setMaybe] = useState<RaraWord | null>(null);
  const [openList, setOpenList] = useState<string | null>(null);
  const paid = useRef(false);
  const p = prog ?? { k: -1, deadline: 0, res: [], between: false };
  const theme = themes[p.k];
  const left = Math.max(0, p.deadline - Date.now());
  const total = (res: (RaraRes | null)[]) => res.reduce((a, r) => a + (r?.pts || 0), 0);

  const finish = (res: (RaraRes | null)[]) => {
    if (paid.current) return;
    paid.current = true;
    const pts = total(res);
    run(() => earnGame('rara', s.today, pts, pts, { words: res.map((r, i) => ({ theme: themes[i]?.tema, word: r?.word || '', pts: r?.pts || 0 })) }), (c) => `${pts} puntos · +${c} monedas`);
  };
  useEffect(() => { if (prog && prog.k >= themes.length && themes.length && !done) finish(prog.res); }, [prog?.k, !!done]);

  const record = (r: RaraRes) => {
    if (!prog) return;
    const res = [...p.res]; res[p.k] = r;
    setProg({ ...p, res, between: true });
    setText(''); setMaybe(null);
  };
  // Se acaba el tiempo del tema: cuenta 0.
  useEffect(() => { if (prog && p.k >= 0 && p.k < themes.length && !p.between && p.deadline && left === 0) record({ word: '', pts: 0 }); }, [left === 0, p.k, p.between]);

  const next = () => {
    const k = p.k + 1;
    setProg({ k, deadline: k < themes.length ? Date.now() + RARA_SECONDS * 1000 : 0, res: p.res, between: false });
    setText(''); setMaybe(null);
  };
  const submit = () => {
    if (!theme || !text.trim() || p.between) return;
    const c = checkRara(theme, text);
    if (c.kind === 'ok') record({ word: c.word.main, pts: c.word.pts });
    else if (c.kind === 'maybe') setMaybe(c.word);
    else { toast('No está en la lista. Prueba con otra.', 'err'); setText(''); }
  };

  const today = s.games.filter((g) => g.game === 'rara' && g.day === s.today).sort((a, b) => b.score - a.score);
  const yday = dayId(Date.now() - DAY);
  const ywin = s.meta[`rara_${yday}`];

  if (!themes.length) return <><Top title="Palabra rara" backBtn /><div className="page"><div className="empty">Todavía no hay temas.</div></div></>;

  return (
    <>
      <Top title="Palabra rara" backBtn />
      <div className="page">
        {prog === undefined && !done ? <div className="card center dim">Cargando…</div> : done || p.k >= themes.length ? (
          <>
            <div className="card center col"><div className="big">{done?.score ?? total(p.res)} puntos</div><div className="dim">El que más puntos haga hoy se lleva {ECO.raraWinner} monedas mañana.</div></div>
            {(done?.detail?.words?.map((w: any) => w.theme as string) ?? themes.map((t) => t.tema)).map((tema: string) => (
              <div key={tema} className="card col" style={{ gap: 4 }}>
                <div className="bold">{tema}</div>
                {today.map((g) => { const w = (g.detail?.words ?? []).find((x: any) => x.theme === tema); return <div key={g.id} className="row small"><span className="grow">{nameById(g.uid)}</span><span className={w?.word ? '' : 'dim'}>{w?.word || '—'}</span><b style={{ width: 34, textAlign: 'right' }}>{w?.pts || 0}</b></div>; })}
                {(() => {
                  const th = themes.find((t) => t.tema === tema);
                  if (!th) return null;
                  const mineW = (done?.detail?.words ?? []).find((x: any) => x.theme === tema)?.word;
                  return openList === tema
                    ? <><RaraList words={th.words} mine={mineW} /><button className="btn small ghost" onClick={() => setOpenList(null)}>Ocultar palabras</button></>
                    : <button className="btn small ghost" onClick={() => setOpenList(tema)}>Ver las {th.words.length} palabras que valían</button>;
                })()}
              </div>
            ))}
            <div className="card list">{today.map((g, i) => <div key={g.id} className="li"><Person uid={g.uid} right={<b>{i === 0 ? '🦄 ' : ''}{g.score}</b>} /></div>)}</div>
          </>
        ) : p.k < 0 ? (
          <div className="card col center">
            <div style={{ fontSize: 48 }}>🦄</div>
            <h2>¿Cuál es la palabra más rara que se te ocurre?</h2>
            <div className="dim">{RARA_PER_DAY} temas, {RARA_SECONDS} segundos cada uno. Escribe una palabra del tema: cuanto más rara, más puntos (común 1, normal 3, rara 6, muy rara 10). Si no está en la lista, no cuenta y puedes probar otra mientras te quede tiempo. Los mismos temas para todos. Una partida al día, y si sales el reloj sigue.</div>
            {ywin && <div className="notice">Ayer ganó {(ywin.winners as string[]).map(nameById).join(' y ')} con {ywin.points} puntos.</div>}
            <button className="btn primary" onClick={next}>Empezar</button>
          </div>
        ) : (
          <div className="col">
            <div className="dim">Tema {p.k + 1} de {themes.length} · llevas {total(p.res)} puntos</div>
            {!p.between && <Timer left={left} total={RARA_SECONDS * 1000} />}
            <h2 style={{ margin: '8px 0' }}>{theme.tema}</h2>
            {p.between ? (
              <>
                {p.res[p.k]?.word
                  ? <div className="card col center"><div className="big">+{p.res[p.k]!.pts}</div><div className="bold">«{p.res[p.k]!.word}» · {rarityName(p.res[p.k]!.pts)}</div></div>
                  : <div className="card center red bold">Tiempo. 0 puntos.</div>}
                <button className="btn primary" onClick={next}>{p.k + 1 >= themes.length ? 'Ver resultado' : 'Siguiente tema'}</button>
                <RaraList words={theme.words} mine={p.res[p.k]?.word} />
              </>
            ) : maybe ? (
              <div className="card col center">
                <div className="bold">¿Querías decir «{maybe.main}»?</div>
                <div className="row">
                  <button className="btn primary grow" onClick={() => record({ word: maybe.main, pts: maybe.pts })}>Sí</button>
                  <button className="btn grow" onClick={() => { setMaybe(null); }}>No</button>
                </div>
              </div>
            ) : (
              <form className="col" onSubmit={(e) => { e.preventDefault(); submit(); }}>
                <input autoFocus autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} placeholder="Escribe una palabra" value={text} onChange={(e) => setText(e.target.value)} />
                <button className="btn primary" disabled={!text.trim()}>Enviar</button>
              </form>
            )}
          </div>
        )}
      </div>
    </>
  );
}

/* ---------------- Más o menos ---------------- */

type MomProg = { i: number; hits: number; deadline: number; picked: 'a' | 'b' | '__tiempo' | null; over: boolean };

export function MasOMenos() {
  const s = useApp();
  const { run } = useAct();
  useTick();
  const rounds = useMemo(() => momRoundsFor(s.today), [s.today]);
  const done = s.games.find((g) => g.game === 'masomenos' && g.day === s.today && g.uid === s.uid);
  const [prog, setProg] = useProgress<MomProg>('masomenos', s.today);
  const paid = useRef(false);
  const p = prog ?? { i: -1, hits: 0, deadline: 0, picked: null, over: false };
  const r = rounds[p.i];
  const left = Math.max(0, p.deadline - Date.now());
  const finish = (hits: number) => {
    if (paid.current) return;
    paid.current = true;
    run(() => earnGame('masomenos', s.today, hits, hits * ECO.momHit), (c) => `${hits} seguidos · +${c} monedas`);
  };
  useEffect(() => { if (prog?.over && !done) finish(prog.hits); }, [prog?.over, !!done]);
  const choose = (c: 'a' | 'b' | '__tiempo') => {
    if (!prog || p.picked || p.over || !r) return;
    const ok = c !== '__tiempo' && (c === 'a' ? r.a.value > r.b.value : r.b.value > r.a.value);
    const hits = p.hits + (ok ? 1 : 0);
    setProg({ ...p, picked: c, hits, over: !ok || p.i + 1 >= rounds.length });
  };
  useEffect(() => { if (prog && p.i >= 0 && !p.picked && !p.over && p.deadline && left === 0) choose('__tiempo'); }, [left === 0, p.i, p.picked, p.over]);
  const next = () => setProg({ i: p.i + 1, hits: p.hits, deadline: Date.now() + MOM_SECONDS * 1000, picked: null, over: false });
  const today = s.games.filter((g) => g.game === 'masomenos' && g.day === s.today).sort((a, b) => b.score - a.score);

  if (!rounds.length) return <><Top title="Más o menos" backBtn /><div className="page"><div className="empty">Todavía no hay datos.</div></div></>;
  const opt = (c: 'a' | 'b') => {
    const it = r[c];
    const win = r[c].value > r[c === 'a' ? 'b' : 'a'].value;
    const cls = p.picked ? (win ? 'win' : p.picked === c ? 'on' : '') : '';
    return (
      <button key={c} className={`opt ${cls}`} disabled={!!p.picked} onClick={() => choose(c)} style={{ minHeight: 76, flexDirection: 'column', alignItems: 'flex-start' }}>
        <span className="bold" style={{ fontSize: 18 }}>{it.name}</span>
        {p.picked && <span className="dim">{fmtMom(r, it.value)}</span>}
      </button>
    );
  };
  return (
    <>
      <Top title="Más o menos" backBtn />
      <div className="page">
        {prog === undefined && !done ? <div className="card center dim">Cargando…</div> : (done && !(p.over && p.picked && r)) || (p.over && !p.picked) ? (
          <>
            <div className="card center col"><div className="big">{done?.score ?? p.hits} seguidos</div><div className="dim">Mañana, más.</div></div>
            <div className="card list">{today.map((g) => <div key={g.id} className="li"><Person uid={g.uid} right={<b>{g.score}</b>} /></div>)}</div>
          </>
        ) : p.i < 0 ? (
          <div className="card col center">
            <div style={{ fontSize: 48 }}>⚖️</div>
            <h2>¿Cuál tiene más?</h2>
            <div className="dim">Te salen dos cosas y eliges la que tiene más (habitantes, altura, años…). Encadena aciertos hasta que falles: {ECO.momHit} monedas por acierto, hasta {MOM_ROUNDS} seguidos. {MOM_SECONDS} segundos por pregunta. Las mismas para todos hoy. Una partida al día, y si sales el reloj sigue.</div>
            <button className="btn primary" onClick={next}>Empezar</button>
          </div>
        ) : (
          <div className="col">
            <div className="dim">Pregunta {p.i + 1} · {p.hits} seguidos</div>
            {!p.picked && <Timer left={left} total={MOM_SECONDS * 1000} />}
            <h2 style={{ margin: '8px 0' }}>{r.q}</h2>
            {opt('a')}{opt('b')}
            {p.picked && (p.over
              ? <>
                  <div className={p.picked !== '__tiempo' && p.hits === rounds.length ? 'green bold' : 'red bold'}>{p.hits === rounds.length && p.picked !== '__tiempo' ? '¡Perfecto! Las has acertado todas.' : p.picked === '__tiempo' ? 'Tiempo.' : 'Fallo.'} Has hecho {p.hits} seguidos.</div>
                  <button className="btn primary" onClick={() => setProg({ ...p, picked: null })}>Ver resultado</button>
                </>
              : <><div className="green bold">¡Bien!</div><button className="btn primary" onClick={next}>Siguiente</button></>)}
          </div>
        )}
      </div>
    </>
  );
}

/* ---------------- ¿Me conoces? ---------------- */

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function fmtAnswer(q: ConocesQ, a: any) {
  if (a == null || a === '') return '—';
  if (q.type === 'fecha') { const [m, d] = String(a).split('-').map(Number); return `${d} de ${MESES[m - 1]}`; }
  if (q.type === 'amigo') return nameById(String(a));
  if (q.type === 'numero') return Number(a).toLocaleString('es-ES');
  return String(a);
}
function rightAnswer(q: ConocesQ) {
  if (q.type === 'texto') return (q.accepted ?? [String(q.answer)]).join(' / ');
  return fmtAnswer(q, q.answer) + (q.type === 'hora' ? ' (±15 min)' : '');
}

function DateInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  // Se guarda lo elegido aunque falte el otro campo; la respuesta vale cuando están los dos.
  const [part, setPart] = useState<[number, number]>(() => (value ? (value.split('-').map(Number) as [number, number]) : [0, 0]));
  const [m, d] = part;
  const set = (mm: number, dd: number) => { setPart([mm, dd]); onChange(mm && dd ? `${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}` : ''); };
  return (
    <div className="row">
      <select style={{ width: 96, flex: 'none' }} value={d || ''} onChange={(e) => set(m, Number(e.target.value))}><option value="">Día</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
      <select style={{ flex: 1, minWidth: 0, width: 'auto' }} value={m || ''} onChange={(e) => set(Number(e.target.value), d)}><option value="">Mes</option>{MESES.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select>
    </div>
  );
}

/** Lo que contesta un amigo, según el tipo de pregunta. */
function AnswerInput({ q, idx, day, author, value, onChange }: { q: ConocesQ; idx: number; day: string; author: string; value: any; onChange: (v: any) => void }) {
  const s = useApp();
  const opts = useMemo(() => (q.options ? shuffle([...q.options], seeded(`conoces-${day}-${idx}`)) : []), [q, day, idx]);
  switch (q.type) {
    case 'opciones': return <div className="chips">{opts.map((o) => <button key={o} className={`chip ${value === o ? 'on' : ''}`} onClick={() => onChange(o)}>{o}</button>)}</div>;
    case 'amigo': return <div className="chips">{s.users.filter((u) => u.id !== author).map((u) => <button key={u.id} className={`chip ${value === u.id ? 'on' : ''}`} onClick={() => onChange(u.id)}>{u.emoji} {u.name}</button>)}</div>;
    case 'fecha': return <DateInput value={value || ''} onChange={onChange} />;
    case 'hora': return <input type="time" value={value || ''} onChange={(e) => onChange(e.target.value)} />;
    case 'numero': return <input type="number" inputMode="decimal" placeholder="Número" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    default: return <input autoComplete="off" placeholder="Tu respuesta" value={value || ''} onChange={(e) => onChange(e.target.value)} />;
  }
}

/** good: posición de la opción buena (-1 = sin marcar). Por posición y no por texto, para que no cambie al escribir otra opción parecida. */
type Draft = { q: string; type: ConocesType; options: string[]; good: number; answer: string; accepted: string };
const emptyDraft = (): Draft => ({ q: '', type: 'opciones', options: ['', '', '', ''], good: -1, answer: '', accepted: '' });
function toDraft(q: ConocesQ): Draft {
  const good = (q.options ?? []).findIndex((o) => o.trim() === String(q.answer).trim());
  return { q: q.q, type: q.type, options: q.options ?? ['', '', '', ''], good, answer: q.type === 'texto' ? '' : String(q.answer), accepted: (q.accepted ?? []).join(', ') };
}
function fromDraft(d: Draft): ConocesQ {
  return {
    q: d.q, type: d.type, answer: d.type === 'opciones' ? d.options[d.good] ?? '' : d.answer,
    ...(d.type === 'opciones' ? { options: d.options } : {}),
    ...(d.type === 'texto' ? { accepted: d.accepted.split(',').map((x) => x.trim()).filter(Boolean) } : {}),
  };
}

function Editor({ day }: { day: string }) {
  const s = useApp();
  const { busy, run } = useAct();
  const existing = s.conoces.find((c) => c.day === day);
  const [qs, setQs] = useState<Draft[]>(() => existing ? existing.questions.map(toDraft) : Array.from({ length: CONOCES_QUESTIONS }, emptyDraft));
  const [ideasFor, setIdeasFor] = useState<number | null>(null);
  const set = (i: number, patch: Partial<Draft>) => setQs(qs.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  const used = new Set(qs.map((q) => q.q));
  return (
    <div className="col">
      <div className="notice">Mañana te toca a ti. Prepara {CONOCES_QUESTIONS} preguntas sobre ti antes de las {fmtTime(conocesDeadline(day))} de hoy. Hasta entonces las puedes cambiar. Ganas {ECO.conocesAuthor} monedas por prepararlas.</div>
      {qs.map((q, i) => (
        <div key={i} className="card col" style={{ gap: 8 }}>
          <div className="row"><span className="bold grow">Pregunta {i + 1}</span><button className="btn small ghost" onClick={() => setIdeasFor(i)}>💡 Ideas</button></div>
          <input placeholder="Escribe la pregunta" value={q.q} onChange={(e) => set(i, { q: e.target.value })} />
          <div className="chips">{CONOCES_TYPES.map(([t, label]) => <button key={t} className={`chip ${q.type === t ? 'on' : ''}`} onClick={() => set(i, { type: t, answer: '', good: -1 })}>{label}</button>)}</div>
          <div className="dim small">{CONOCES_TYPES.find((t) => t[0] === q.type)![2]}</div>
          {q.type === 'opciones' && q.options.map((o, k) => (
            <div key={k} className="row">
              <button className={`chip ${q.good === k ? 'ok on' : ''}`} title="Marcar como buena" onClick={() => o.trim() && set(i, { good: k })}>{q.good === k ? '✓' : '○'}</button>
              <input className="grow" placeholder={`Opción ${k + 1}`} value={o} onChange={(e) => { const opts = [...q.options]; opts[k] = e.target.value; set(i, { options: opts }); }} />
            </div>
          ))}
          {q.type === 'opciones' && <div className="dim small">Toca el círculo de la opción buena.</div>}
          {q.type === 'texto' && <input placeholder="Respuestas buenas, separadas por comas" value={q.accepted} onChange={(e) => set(i, { accepted: e.target.value })} />}
          {q.type === 'texto' && <div className="dim small">Dan igual las mayúsculas, las tildes y el artículo (el, la…), y se perdonan 1 o 2 letras mal.</div>}
          {q.type === 'fecha' && <DateInput value={q.answer} onChange={(v) => set(i, { answer: v })} />}
          {q.type === 'hora' && <input type="time" value={q.answer} onChange={(e) => set(i, { answer: e.target.value })} />}
          {q.type === 'numero' && <input type="number" inputMode="decimal" placeholder="La respuesta" value={q.answer} onChange={(e) => set(i, { answer: e.target.value })} />}
          {q.type === 'amigo' && <div className="chips">{s.users.filter((u) => u.id !== s.uid).map((u) => <button key={u.id} className={`chip ${q.answer === u.id ? 'on' : ''}`} onClick={() => set(i, { answer: u.id })}>{u.emoji} {u.name}</button>)}</div>}
        </div>
      ))}
      <button className="btn primary" disabled={busy} onClick={() => run(() => saveConoces(day, qs.map(fromDraft)), existing ? 'Cambios guardados' : `Preguntas guardadas · +${ECO.conocesAuthor} monedas`)}>{existing ? 'Guardar cambios' : 'Guardar preguntas'}</button>
      <Sheet open={ideasFor != null} onClose={() => setIdeasFor(null)}>
        <h2>Ideas de preguntas</h2>
        <div className="list">
          {CONOCES_IDEAS.filter(([q]) => !used.has(q)).map(([q, t]) => (
            <button key={q} className="li tap" style={{ textAlign: 'left', width: '100%' }} onClick={() => { set(ideasFor!, { q, type: t, answer: '', options: ['', '', '', ''], good: -1, accepted: '' }); setIdeasFor(null); }}>
              <span className="grow">{q}</span><span className="dim small">{CONOCES_TYPES.find((x) => x[0] === t)![1]}</span>
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

function Results({ r }: { r: ConocesRound }) {
  const s = useApp();
  const res = s.games.filter((g) => g.game === 'conoces' && g.day === r.day).map((g) => ({ ...g, score: conocesHits(r.questions, g) })).sort((a, b) => b.score - a.score);
  const mine = res.find((g) => g.uid === s.uid);
  return (
    <>
      {r.questions.map((q, i) => {
        const hits = res.filter((g) => conocesRight(q, g.detail?.answers?.[i])).length;
        return (
          <div key={i} className="card col" style={{ gap: 4 }}>
            <div className="bold">{i + 1}. {q.q}</div>
            <div>✅ {rightAnswer(q)}</div>
            {mine && <div className={conocesRight(q, mine.detail?.answers?.[i]) ? 'green' : 'red'}>Tú: {fmtAnswer(q, mine.detail?.answers?.[i])}</div>}
            <div className="dim small">La acertaron {hits} de {res.length}</div>
          </div>
        );
      })}
      <div className="card list">
        {res.length === 0 && <div className="empty">Todavía no ha contestado nadie.</div>}
        {res.map((g) => <div key={g.id} className="li"><Person uid={g.uid} right={<b>{g.score}/{r.questions.length}</b>} /></div>)}
      </div>
    </>
  );
}

export function MeConoces() {
  const s = useApp();
  const { busy, run } = useAct();
  const tomorrow = dayId(s.now + DAY);
  const round = s.conoces.find((c) => c.day === s.today);
  const author = conocesAuthorFor(s, s.today);
  const mine = s.games.find((g) => g.game === 'conoces' && g.day === s.today && g.uid === s.uid);
  const prepTomorrow = conocesAuthorFor(s, tomorrow) === s.uid && s.now < conocesDeadline(tomorrow);
  const [answers, setAnswers] = useState<any[]>([]);
  const [tab, setTab] = useState<'hoy' | 'preparar'>(prepTomorrow && !s.conoces.some((c) => c.day === tomorrow) ? 'preparar' : 'hoy');
  const past = s.conoces.filter((c) => c.day < s.today).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 5);
  const [open, setOpen] = useState<string | null>(null);
  const turns = Array.from({ length: Math.min(8, s.users.length) }, (_, k) => dayId(madridTime(s.today, 12) + (k + 1) * DAY));
  const complete = round && round.questions.every((_, i) => answers[i] != null && answers[i] !== '');

  return (
    <>
      <Top title="¿Me conoces?" backBtn />
      <div className="page">
        {prepTomorrow && (
          <div className="seg">
            <button className={tab === 'hoy' ? 'on' : ''} onClick={() => setTab('hoy')}>Hoy</button>
            <button className={tab === 'preparar' ? 'on' : ''} onClick={() => setTab('preparar')}>Mis preguntas de mañana</button>
          </div>
        )}
        {tab === 'preparar' && prepTomorrow ? <Editor day={tomorrow} /> : (
          <>
            {!round ? (
              <div className="card col center">
                <div style={{ fontSize: 48 }}>🤔</div>
                <div className="bold">{author ? `Hoy le tocaba a ${nameById(author)} y no preparó sus preguntas.` : 'Hoy no hay preguntas.'}</div>
                <div className="dim">Cada día le toca a uno de la cuadrilla: prepara 5 preguntas sobre sí mismo y los demás tienen que acertarlas ({ECO.conocesHit} monedas por acierto).</div>
              </div>
            ) : round.uid === s.uid ? (
              <>
                <div className="notice">Hoy preguntan por ti. Mira quién te conoce de verdad.</div>
                <Results r={round} />
              </>
            ) : mine ? (
              <>
                <div className="card center col"><div className="big">{conocesHits(round.questions, mine)}/{round.questions.length}</div><div className="dim">¿Cuánto conoces a {nameById(round.uid)}?</div></div>
                <Results r={round} />
              </>
            ) : (
              <div className="col">
                <div className="card row"><Avatar u={s.userMap[round.uid]} /><div className="grow"><div className="bold">¿Cuánto conoces a {nameById(round.uid)}?</div><div className="dim">{ECO.conocesHit} monedas por acierto. Solo una vez.</div></div></div>
                {round.questions.map((q, i) => (
                  <div key={i} className="card col" style={{ gap: 8 }}>
                    <div className="bold">{i + 1}. {q.q}</div>
                    <AnswerInput q={q} idx={i} day={round.day} author={round.uid} value={answers[i]} onChange={(v) => { const a = [...answers]; a[i] = v; setAnswers(a); }} />
                  </div>
                ))}
                <button className="btn primary" disabled={busy || !complete} onClick={() => run(() => answerConoces(round, round.questions.map((_, i) => answers[i])), (r) => `${r.hits} de ${round.questions.length} · +${r.coins} monedas`)}>{complete ? 'Enviar respuestas' : 'Contesta las 5'}</button>
              </div>
            )}
            <div className="sec"><h2>Próximos turnos</h2></div>
            <div className="card list">
              {turns.map((d) => { const u = conocesAuthorFor(s, d); return u ? <div key={d} className="li"><Person uid={u} sub={fmtDayId(d)} right={s.conoces.some((c) => c.day === d) ? <span className="green small">Preparadas</span> : null} /></div> : null; })}
            </div>
            {past.length > 0 && <div className="sec"><h2>Días anteriores</h2></div>}
            {past.map((r) => (
              <div key={r.id} className="col">
                <button className="card tap row" style={{ textAlign: 'left' }} onClick={() => setOpen(open === r.id ? null : r.id)}>
                  <Avatar u={s.userMap[r.uid]} size="sm" /><div className="grow"><div className="bold">{nameById(r.uid)}</div><div className="dim">{fmtDayId(r.day)}</div></div><span className="dim">{open === r.id ? '▲' : '▼'}</span>
                </button>
                {open === r.id && <Results r={r} />}
              </div>
            ))}
          </>
        )}
      </div>
    </>
  );
}
