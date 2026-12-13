import { useState } from 'react';
import { useApp } from '../data/store';
import { Top, Seg, Coins, Avatar, useAct } from '../components/ui';
import { backend } from '../data/backend';
import { nameById } from '../data/actions';
import { VOTE_ID, MONEY_OPTIONS, FREE_ITEMS, REAL_ITEMS, LIMIT_OPTIONS, type ShopVote, type VoteItem, type Want, type PriceView } from '../content/votoTienda';

const PRICE_LABEL: [PriceView, string][] = [['cheap', 'Muy barato'], ['ok', 'Bien'], ['expensive', 'Muy caro']];

function save(uid: string, patch: Record<string, any>) {
  return backend.set('votes', `${VOTE_ID}_${uid}`, { vote: VOTE_ID, uid, at: Date.now(), ...patch }, true);
}

export function Votar() {
  const s = useApp();
  const [tab, setTab] = useState<'votar' | 'resultados'>('votar');
  const votes = s.votes.filter((v) => v.vote === VOTE_ID);
  const mine = votes.find((v) => v.uid === s.uid);
  return (
    <>
      <Top title="🗳️ Votación de la tienda" backBtn />
      <div className="page">
        <Seg value={tab} onChange={setTab} options={[['votar', 'Votar'], ['resultados', `Resultados (${votes.length}/${s.users.length})`]]} />
        {tab === 'votar' ? <Form mine={mine} /> : <Results votes={votes} />}
      </div>
    </>
  );
}

function Form({ mine }: { mine?: ShopVote }) {
  const s = useApp();
  const uid = s.uid!;
  const { run } = useAct();
  const [ideas, setIdeas] = useState(mine?.ideas ?? '');
  const set = (patch: Record<string, any>) => run(() => save(uid, patch));
  const item = (it: VoteItem, euros?: string) => {
    const w = mine?.items?.[it.id];
    const p = mine?.price?.[it.id];
    return (
      <div key={it.id} className="card col" style={{ gap: 6 }}>
        <div className="row"><div className="grow bold">{it.isNew && <span className="chip" style={{ marginRight: 6 }}>Nuevo</span>}{it.name}</div><Coins n={it.price} /></div>
        {euros && <div className="dim">Cuesta unos {euros} del bote</div>}
        <div className="row wrap">
          {([['yes', '👍 Lo quiero'], ['no', '👎 Fuera']] as [Want, string][]).map(([k, l]) => (
            <button key={k} className={`chip tap ${w === k ? 'on' : ''}`} onClick={() => set({ items: { ...(mine?.items ?? {}), [it.id]: k } })}>{l}</button>
          ))}
        </div>
        {w === 'yes' && (
          <div className="row wrap">
            <span className="dim small">Precio:</span>
            {PRICE_LABEL.map(([k, l]) => <button key={k} className={`chip tap ${p === k ? 'on' : ''}`} onClick={() => set({ price: { ...(mine?.price ?? {}), [it.id]: k } })}>{l}</button>)}
          </div>
        )}
      </div>
    );
  };
  const done = FREE_ITEMS.filter((i) => mine?.items?.[i.id]).length;
  return (
    <>
      <div className="dim">Se guarda solo al tocar. Puedes cambiar tu voto cuando quieras, y en Resultados ves cómo va. Para orientarte: cada mes empiezas con 1.000 monedas y ganas unas 700 más solo por entrar.</div>

      <div className="sec"><h2>1. ¿Metemos dinero real?</h2></div>
      {MONEY_OPTIONS.map(([k, l, d]) => (
        <button key={k} className={`opt ${mine?.money === k ? 'on' : ''}`} onClick={() => set({ money: k })}>
          <div className="grow" style={{ textAlign: 'left' }}><div className="bold">{l}</div><div className="dim">{d}</div></div>
        </button>
      ))}

      <div className="sec"><h2>2. Premios sin dinero</h2><span className="dim">{done}/{FREE_ITEMS.length}</span></div>
      <div className="dim">Di cuáles quieres en la tienda y si el precio te parece bien.</div>
      {FREE_ITEMS.map((it) => item(it))}

      <div className="sec"><h2>3. Si hay bote común</h2></div>
      <div className="dim">Solo cuenta si gana «Bote común». Precio: unas 600 monedas por cada euro.</div>
      {REAL_ITEMS.map((it) => item(it, it.euros))}
      <div className="bold" style={{ marginTop: 6 }}>¿Cuántos premios con dinero puede canjear cada uno al mes?</div>
      <div className="row wrap">
        {LIMIT_OPTIONS.map(([k, l]) => <button key={k} className={`chip tap ${mine?.limit === k ? 'on' : ''}`} onClick={() => set({ limit: k })}>{l}</button>)}
      </div>

      <div className="sec"><h2>4. ¿Alguna idea más?</h2></div>
      <textarea rows={3} value={ideas} onChange={(e) => setIdeas(e.target.value)} placeholder="Premios o prendas que meterías, con su precio" />
      <button className="btn primary block" onClick={() => run(() => save(uid, { ideas: ideas.trim() }), 'Guardado')}>Guardar idea</button>
    </>
  );
}

