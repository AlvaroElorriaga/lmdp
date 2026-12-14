import { useEffect, useState } from 'react';
import { useApp } from '../data/store';
import { Top, useAct, Toggle, Seg, Coins, Avatar, go } from '../components/ui';
import { adminAdjust, adminSaveConfig, adminSetAdmin, adminDelivered, balanceOf, nameById, ranking, inPlayOf, priceOf, adminRemoveHolding, adminRemoveStake, stuckStakes, repairStake, repairAllStakes, staleQuedadas, adminEndQuedada, adminClearTokens } from '../data/actions';
import { ECO, ECO_DEFAULTS, ECO_FIELDS, FEATURES, FEATURE_LABELS, fmtCoins, type FeatureKey } from '../lib/economy';
import { SHOP } from '../content/tienda';
import { phase } from '../lib/bets';
import { fmtDate } from '../lib/time';

export function Admin() {
  const s = useApp();
  const [tab, setTab] = useState<'dinero' | 'arreglos' | 'config' | 'mas'>('dinero');
  if (!s.me?.isAdmin) return (<><Top title="Administrador" backBtn /><div className="empty">Solo para el administrador.</div></>);
  return (
    <>
      <Top title="👑 Administrador" backBtn />
      <div className="page">
        <Seg value={tab} onChange={setTab} options={[['dinero', 'Dinero'], ['arreglos', 'Arreglos'], ['config', 'Ajustes'], ['mas', 'Más']]} />
        {tab === 'dinero' && <Dinero />}
        {tab === 'arreglos' && <Arreglos />}
        {tab === 'config' && <Config />}
        {tab === 'mas' && <Mas />}
      </div>
    </>
  );
}

function Dinero() {
  const s = useApp();
  const { busy, run } = useAct();
  const [sel, setSel] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<'give' | 'take' | 'set'>('give');
  const [reason, setReason] = useState('');
  const [announce, setAnnounce] = useState(true);
  const rk = ranking(s);
  return (
    <>
      <div className="dim">Toca a alguien para darle, quitarle o fijarle monedas, o para quitarle apuestas en juego y acciones.</div>
      <div className="card list">
        {rk.map((r) => (
          <button key={r.uid} className={`li tap ${sel === r.uid ? 'on' : ''}`} style={{ width: '100%', textAlign: 'left' }} onClick={() => setSel(sel === r.uid ? null : r.uid)}>
            <div className="row"><Avatar u={s.userMap[r.uid]} size="sm" /><div className="grow"><div className="bold">{nameById(r.uid)}</div><div className="dim">En juego {fmtCoins(r.inPlay)} · acciones {fmtCoins(r.stocks)}</div></div><Coins n={r.balance} /></div>
          </button>
        ))}
      </div>
      {sel && (
        <div className="card col">
          <div className="bold">{nameById(sel)} · saldo <Coins n={balanceOf(s, sel)} /></div>
          <Seg value={mode} onChange={setMode} options={[['give', 'Dar'], ['take', 'Quitar'], ['set', 'Fijar saldo']]} />
          <input type="number" inputMode="numeric" placeholder={mode === 'set' ? 'Saldo nuevo' : 'Cantidad'} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <input placeholder="Motivo (opcional)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="row"><span className="grow">Anunciarlo en el muro</span><Toggle on={announce} onChange={setAnnounce} /></div>
          <button className="btn primary" disabled={busy || amount === ''} onClick={() => run(() => adminAdjust(sel, +amount, mode, reason, announce), (d) => `Hecho (${d > 0 ? '+' : ''}${d})`).then(() => { setAmount(''); setReason(''); })}>Aplicar</button>
        </div>
      )}
      {sel && <Extras uid={sel} />}
    </>
  );
}

