import { useMemo, useState } from 'react';
import { useApp } from '../data/store';
import { Top, useAct, go, Toggle, Seg, Avatar, Name, AmountInput } from '../components/ui';
import { createBet, createDuel, optionItems, historyProbs, balanceOf } from '../data/actions';
import { IDEAS, type Idea } from '../content/ideas';
import { buildOptions, fmtOdds, parseOdds, MANUAL_ODDS_MIN, MANUAL_ODDS_MAX } from '../lib/economy';
import { DAY, HOUR, dayId, madridTime } from '../lib/time';

type Kind = 'yesno' | 'people' | 'list';

function closePresets(now: number): [string, number][] {
  const today = dayId(now);
  const tonight = madridTime(today, 23, 59);
  return [
    ['1 hora', now + HOUR],
    ['Hoy 23:59', tonight > now + 2 * 60000 ? tonight : now + 3 * HOUR],
    ['Mañana', madridTime(dayId(now + DAY), 23, 59)],
    ['3 días', now + 3 * DAY],
    ['1 semana', now + 7 * DAY],
  ];
}

function toLocalInput(ts: number) {
  const d = new Date(ts - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

export function CreateBet({ ideas }: { ideas?: boolean }) {
  const s = useApp();
  const { busy, run } = useAct();
  const [showIdeas, setShowIdeas] = useState(!!ideas);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('Todas');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<Kind>('yesno');
  const [list, setList] = useState('');
  const [about, setAbout] = useState<string>('');
  const [secret, setSecret] = useState(false);
  const presets = useMemo(() => closePresets(Date.now()), []);
  const [closes, setCloses] = useState(presets[2][1]);
  const [ideaId, setIdeaId] = useState<string | null>(null);
  const [oddsMode, setOddsMode] = useState<'app' | 'mano'>('app');
  const [typed, setTyped] = useState<Record<string, string>>({});

  const cats = ['Todas', ...new Set(IDEAS.map((i) => i.cat))];
  const filtered = IDEAS.filter((i) => (cat === 'Todas' || i.cat === cat) && i.title.toLowerCase().includes(q.toLowerCase()));

  const items = kind === 'yesno' ? optionItems('yesno', []) : kind === 'people' ? optionItems('people', s.users.map((u) => u.id).filter((u) => u !== about)) : list.split('\n').map((x) => x.trim()).filter(Boolean).map((label, i) => ({ id: `o${i}`, label }));
  const h = historyProbs(ideaId, items.map((i) => i.id));
  const preview = items.length >= 2 ? buildOptions(items, h.probs) : [];
  // Solo el administrador puede poner las cuotas a mano; de partida salen las de la app.
  const manual = !!s.me?.isAdmin && oddsMode === 'mano';
  const oddsKey = (o: { id: string; label: string }) => `${o.id}:${o.label}`;
  const manualRows = preview.map((o) => {
    const text = typed[oddsKey(o)] ?? fmtOdds(o.odds);
    return { ...o, text, value: parseOdds(text) };
  });
  const manualOk = manualRows.every((r) => r.value !== null);

  const useIdea = (i: Idea) => {
    setTitle(i.title);
    setIdeaId(i.id);
    if (i.opts === 'yesno') setKind('yesno');
    else if (i.opts === 'people') setKind('people');
    else { setKind('list'); setList(i.opts.join('\n')); }
    setShowIdeas(false);
  };

  if (showIdeas) {
    return (
      <>
        <Top title="Banco de ideas" backBtn />
        <div className="page">
          <input placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="scrollx">{cats.map((c) => <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>)}</div>
          <div className="dim">{filtered.length} ideas. Toca una para lanzarla.</div>
          {filtered.map((i) => (
            <button key={i.id} className="opt" onClick={() => useIdea(i)}>
              <div className="grow"><div className="bold">{i.title}</div><div className="dim">{i.cat} · {i.opts === 'yesno' ? 'Sí / No' : i.opts === 'people' ? 'Personas' : i.opts.join(' / ')}</div></div>
            </button>
          ))}
          <button className="btn ghost" onClick={() => setShowIdeas(false)}>Escribir la mía</button>
        </div>
      </>
    );
  }

  return (
    <>
      <Top title="Nueva apuesta" backBtn />
      <div className="page">
        <button className="btn ghost small" onClick={() => setShowIdeas(true)}>💡 Elegir del banco de ideas</button>
        <div className="field"><label className="label">¿Sobre qué?</label><textarea value={title} placeholder="¿Llegará Jon antes de las 22:00?" onChange={(e) => { setTitle(e.target.value); setIdeaId(null); }} /></div>
        <div className="field"><label className="label">Opciones</label><Seg value={kind} onChange={setKind} options={[['yesno', 'Sí / No'], ['people', 'Personas'], ['list', 'Otras']]} /></div>
        {kind === 'yesno' && <div className="dim">Se apuesta a «Sí» o a «No».</div>}
        {kind === 'people' && <div className="dim">Cada opción es una persona de la cuadrilla: «¿Quién llega el último?».</div>}
        {kind === 'list' && (
          <>
            <div className="dim">Escribe tú las opciones, una en cada línea (mínimo 2). Por ejemplo, para «¿A qué hora vuelve Jon?»:</div>
            <textarea value={list} onChange={(e) => setList(e.target.value)} placeholder={'Antes de las 2\nDe 2 a 4\nDespués de las 4'} />
          </>
        )}

        <div className="field">
          <label className="label">¿Es sobre alguien? (no podrá apostar)</label>
          <div className="scrollx">
            <button className={`chip ${!about ? 'on' : ''}`} onClick={() => { setAbout(''); setSecret(false); }}>Nadie</button>
            {s.users.filter((u) => u.id !== s.uid).map((u) => <button key={u.id} className={`chip ${about === u.id ? 'on' : ''}`} onClick={() => setAbout(u.id)}>{u.name}</button>)}
          </div>
        </div>
        {about && (
          <div className="row card"><div className="grow"><div className="bold">Secreta</div><div className="dim">{s.userMap[about]?.name} no la verá hasta que se resuelva</div></div><Toggle on={secret} onChange={setSecret} /></div>
        )}

        <div className="field">
          <label className="label">Se cierra</label>
          <div className="scrollx">{presets.map(([l, t]) => <button key={l} className={`chip ${closes === t ? 'on' : ''}`} onClick={() => setCloses(t)}>{l}</button>)}</div>
          <input type="datetime-local" style={{ marginTop: 8 }} value={toLocalInput(closes)} onChange={(e) => setCloses(new Date(e.target.value).getTime())} />
        </div>

        {preview.length > 0 && (
          <div className="card col">
            {s.me?.isAdmin && <Seg value={oddsMode} onChange={setOddsMode} options={[['app', 'Las pone la app'], ['mano', 'Las pongo yo']]} />}
            {manual ? (
              <>
                <div className="dim">Lo que se cobra por cada moneda apostada: con cuota 2,50, apostar 100 paga 250.</div>
                {manualRows.map((r) => (
                  <label key={r.id} className="row">
                    <span className="grow bold">{r.label}</span>
                    <input inputMode="decimal" aria-label={`Cuota de ${r.label}`} value={r.text} style={{ width: 100, textAlign: 'right', ...(r.value === null ? { borderColor: 'var(--red)' } : {}) }}
                      onFocus={(e) => e.target.select()} onChange={(e) => setTyped({ ...typed, [oddsKey(r)]: e.target.value })} />
                  </label>
                ))}
                {!manualOk && <div className="dim red">Cada cuota tiene que ser un número entre {fmtOdds(MANUAL_ODDS_MIN)} y {MANUAL_ODDS_MAX}.</div>}
              </>
            ) : (
              <>
                <div className="dim">Cuotas que pondrá la app{h.notes ? ' (con el historial)' : ' (sin historial: todas iguales)'}</div>
                <div className="chips">{preview.map((o) => <span key={o.id} className="chip">{o.label} <b className="gold">{fmtOdds(o.odds)}</b></span>)}</div>
              </>
            )}
          </div>
        )}

        <button className="btn primary block" disabled={busy || (manual && !manualOk)} onClick={() => run(async () => {
          const id = await createBet({ title, items, closesAt: closes, aboutUid: about || null, secret, templateId: ideaId, manualOdds: manual ? manualRows.map((r) => r.value!) : null });
          go(`#/apuesta/${id}`);
        }, 'Apuesta creada')}>Lanzar apuesta</button>
      </div>
    </>
  );
}

export function CreateDuel() {
  const s = useApp();
  const { busy, run } = useAct();
  const [opps, setOpps] = useState<string[]>([]);
  const [partners, setPartners] = useState<string[]>([]);
  const [statement, setStatement] = useState('');
  const [amount, setAmount] = useState(100);
  const presets = useMemo(() => closePresets(Date.now()), []);
  const [closes, setCloses] = useState(presets[4][1]);
  const others = s.users.filter((u) => u.id !== s.uid);
  const bal = balanceOf(s, s.uid!);
  const nA = 1 + partners.length;
  const nB = opps.length;
  const myPart = amount - Math.floor(amount / nA) * (nA - 1);
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  return (
    <>
      <Top title="Retar a alguien" backBtn />
      <div className="page">
        <div className="dim">Cualquier combinación: 1 contra 1, 2 contra 1, 4 contra 4, 7 contra 1… Cada lado pone lo mismo en total y dentro de cada lado se reparte a partes iguales.</div>
        <div className="field">
          <label className="label">Rivales ({nB})</label>
          <div className="grid3">
            {others.map((u) => {
              const immune = u.immuneUntil && u.immuneUntil > Date.now();
              return (
                <button key={u.id} className={`opt ${opps.includes(u.id) ? 'on' : ''}`} style={{ flexDirection: 'column', gap: 4 }} disabled={!!immune || partners.includes(u.id)} onClick={() => toggle(opps, setOpps, u.id)}>
                  <Avatar u={u} size="sm" /><Name u={u} />{immune && <span className="tiny">🛡️ inmune</span>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="field">
          <label className="label">Tu equipo (opcional)</label>
          <div className="scrollx">{others.filter((u) => !opps.includes(u.id)).map((u) => <button key={u.id} className={`chip ${partners.includes(u.id) ? 'on' : ''}`} onClick={() => toggle(partners, setPartners, u.id)}>{u.name}</button>)}</div>
        </div>
        {nB > 0 && <div className="chip ok" style={{ alignSelf: 'flex-start' }}>{nA} contra {nB}</div>}
        <div className="field"><label className="label">El reto</label><textarea value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="Te apuesto a que no sacas un 7 en el examen" /></div>
        <div className="field"><label className="label">Cuánto pone cada lado en total</label><AmountInput value={amount} onChange={setAmount} max={bal * nA} quick={[50, 100, 200, 300]} /></div>
        {nB > 0 && amount > 0 && <div className="dim">Pones tú {myPart}{nA > 1 ? ` y cada compañero ~${Math.floor(amount / nA)}` : ''}. Cada rival pone ~{Math.floor(amount / nB)}. El lado que gane se lleva las {amount * 2}.</div>}
        <div className="field">
          <label className="label">Hasta cuándo pueden apostar los demás</label>
          <div className="scrollx">{presets.map(([l, t]) => <button key={l} className={`chip ${closes === t ? 'on' : ''}`} onClick={() => setCloses(t)}>{l}</button>)}</div>
        </div>
        <div className="notice">Tus monedas quedan bloqueadas hasta que se resuelva. Empieza cuando acepten todos; si alguien se raja, se devuelve todo y queda en su perfil.</div>
        <button className="btn primary block" disabled={busy || !nB} onClick={() => run(async () => {
          const id = await createDuel({ opponents: opps, partners, amount, statement, closesAt: closes });
          go(`#/apuesta/${id}`);
        }, 'Reto enviado')}>⚔️ Retar</button>
      </div>
    </>
  );
}
