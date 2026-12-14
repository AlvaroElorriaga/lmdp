import { useState } from 'react';
import { useApp } from '../data/store';
import { Top, Avatar, Name, Spark, Sheet, useAct, Coins } from '../components/ui';
import { priceOf, tradeStock, weekActivity, stockChange, balanceOf, portfolioOf } from '../data/actions';
import { ECO, fmtCoins } from '../lib/economy';
import { HOUR } from '../lib/time';

const TUT = [
  ['📈', 'Cada amigo es una acción', 'Todos empiezan valiendo 100. Compras acciones de quien crees que va a tener buena semana.'],
  ['🗓️', 'El precio cambia cada lunes', 'Sube si ganó monedas, acertó la porra o vino a las quedadas. Baja si perdió apuestas o duelos. Si mucha gente lo compra, sube un poco más.'],
  ['💰', 'Compra barato, vende caro', `Vendes cuando quieras al precio del momento. Máximo ${ECO.stockMaxQty} acciones de cada persona. Lo que tienes en acciones cuenta para el ranking del mes.`],
];

export function Acciones() {
  const s = useApp();
  const { busy, run } = useAct();
  const [tut, setTut] = useState(localStorage.getItem('lmdp-tut-acciones') ? -1 : 0);
  const [sel, setSel] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  if (tut >= 0) {
    const [em, t, d] = TUT[tut];
    return (
      <>
        <Top title="Acciones" backBtn />
        <div className="page">
          <div className="card tut"><div className="em">{em}</div><h2>{t}</h2><div className="muted">{d}</div></div>
          <div className="dots">{TUT.map((_, i) => <i key={i} className={i === tut ? 'on' : ''} />)}</div>
          <button className="btn primary" onClick={() => { if (tut < 2) setTut(tut + 1); else { localStorage.setItem('lmdp-tut-acciones', '1'); setTut(-1); } }}>{tut < 2 ? 'Siguiente' : '¡Entendido!'}</button>
        </div>
      </>
    );
  }
  const weekStart = Date.parse(s.week) - HOUR;
  const rows = s.users.map((u) => {
    const st = s.stocks.find((x) => x.id === u.id);
    const hist = (st?.history ?? []).map((h) => h.price);
    const prev = hist.length > 1 ? hist[hist.length - 2] : hist[0] ?? ECO.stockStart;
    const price = priceOf(s, u.id);
    const held = s.holdings.find((h) => h.uid === s.uid && h.target === u.id && h.season === s.season);
    const proj = stockChange(weekActivity(s, u.id, weekStart, s.now + 1));
    return { u, price, change: prev ? (price - prev) / prev : 0, hist, held, proj };
  }).sort((a, b) => b.price - a.price);
  const r = rows.find((x) => x.u.id === sel);
  const myVal = portfolioOf(s, s.uid!);
  const myCost = s.holdings.filter((h) => h.uid === s.uid && h.season === s.season).reduce((a, h) => a + h.cost, 0);
  return (
    <>
      <Top title="Acciones" backBtn />
      <div className="page">
        <div className="card row">
          <div className="grow kpi"><span className="dim">Tu cartera</span><b><Coins n={myVal} /></b></div>
          <div className="kpi right"><span className="dim">Ganancia</span><b className={myVal - myCost >= 0 ? 'green' : 'red'}>{myVal - myCost >= 0 ? '+' : ''}{fmtCoins(myVal - myCost)}</b></div>
        </div>
        <div className="card list">
          {rows.map((x) => (
            <button key={x.u.id} className="li" style={{ width: '100%', textAlign: 'left' }} onClick={() => { setSel(x.u.id); setQty(1); }}>
              <Avatar u={x.u} size="sm" />
              <div className="grow"><Name u={x.u} /><div className="dim">{x.held?.qty ? `Tienes ${x.held.qty}` : ' '}</div></div>
              <Spark values={x.hist} w={70} h={26} />
              <div className="right" style={{ width: 70 }}><div className="bold num">{x.price}</div><div className={`small ${x.change >= 0 ? 'green' : 'red'}`}>{x.change >= 0 ? '▲' : '▼'} {Math.abs(Math.round(x.change * 100))}%</div></div>
            </button>
          ))}
        </div>
        <button className="btn ghost small" onClick={() => setTut(0)}>¿Cómo funciona?</button>
      </div>
      <Sheet open={!!r} onClose={() => setSel(null)}>
        {r && (
          <>
            <div className="row"><Avatar u={r.u} /><div className="grow"><h2><Name u={r.u} /></h2><div className="dim">Precio {r.price} · tienes {r.held?.qty ?? 0}</div></div></div>
            <div className="card"><Spark values={r.hist.length ? r.hist : [r.price]} w={320} h={90} /><div className="dim">Últimas {r.hist.length} semanas</div></div>
            <div className="notice">Esta semana, de momento: {r.proj >= 0 ? 'subiría' : 'bajaría'} un {Math.abs(Math.round(r.proj * 100))} % el lunes.</div>
            <div className="row">
              <button className="btn small" onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
              <div className="grow center big" style={{ fontSize: 26 }}>{qty}</div>
              <button className="btn small" onClick={() => setQty(qty + 1)}>+</button>
            </div>
            <div className="grid2">
              <button className="btn primary" disabled={busy || qty * r.price > balanceOf(s, s.uid!)} onClick={() => run(() => tradeStock(r.u.id, qty), `Compradas ${qty}`)}>Comprar · {fmtCoins(qty * r.price)}</button>
              <button className="btn" disabled={busy || (r.held?.qty ?? 0) < qty} onClick={() => run(() => tradeStock(r.u.id, -qty), `Vendidas ${qty}`)}>Vender · {fmtCoins(qty * r.price)}</button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}