function Extras({ uid }: { uid: string }) {
  const s = useApp();
  const { busy, run } = useAct();
  const plays = inPlayOf(s, uid);
  const holds = s.holdings.filter((h) => h.uid === uid && h.qty > 0 && h.season === s.season);
  const name = nameById(uid);
  return (
    <>
      <div className="sec"><h2>🎲 En juego de {name}</h2><span className="dim">{plays.length}</span></div>
      {plays.length === 0 && <div className="empty">Nada en juego.</div>}
      {plays.map(({ st, bet }) => (
        <div key={st.id} className="card col" style={{ gap: 6 }}>
          <div className="row"><div className="grow"><div className="bold">{bet?.title ?? 'Apuesta borrada'}</div><div className="dim">{bet?.kind === 'match' ? 'Liga · ' : ''}{bet?.status === 'open' ? 'abierta' : bet?.status ?? ''}</div></div><Coins n={st.amount} /></div>
          <div className="row wrap">
            <button className="btn small" disabled={busy} onClick={() => confirm(`¿Quitar esta apuesta a ${name} y devolverle ${st.amount}?`) && run(() => adminRemoveStake(st.id, true), (m) => m)}>Quitar y devolver</button>
            <button className="btn small red" disabled={busy} onClick={() => confirm(`¿Quitar esta apuesta a ${name} SIN devolverle nada?`) && run(() => adminRemoveStake(st.id, false), (m) => m)}>Quitar sin devolver</button>
          </div>
        </div>
      ))}

      <div className="sec"><h2>📈 Acciones de {name}</h2><span className="dim">{holds.length}</span></div>
      {holds.length === 0 && <div className="empty">No tiene acciones.</div>}
      {holds.map((h) => {
        const value = h.qty * priceOf(s, h.target);
        return (
          <div key={h.id} className="card col" style={{ gap: 6 }}>
            <div className="row"><div className="grow"><div className="bold">{h.qty} de {nameById(h.target)}</div><div className="dim">Pagó {fmtCoins(Math.round(h.cost || 0))} · valen {fmtCoins(value)}</div></div></div>
            <div className="row wrap">
              <button className="btn small" disabled={busy} onClick={() => confirm(`¿Quitarle las acciones y pagarle lo que valen hoy (${value})?`) && run(() => adminRemoveHolding(h.id, 'value'), (m) => m)}>Pagar lo que valen</button>
              <button className="btn small" disabled={busy} onClick={() => confirm(`¿Quitarle las acciones y devolverle lo que pagó (${Math.round(h.cost || 0)})?`) && run(() => adminRemoveHolding(h.id, 'cost'), (m) => m)}>Devolver lo que pagó</button>
              <button className="btn small red" disabled={busy} onClick={() => confirm(`¿Quitarle las acciones SIN devolverle nada?`) && run(() => adminRemoveHolding(h.id, 'none'), (m) => m)}>Quitar sin devolver</button>
            </div>
          </div>
        );
      })}
    </>
  );
}