function Results({ votes }: { votes: ShopVote[] }) {
  const s = useApp();
  const missing = s.users.filter((u) => !votes.some((v) => v.uid === u.id));
  const count = (k: string) => votes.filter((v) => v.money === k).length;
  const row = (it: VoteItem, euros?: string) => {
    const yes = votes.filter((v) => v.items?.[it.id] === 'yes').length;
    const no = votes.filter((v) => v.items?.[it.id] === 'no').length;
    const pc = (k: PriceView) => votes.filter((v) => v.items?.[it.id] === 'yes' && v.price?.[it.id] === k).length;
    const cheap = pc('cheap'), ok = pc('ok'), exp = pc('expensive');
    const verdict = cheap > ok && cheap > exp ? 'subirlo' : exp > ok && exp > cheap ? 'bajarlo' : '';
    return { it, yes, no, cheap, ok, exp, verdict, euros };
  };
  const list = (items: VoteItem[], real = false) => items.map((i) => row(i, real ? (i as any).euros : undefined)).sort((a, b) => b.yes - b.no - (a.yes - a.no));
  const show = (r: ReturnType<typeof row>) => (
    <div key={r.it.id} className="li row">
      <div className="grow">
        <div className="bold">{r.it.name}</div>
        <div className="dim small">{r.it.price} monedas{r.euros ? ` · ${r.euros}` : ''} · precio: {r.cheap} barato · {r.ok} bien · {r.exp} caro{r.verdict ? ` → ${r.verdict}` : ''}</div>
      </div>
      <span className={r.yes > r.no ? 'green bold' : r.no > r.yes ? 'red' : 'dim'}>👍 {r.yes} · 👎 {r.no}</span>
    </div>
  );
  const limits = LIMIT_OPTIONS.map(([k, l]) => [l, votes.filter((v) => v.limit === k).length] as const);
  return (
    <>
      <div className="card col">
        <div className="bold">Han votado {votes.length} de {s.users.length}</div>
        {missing.length > 0 && <div className="row wrap">{missing.map((u) => <span key={u.id} className="chip"><Avatar u={u} size="sm" /> {u.name}</span>)}</div>}
        {missing.length > 0 && <div className="dim">Faltan estos.</div>}
      </div>
      <div className="sec"><h2>¿Dinero real?</h2></div>
      <div className="card list">
        {MONEY_OPTIONS.map(([k, l]) => <div key={k} className="li row"><span className="grow bold">{l}</span><span>{count(k)}</span></div>)}
      </div>
      <div className="sec"><h2>Premios sin dinero</h2></div>
      <div className="card list">{list(FREE_ITEMS).map(show)}</div>
      <div className="sec"><h2>Con bote común</h2></div>
      <div className="card list">{list(REAL_ITEMS, true).map(show)}</div>
      <div className="card list">{limits.map(([l, n]) => <div key={l} className="li row"><span className="grow">{l}</span><span>{n}</span></div>)}</div>
      {votes.some((v) => v.ideas) && <>
        <div className="sec"><h2>Ideas</h2></div>
        <div className="card list">{votes.filter((v) => v.ideas).map((v) => <div key={v.uid} className="li"><div className="dim small">{nameById(v.uid)}</div><div>{v.ideas}</div></div>)}</div>
      </>}
    </>
  );
}
