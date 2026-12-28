import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../data/store';
import { Top, useAct, Person, toast } from '../components/ui';
import { nameById, submitMentes } from '../data/actions';
import { useProgress } from './Juegos';
import { MENTES_MAX_LEN, MENTES_PER_DAY, mentesFor, mentesKey, scoreMentes, type MentesAnswer } from '../content/mentes';
import { ECO } from '../lib/economy';
import { joinNames } from '../lib/weekly';
import { dayId, fmtDayId, DAY, madridTime } from '../lib/time';

/** Lo que puso cada uno un día ya cerrado. */
function MentesResults({ day }: { day: string }) {
  const s = useApp();
  const plays = s.games.filter((g) => g.game === 'mentes' && g.day === day);
  if (!plays.length) return null;
  const r = scoreMentes(plays.map((g) => ({ uid: g.uid, answers: g.detail?.answers ?? [] })));
  const mine = plays.find((g) => g.uid === s.uid);
  const twin = r.twins[s.uid!];
  const names = (uids: string[]) => joinNames(uids.map(nameById));
  return (
    <>
      <div className="sec"><h2>Resultados del {fmtDayId(day)}</h2></div>
      {mine && (
        <div className="card center col">
          <div className="big">{r.points[s.uid!]} punto{r.points[s.uid!] === 1 ? '' : 's'}</div>
          {mine.paid ? <div className="dim">+{mine.coins} monedas</div> : <div className="dim">Las monedas llegan enseguida.</div>}
          {twin?.n
            ? <div className="bold">🔗 Tu mente gemela: {names(twin.uids)} ({twin.n} de {mine.detail?.answers?.length ?? MENTES_PER_DAY})</div>
            : <div className="dim">No coincidiste con nadie. Mente única.</div>}
        </div>
      )}
      {r.words.map(({ w, groups }) => (
        <div key={w} className="card col" style={{ gap: 6 }}>
          <div className="bold">{w}</div>
          {groups.map((g) => (
            <div key={g.uids[0]} className="row small">
              <span className={`chip ${g.uids.includes(s.uid!) ? 'on' : ''}`}>{g.label}</span>
              <span className="grow dim">{names(g.uids)}</span>
              <b>{g.pts ? `+${g.pts}` : '0'}</b>
            </div>
          ))}
        </div>
      ))}
      <div className="card list">
        {[...plays].sort((a, b) => r.points[b.uid] - r.points[a.uid]).map((g) => <div key={g.id} className="li"><div className="grow"><Person uid={g.uid} right={<b>{r.points[g.uid]}</b>} /></div></div>)}
      </div>
    </>
  );
}

type MentesProg = { answers: MentesAnswer[] };

export function Mentes() {
  const s = useApp();
  const { busy, run } = useAct();
  const words = useMemo(() => mentesFor(s.today), [s.today]);
  const played = s.games.filter((g) => g.game === 'mentes' && g.day === s.today);
  const done = played.find((g) => g.uid === s.uid);
  const [prog, setProg] = useProgress<MentesProg>('mentes', s.today);
  const [started, setStarted] = useState(false);
  const [text, setText] = useState('');
  const sent = useRef('');
  const answers = prog?.answers ?? [];
  const word = words[answers.length];
  const yday = dayId(madridTime(s.today, 12) - DAY);

  const send = (list: MentesAnswer[]) => run(() => submitMentes(s.today, list), 'Enviado. Mañana se sabe.');
  // Al acabar se envía solo; también si se cerró la app justo antes de enviarlo.
  useEffect(() => {
    if (prog && answers.length >= words.length && !done && sent.current !== s.today) { sent.current = s.today; send(answers); }
  }, [answers.length, !!done, s.today]);

  const submit = () => {
    const k = mentesKey(text);
    if (!k) return;
    if (k === mentesKey(word)) { toast('No vale repetir la misma palabra', 'err'); return; }
    setProg({ answers: [...answers, { w: word, a: text.trim() }] });
    setText('');
  };

  const who = played.length > 0 && <div className="dim">Ya han jugado hoy: {joinNames(played.map((g) => nameById(g.uid)))}.</div>;

  return (
    <>
      <Top title="Mentes conectadas" backBtn />
      <div className="page">
        {done ? (
          <div className="card col">
            <div className="bold center">🔗 Enviado. Mañana verás con quién has conectado.</div>
            {(done.detail?.answers as MentesAnswer[] ?? []).map((x) => <div key={x.w} className="row small"><span className="grow dim">{x.w}</span><b>{x.a}</b></div>)}
            {who}
          </div>
        ) : prog === undefined ? <div className="card center dim">Cargando…</div> : !word ? (
          <div className="card col center">
            <div className="bold">Ya has contestado las {words.length}</div>
            <button className="btn primary" disabled={busy} onClick={() => send(answers)}>{busy ? 'Enviando…' : 'Enviar'}</button>
          </div>
        ) : !started && !answers.length ? (
          <div className="card col center">
            <div style={{ fontSize: 48 }}>🔗</div>
            <h2>¿Pensáis todos lo mismo?</h2>
            <div className="dim">Salen {MENTES_PER_DAY} palabras, las mismas para todos. Escribe lo primero que te venga con cada una: ganas 1 punto por cada amigo que ponga lo mismo, y cada punto son {ECO.mentesHit} monedas. No se puede cambiar después. Mañana se ve qué puso cada uno.</div>
            {who}
            <button className="btn primary" onClick={() => setStarted(true)}>Empezar</button>
          </div>
        ) : (
          <form className="col" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div className="dim">Palabra {answers.length + 1} de {words.length}</div>
            <h2 className="center" style={{ margin: '12px 0', fontSize: 30 }}>{word}</h2>
            <input autoFocus autoComplete="off" spellCheck={false} maxLength={MENTES_MAX_LEN} placeholder="Lo primero que te venga" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn primary" disabled={!mentesKey(text)}>{answers.length + 1 === words.length ? 'Terminar' : 'Siguiente'}</button>
          </form>
        )}
        {(done || (!started && !answers.length)) && <MentesResults day={yday} />}
      </div>
    </>
  );
}