function Config() {
  const s = useApp();
  const { busy, run } = useAct();
  const cur = () => {
    const eco: Record<string, string> = {};
    ECO_FIELDS.forEach((g) => g.items.forEach(([k, , kind]) => (eco[k] = String(kind === 'pct' ? Math.round((ECO as any)[k] * 1000) / 10 : (ECO as any)[k]))));
    return eco;
  };
  const [eco, setEco] = useState<Record<string, string>>(cur);
  const [feat, setFeat] = useState<Record<string, boolean>>({ ...FEATURES });
  useEffect(() => { setEco(cur()); setFeat({ ...FEATURES }); }, [s.meta.config?.at]);
  const save = (reset = false) => run(async () => {
    const out: Record<string, number> = {};
    if (!reset) {
      for (const g of ECO_FIELDS) for (const [k, label, kind] of g.items) {
        const v = parseFloat(String(eco[k]).replace(',', '.'));
        if (!isFinite(v) || v < 0) throw new Error(`Valor no válido en «${label}»`);
        const val = kind === 'pct' ? v / 100 : v;
        if (val !== (ECO_DEFAULTS as any)[k]) out[k] = val;
      }
    }
    await adminSaveConfig({ eco: out, features: reset ? {} : feat });
  }, reset ? 'Vuelto a los valores de fábrica' : 'Configuración guardada');
  return (
    <>
      <div className="card col">
        <div className="bold">Secciones</div>
        {(Object.keys(FEATURE_LABELS) as FeatureKey[]).map((k) => <div key={k} className="row"><span className="grow">{FEATURE_LABELS[k]}</span><Toggle on={feat[k] !== false} onChange={(v) => setFeat({ ...feat, [k]: v })} /></div>)}
        <div className="dim">Lo que apagues desaparece para todos. Las monedas que ya haya no se tocan.</div>
      </div>
      {ECO_FIELDS.map((g) => (
        <div key={g.group} className="card col">
          <div className="bold">{g.group}</div>
          {g.items.map(([k, label, kind]) => {
            const def = (ECO_DEFAULTS as any)[k];
            const changed = String(kind === 'pct' ? Math.round(def * 1000) / 10 : def) !== String(eco[k]);
            return (
              <div key={k} className="row">
                <div className="grow"><div>{label}</div><div className="tiny dim">De fábrica: {kind === 'pct' ? `${Math.round(def * 1000) / 10} %` : def}{changed ? ' · cambiado' : ''}</div></div>
                <input style={{ width: 90, textAlign: 'right' }} inputMode="decimal" value={eco[k]} onChange={(e) => setEco({ ...eco, [k]: e.target.value })} />
                {kind === 'pct' && <span className="dim">%</span>}
              </div>
            );
          })}
        </div>
      ))}
      <button className="btn primary block" disabled={busy} onClick={() => save()}>Guardar configuración</button>
      <button className="btn ghost small" disabled={busy} onClick={() => confirm('¿Volver todo a los valores de fábrica?') && save(true)}>Volver a los valores de fábrica</button>
      {s.meta.config?.at && <div className="dim center">Último cambio: {fmtDate(s.meta.config.at)}</div>}
    </>
  );
}

function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'hace nada';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `hace ${h} h` : `el ${fmtDate(t)}`;
}

