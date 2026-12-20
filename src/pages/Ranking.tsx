import { useState } from 'react';
import { useApp } from '../data/store';
import { Top, Coins, Person, Avatar, Name, useAct, Sheet, Seg, go } from '../components/ui';
import { ranking, buyItem, usePurchase, balanceOf, nameById, isLast, myQuedada, inPlayOf, repairStake, conocesForgotten } from '../data/actions';
import { SHOP, NAME_COLORS, type ShopItem } from '../content/tienda';
import { seasonName, fmtDate, fmtDayId } from '../lib/time';
import { fmtCoins, ECO } from '../lib/economy';
import type { Purchase } from '../types';

export function RankingPage() {
  const s = useApp();
  const [tab, setTab] = useState<'season' | 'history'>('season');
  const [playOf, setPlayOf] = useState<string | null>(null);
  const r = ranking(s);
  return (
    <>
      <Top title="Ranking" />
      <div className="page">
        <div className="grid3">
          <button className="card tap center" onClick={() => go('#/tienda')}><div style={{ fontSize: 26 }}>🛍️</div><div className="bold small">Tienda</div></button>
          <button className="card tap center" onClick={() => go('#/muro')}><div style={{ fontSize: 26 }}>🐔</div><div className="bold small">Muro</div></button>
          <button className="card tap center" onClick={() => go(`#/perfil/${s.uid}`)}><div style={{ fontSize: 26 }}>👤</div><div className="bold small">Mi perfil</div></button>
        </div>
        <button className="card tap row" onClick={() => go('#/votar')}><span style={{ fontSize: 22 }}>🗳️</span><span className="grow bold" style={{ textAlign: 'left' }}>Votación de la tienda</span><span className="dim">{new Set(s.votes.map((v) => v.uid)).size}/{s.users.length} ›</span></button>
        <Seg value={tab} onChange={setTab} options={[['season', seasonName(s.season).split(' ')[0].replace(/^./, (c) => c.toUpperCase())], ['history', 'Campeones']]} />
        {tab === 'season' ? (
          <>
            <div className="dim">Cuenta el saldo más lo que tienes en juego y en acciones. El día 1 todos vuelven a {fmtCoins(ECO.startBalance)}.</div>
            <div className="card list">
              {r.map((x, i) => (
                <div key={x.uid} className="li">
                  <span className="bold" style={{ width: 22, color: i === 0 ? 'var(--gold)' : undefined }}>{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
                  <div className="grow">
                    <Person uid={x.uid} sub={[x.stocks ? `${fmtCoins(x.stocks)} en acciones` : '', i === r.length - 1 && r.length > 1 ? '🆘 rescate +10 %' : ''].filter(Boolean).join(' · ')} right={<Coins n={x.total} />} />
                    {x.inPlay > 0 && <button className="chip tap" style={{ marginTop: 4 }} onClick={() => setPlayOf(x.uid)}>🎲 {fmtCoins(x.inPlay)} en juego ›</button>}
                  </div>
                </div>
              ))}
            </div>
            <InPlaySheet uid={playOf} onClose={() => setPlayOf(null)} />
          </>
        ) : (
          <div className="card list">
            {s.seasons.length === 0 && <div className="empty">Aún no ha terminado ninguna temporada.</div>}
            {[...s.seasons].sort((a, b) => b.id.localeCompare(a.id)).map((x) => (
              <div key={x.id} className="li"><span style={{ fontSize: 22 }}>🏆</span><div className="grow"><Person uid={x.champion} sub={`Campeón de ${seasonName(x.id)}`} right={<Coins n={x.ranking?.[0]?.balance ?? 0} />} /></div></div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function InPlaySheet({ uid, onClose }: { uid: string | null; onClose: () => void }) {
  const s = useApp();
  const { busy, run } = useAct();
  const list = uid ? inPlayOf(s, uid) : [];
  const admin = !!s.me?.isAdmin;
  return (
    <Sheet open={!!uid} onClose={onClose}>
      <h2>En juego de {uid ? nameById(uid) : ''}</h2>
      <div className="dim">Monedas apostadas en apuestas que aún no se han resuelto. Cuentan para el ranking hasta que se resuelvan.</div>
      <div className="card list">
        {list.length === 0 && <div className="empty">Nada en juego.</div>}
        {list.map(({ st, bet, stuck }) => (
          <div key={st.id} className="li row">
            <button className="grow tap" style={{ textAlign: 'left', background: 'none', border: 0, color: 'inherit', padding: 0 }} onClick={() => { onClose(); go(`#/apuesta/${st.betId}`); }}>
              <div className="bold">{bet?.title ?? 'Apuesta que ya no existe'}</div>
              <div className="dim">{bet?.kind === 'match' ? 'Liga (Porra) · ' : ''}{stuck ? `⚠️ Atascada: la apuesta está ${bet ? (bet.status === 'resolved' ? 'resuelta' : 'anulada') : 'borrada'}` : 'Abierta'}</div>
            </button>
            <Coins n={st.amount} />
            {stuck && admin && <button className="btn small" disabled={busy} onClick={() => run(() => repairStake(st.id), (m) => m)}>Arreglar</button>}
          </div>
        ))}
      </div>
      {list.some((x) => x.stuck) && !admin && <div className="dim">⚠️ Las atascadas las puede arreglar el administrador desde aquí.</div>}
    </Sheet>
  );
}

export function Tienda() {
  const s = useApp();
  const { busy, run } = useAct();
  const [tab, setTab] = useState<'shop' | 'mine'>('shop');
  const [using, setUsing] = useState<Purchase | null>(null);
  const bal = balanceOf(s, s.uid!);
  const mine = s.purchases.filter((p) => p.uid === s.uid).sort((a, b) => (a.usedAt ? 1 : 0) - (b.usedAt ? 1 : 0) || b.boughtAt - a.boughtAt);
  const unused = mine.filter((p) => !p.usedAt).length;
  return (
    <>
      <Top title="Tienda" backBtn />
      <div className="page">
        <Seg value={tab} onChange={setTab} options={[['shop', 'Comprar'], ['mine', `Lo mío${unused ? ` (${unused})` : ''}`]]} />
        {tab === 'shop' ? (
          <>
            <div className="dim">Lo que compras se guarda y lo canjeas cuando quieras, aunque cambie la temporada. Los premios reales los paga el bote común (3 € al mes cada uno).</div>
            {SHOP.map((it) => (
              <div key={it.id} className="card row">
                <div className="grow">
                  <div className="bold">{it.real && '🍺 '}{it.name}</div>
                  {it.real && <div className="dim">Premio real del bote</div>}
                </div>
                <button className={`btn small ${bal >= it.price ? 'primary' : ''}`} disabled={busy || bal < it.price} onClick={() => confirm(`¿Comprar «${it.name}» por ${it.price}?`) && run(() => buyItem(it), 'Comprado. Está en «Lo mío».')}>{fmtCoins(it.price)}</button>
              </div>
            ))}
          </>
        ) : (
          <>
            {mine.length === 0 && <div className="empty">Aún no has comprado nada.</div>}
            {mine.map((p) => {
              const it = SHOP.find((i) => i.id === p.itemId);
              return (
                <div key={p.id} className="card row">
                  <div className="grow">
                    <div className="bold">{it?.name}</div>
                    <div className="dim">{p.usedAt ? `Usado el ${fmtDate(p.usedAt)}${p.target ? ` con ${nameById(p.target)}` : ''}` : `Comprado el ${fmtDate(p.boughtAt)}`}</div>
                  </div>
                  {!p.usedAt && <button className="btn small green" onClick={() => setUsing(p)}>Usar</button>}
                </div>
              );
            })}
          </>
        )}
      </div>
      {using && <UseSheet p={using} item={SHOP.find((i) => i.id === using.itemId)!} onClose={() => setUsing(null)} />}
    </>
  );
}

function UseSheet({ p, item, onClose }: { p: Purchase; item: ShopItem; onClose: () => void }) {
  const s = useApp();
  const { busy, run } = useAct();
  const [target, setTarget] = useState('');
  const [text, setText] = useState('');
  const [color, setColor] = useState(NAME_COLORS[0]);
  const [stakeId, setStakeId] = useState('');
  const myFree = s.stakes.filter((x) => x.uid === s.uid && x.free && !x.settled);
  const myLost = s.stakes.filter((x) => x.uid === s.uid && x.settled && !x.payout && x.amount > 0 && !(x as any).insured && x.season === s.season);
  const needsStake = item.effect === 'freeDouble' || item.effect === 'insurance';
  const stakeList = item.effect === 'freeDouble' ? myFree : myLost;
  return (
    <Sheet open onClose={onClose}>
      <h2>{item.name}</h2>
      {item.effect === 'peek' && <div className="notice">Entra en una apuesta abierta y pulsa «Usar Ver a qué apuesta la gente».</div>}
      {item.effect === 'unduel' && <div className="notice">Se usa desde el duelo: aparece el botón al rechazarlo o dentro de un duelo abierto.</div>}
      {item.effect === 'hint' && <div className="notice">Se usa desde «Dónde y cuándo»: allí aparece el botón de la pista.</div>}
      {item.effect === 'geoTurn' && <div className="notice">Ve a «Dónde y cuándo» y sube la foto: se gasta al subirla.</div>}
      {item.effect === 'extraQuedada' && !myQuedada(s) && <div className="notice">Tienes que estar dentro de una quedada.</div>}
      {item.target && (
        <div className="grid3">
          {s.users.filter((u) => u.id !== s.uid).map((u) => (
            <button key={u.id} className={`opt ${target === u.id ? 'on' : ''}`} style={{ flexDirection: 'column', gap: 3 }} onClick={() => setTarget(u.id)}><Avatar u={u} size="sm" /><Name u={u} /></button>
          ))}
        </div>
      )}
      {item.text && <input placeholder={item.text} value={text} onChange={(e) => setText(e.target.value)} />}
      {item.effect === 'nameColor' && <div className="row">{NAME_COLORS.map((c) => <button key={c} onClick={() => setColor(c)} style={{ width: 34, height: 34, borderRadius: 17, background: c, outline: color === c ? '3px solid white' : 'none' }} />)}</div>}
      {needsStake && (
        <div className="col">
          {stakeList.length === 0 && <div className="dim">{item.effect === 'freeDouble' ? 'No tienes pronósticos gratis sin resolver.' : 'No tienes apuestas perdidas este mes.'}</div>}
          {stakeList.map((x) => {
            const b = s.bets.find((y) => y.id === x.betId);
            return <button key={x.id} className={`opt ${stakeId === x.id ? 'on' : ''}`} onClick={() => setStakeId(x.id)}><div className="grow">{b?.title}<div className="dim">{x.free ? 'Pronóstico gratis' : `${x.amount} perdidas`}</div></div></button>;
          })}
        </div>
      )}
      {!['peek', 'unduel', 'hint', 'geoTurn'].includes(item.effect ?? '') && (
        <button className="btn primary" disabled={busy} onClick={() => run(async () => { await usePurchase(p, { target, text, color, stakeId }); onClose(); }, '¡Canjeado! Se ha avisado a todos.')}>Canjear ahora</button>
      )}
    </Sheet>
  );
}

export function Muro() {
  const s = useApp();
  const losses = s.stakes.filter((x) => x.settled && !x.payout && x.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 8);
  const rajados = s.bets.filter((b) => b.status === 'rejected' && b.duel?.rejectedBy);
  const streaks = s.users.map((u) => {
    const st = s.stakes.filter((x) => x.uid === u.id && x.settled && !x.free).sort((a, b) => ((b as any).settledAt ?? 0) - ((a as any).settledAt ?? 0));
    let n = 0;
    for (const x of st) { if (x.payout) break; n++; }
    return { uid: u.id, n };
  }).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n);
  const forgot = conocesForgotten(s);
  return (
    <>
      <Top title="Muro de la vergüenza" backBtn />
      <div className="page">
        <div className="sec"><h2>💸 Las más gordas perdidas</h2></div>
        <div className="card list">
          {losses.length === 0 && <div className="empty">Nadie ha palmado todavía.</div>}
          {losses.map((x) => { const b = s.bets.find((y) => y.id === x.betId); return <div key={x.id} className="li"><Person uid={x.uid} sub={b?.title} right={<b className="red">-{fmtCoins(x.amount)}</b>} /></div>; })}
        </div>
        <div className="sec"><h2>🐔 Rajados</h2></div>
        <div className="card list">
          {rajados.length === 0 && <div className="empty">Aquí no se raja nadie. De momento.</div>}
          {rajados.map((b) => <div key={b.id} className="li"><Person uid={b.duel!.rejectedBy!} sub={b.duel!.statement} right={<span className="dim">{fmtDate(b.createdAt)}</span>} /></div>)}
        </div>
        <div className="sec"><h2>📉 Rachas negras</h2></div>
        <div className="card list">
          {streaks.length === 0 && <div className="empty">Sin rachas de 2 o más perdidas seguidas.</div>}
          {streaks.map((x) => <div key={x.uid} className="li"><Person uid={x.uid} right={<b className="red">{x.n} seguidas</b>} /></div>)}
        </div>
        <div className="sec"><h2>🙈 Se olvidaron de ¿Me conoces?</h2></div>
        <div className="card list">
          {forgot.length === 0 && <div className="empty">Nadie se ha olvidado de preparar sus preguntas.</div>}
          {forgot.slice(0, 10).map((x) => <div key={x.day} className="li"><Person uid={x.uid} right={<span className="dim">{fmtDayId(x.day)}</span>} /></div>)}
        </div>
        <div className="sec"><h2>📰 Lo último</h2></div>
        <div className="card list">
          {s.feed.slice(0, 25).map((f) => <div key={f.id} className="li"><div className="grow small">{f.text}</div><span className="dim">{fmtDate(f.at)}</span></div>)}
        </div>
      </div>
    </>
  );
}

export function Perfil({ uid }: { uid: string }) {
  const s = useApp();
  const u = s.userMap[uid];
  if (!u) return <><Top title="Perfil" backBtn /><div className="empty">No existe.</div></>;
  const st = s.stakes.filter((x) => x.uid === uid && x.settled && !x.free);
  const won = st.filter((x) => x.payout).length;
  const rajado = s.bets.filter((b) => b.duel?.rejectedBy === uid).length;
  const titles = s.seasons.filter((x) => x.champion === uid);
  const r = ranking(s);
  const pos = r.findIndex((x) => x.uid === uid) + 1;
  const duels = s.bets.filter((b) => b.kind === 'duel' && b.status === 'resolved' && b.duel?.participants[uid]);
  const duelsWon = duels.filter((b) => b.duel!.participants[uid].side === b.result).length;
  return (
    <>
      <Top title="Perfil" backBtn right={uid === s.uid ? <button className="btn small" onClick={() => go('#/ajustes')}>Ajustes</button> : undefined} />
      <div className="page">
        <div className="card col center" style={{ alignItems: 'center' }}>
          <Avatar u={u} size="lg" />
          <h2><Name u={u} /></h2>
          {u.nickname && u.nickname.until > s.now && <div className="dim">Mote puesto por {nameById(u.nickname.by)} (se llama {u.name})</div>}
          {u.headline && u.headline.until > s.now && <div className="notice">«{u.headline.text}» — {nameById(u.headline.by)}</div>}
          <div className="row">{titles.map((t) => <span key={t.id} className="chip on">🏆 {seasonName(t.id)}</span>)}</div>
          {isLast(s, uid) && <span className="chip">🆘 Va último: +10 % en lo que gane</span>}
        </div>
        <div className="grid3">
          <div className="card kpi"><span className="dim">Puesto</span><b>{pos}º</b></div>
          <div className="card kpi"><span className="dim">Saldo</span><b><Coins n={balanceOf(s, uid)} /></b></div>
          <div className="card kpi"><span className="dim">Acierto</span><b>{st.length ? Math.round((won / st.length) * 100) : 0}%</b></div>
          <div className="card kpi"><span className="dim">Apuestas</span><b>{st.length}</b></div>
          <div className="card kpi"><span className="dim">Duelos</span><b>{duelsWon}/{duels.length}</b></div>
          <div className="card kpi"><span className="dim">Rajadas</span><b className={rajado ? 'red' : ''}>{rajado}</b></div>
        </div>
      </div>
    </>
  );
}