function Arreglos() {
  const s = useApp();
  const { busy, run } = useAct();
  const stuck = stuckStakes(s);
  const oldQ = staleQuedadas(s);
  return (
    <>
      <div className="dim">Cada arreglo toca solo lo que sale en la lista, nada más. Si una lista está vacía, eso está bien.</div>

      <div className="sec"><h2>🎲 Monedas «en juego» atascadas</h2><span className="dim">{stuck.length}</span></div>
      <div className="dim">Apuestas anuladas, resueltas o borradas que siguen contando como «en juego». Arreglar devuelve lo apostado (si se anuló) o paga lo que tocaba (si se resolvió).</div>
      {stuck.length === 0 && <div className="empty">No hay ninguna. ✅</div>}
      {stuck.map(({ st, bet, why }) => (
        <div key={st.id} className="card row">
          <div className="grow"><div className="bold">{nameById(st.uid)} · {bet?.title ?? 'apuesta borrada'}</div><div className="dim">Apuesta {why}{bet?.kind === 'match' ? ' · Liga' : ''}</div></div>
          <Coins n={st.amount} />
          <button className="btn small" disabled={busy} onClick={() => run(() => repairStake(st.id), (m) => m)}>Arreglar</button>
        </div>
      ))}
      {stuck.length > 1 && <button className="btn primary block" disabled={busy} onClick={() => run(() => repairAllStakes(), (n) => `Arregladas ${n}`)}>Arreglar todas</button>}

      <div className="sec"><h2>🍻 Quedadas sin terminar</h2><span className="dim">{oldQ.length}</span></div>
      <div className="dim">Quedadas de días anteriores que nadie terminó.</div>
      {oldQ.length === 0 && <div className="empty">No hay ninguna. ✅</div>}
      {oldQ.map((q) => (
        <div key={q.id} className="card row">
          <div className="grow"><div className="bold">Quedada del {q.day}</div><div className="dim">{q.members.map(nameById).join(', ')}</div></div>
          <button className="btn small" disabled={busy} onClick={() => run(() => adminEndQuedada(q.id), 'Terminada')}>Terminar</button>
        </div>
      ))}

      <div className="sec"><h2>🔔 Avisos</h2></div>
      {(() => {
        const runAt = s.meta.avisos?.runAt as number | undefined;
        const late = !runAt || Date.now() - runAt > 30 * 60000;
        return <div className={late ? 'notice' : 'dim'}>{runAt ? `GitHub ha mirado los avisos por última vez ${ago(runAt)}.` : 'Todavía no consta ninguna pasada de GitHub (hace falta subir la carpeta scripts nueva).'}{late && runAt ? ' Es demasiado: mira en GitHub › Actions que «Avisos y Liga» esté activado.' : ''}</div>;
      })()}
      <div className="dim">Cuántos móviles tiene activados cada uno. Con 0 no le llega nada: tiene que abrir la app desde el icono de la pantalla de inicio e ir a Ajustes › Activar avisos. Si alguien tiene muchos y no le llegan, borra y que los vuelva a activar.</div>
      <div className="card list">
        {s.users.map((u) => {
          const n = u.tokens?.length ?? 0;
          return (
            <div key={u.id} className="li row">
              <Avatar u={u} size="sm" /><span className="grow bold">{u.name}</span>
              <div className="col" style={{ alignItems: 'flex-end', gap: 0 }}>
                <span className={n ? 'green' : 'red'}>{n ? `${n} móvil${n > 1 ? 'es' : ''}` : 'sin avisos'}</span>
                {u.lastPush && <span className={`small ${u.lastPush.fail && !u.lastPush.ok ? 'red' : 'dim'}`}>{u.lastPush.ok ? `✓ llegó ${ago(u.lastPush.at)}` : `✗ falló ${ago(u.lastPush.at)}${u.lastPush.err ? ` (${u.lastPush.err})` : ''}`}</span>}
              </div>
              {n > 0 && <button className="btn small ghost" disabled={busy} onClick={() => confirm(`¿Borrar los móviles guardados de ${u.name}? Tendrá que volver a activar avisos.`) && run(() => adminClearTokens(u.id), 'Borrados')}>Borrar</button>}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Mas() {
  const s = useApp();
  const { busy, run } = useAct();
  const real = s.purchases.filter((p) => SHOP.find((i) => i.id === p.itemId)?.real).sort((a, b) => (a.deliveredAt ? 1 : 0) - (b.deliveredAt ? 1 : 0) || b.boughtAt - a.boughtAt);
  const stuck = s.bets.filter((b) => ['closed', 'voting'].includes(phase(b, s.now)) && b.kind !== 'match');
  return (
    <>
      <div className="sec"><h2>🍺 Premios reales del bote</h2></div>
      {real.length === 0 && <div className="empty">Nadie ha comprado premios reales todavía.</div>}
      {real.map((p) => {
        const it = SHOP.find((i) => i.id === p.itemId)!;
        return (
          <div key={p.id} className="card row">
            <div className="grow"><div className="bold">{it.name}</div><div className="dim">{nameById(p.uid)} · {p.deliveredAt ? `entregado el ${fmtDate(p.deliveredAt)}` : p.usedAt ? 'lo ha canjeado: toca pagar' : 'comprado, sin canjear'}</div></div>
            {!p.deliveredAt && <button className="btn small green" disabled={busy} onClick={() => run(() => adminDelivered(p), 'Marcado como entregado')}>Entregado</button>}
          </div>
        );
      })}

      <div className="sec"><h2>Apuestas atascadas</h2><span className="dim">{stuck.length}</span></div>
      <div className="dim">Cerradas sin resultado o en votación. Desde la apuesta puedes resolverla tú.</div>
      {stuck.map((b) => <button key={b.id} className="card tap" style={{ textAlign: 'left' }} onClick={() => go(`#/apuesta/${b.id}`)}><div className="bold">{b.title}</div><div className="dim">Cerró el {fmtDate(b.closesAt)}</div></button>)}

      <div className="sec"><h2>Administradores</h2></div>
      <div className="card list">
        {s.users.map((u) => <div key={u.id} className="li row"><Avatar u={u} size="sm" /><span className="grow bold">{u.name}</span><Toggle on={!!u.isAdmin} onChange={(v) => run(() => adminSetAdmin(u.id, v), v ? 'Ahora es admin' : 'Ya no es admin')} /></div>)}
      </div>
      <div className="dim">Las cuentas nuevas se crean en Firebase › Authentication › Añadir usuario.</div>
    </>
  );
}
