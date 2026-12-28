import { useState } from 'react';
import { useApp } from '../data/store';
import { Top, Coins, useAct, AmountInput, Person, Name, Sheet, Countdown, go } from '../components/ui';
import { phase, PHASE_LABEL, KIND_LABEL, stakesOf } from '../lib/bets';
import { ECO, fmtOdds, maxStakeFor, payoutFor, fmtCoins } from '../lib/economy';
import { fmtDate, fmtTime } from '../lib/time';
import {
  placeStake, proposeResult, confirmResult, voteResult, closeVote, cancelBet, duelAccept, duelReject, duelCounter, duelAcceptCounter,
  roundVote, finishRound, nameById, adminResolve, cashOut, cashoutValue, CASHOUT_GRACE_MIN, balanceOf, isLast, unusedPurchase, usePurchase, visibleTo, proposalAccepted, settleBet,
} from '../data/actions';

export function BetPage({ id }: { id: string }) {
  const s = useApp();
  const { busy, run } = useAct();
  const [sel, setSel] = useState<string | null>(null);
  const [amount, setAmount] = useState(0);
  const [propose, setPropose] = useState(false);
  const [counter, setCounter] = useState(0);
  const [showCounter, setShowCounter] = useState(false);
  const b = s.bets.find((x) => x.id === id);
  if (!b || !visibleTo(b, s.uid!)) return (<><Top title="Apuesta" backBtn /><div className="empty">No encuentro esta apuesta.</div></>);
  const uid = s.uid!;
  const ph = phase(b, s.now);
  const [lab, col] = PHASE_LABEL[ph];
  const stakes = stakesOf(s, b.id);
  const mine = stakes.filter((x) => x.uid === uid);
  const myPaid = mine.find((x) => !x.free && !x.cashedOut);
  const myCash = s.stakes.find((x) => x.betId === b.id && x.uid === uid && x.cashedOut);
  const myFree = mine.find((x) => x.free);
  const quedada = b.quedadaId ? s.quedadas.find((q) => q.id === b.quedadaId) : null;
  const isQ = b.kind === 'quedada' || b.kind === 'votacion';
  const inQ = !!quedada?.members.includes(uid);
  const isPart = !!b.duel?.participants[uid];
  const peeked = s.purchases.some((p) => p.uid === uid && p.itemId === 'peek' && p.note === b.id);
  const showNames = ph !== 'open' || peeked;
  const bal = balanceOf(s, uid);
  const opt = b.options.find((o) => o.id === sel);
  const max = opt ? maxStakeFor(opt.odds, b.kind === 'duel' ? ECO.spectatorMax : b.maxStake) : null;
  const maxNow = Math.min(bal, max ?? Infinity);
  const canPlay = ph === 'open' && b.aboutUid !== uid && !isPart && (!isQ || inQ) && (b.kind !== 'duel' || b.status === 'open');
  const totals: Record<string, number> = {};
  stakes.forEach((x) => (totals[x.optionId] = (totals[x.optionId] || 0) + x.amount));
  const totalAll = Object.values(totals).reduce((a, v) => a + v, 0) || 1;
  const counts: Record<string, number> = {};
  stakes.forEach((x) => (counts[x.optionId] = (counts[x.optionId] || 0) + 1));

  const votes = b.votes ?? {};
  const voteCounts: Record<string, number> = {};
  Object.values(votes).forEach((v) => (voteCounts[v] = (voteCounts[v] || 0) + 1));
  const roundVotes = b.roundVotes ?? {};
  const roundCounts: Record<string, number> = {};
  Object.values(roundVotes).forEach((v) => (roundCounts[v] = (roundCounts[v] || 0) + 1));
  const unduel = unusedPurchase(s, 'unduel');
  const peek = unusedPurchase(s, 'peek');

  const placeLabel = () => {
    if (!opt) return 'Elige una opción';
    if (!amount) return 'Pon una cantidad';
    return `Apostar ${fmtCoins(amount)} → cobras ${fmtCoins(payoutFor(amount, opt.odds, isLast(s, uid)))}`;
  };

  return (
    <>
      <Top title={KIND_LABEL[b.kind]} backBtn />
      <div className="page">
        <div className="col">
          <div className="row wrap">
            <span className={`badge ${col}`}>{lab}</span>
            {b.secret && <span className="badge purple">Secreta para {nameById(b.aboutUid)}</span>}
            {isQ && <span className="badge purple">Solo en la quedada</span>}
          </div>
          <h1 style={{ fontSize: 23 }}>{b.title}</h1>
          <div className="dim">
            Creada por <Name uid={b.creator} /> · {s.now < b.closesAt ? <>{b.kind === 'duel' ? 'apuestas de los demás hasta' : 'cierra en'} {b.kind === 'duel' ? `el ${fmtDate(b.closesAt)}` : <Countdown to={b.closesAt} />}</> : `cerró el ${fmtDate(b.closesAt)} a las ${fmtTime(b.closesAt)}`}
          </div>
        </div>

        {b.kind === 'duel' && b.duel && (
          <div className="card col">
            <div className="row"><span style={{ fontSize: 24 }}>⚔️</span><div className="bold grow">{b.duel.statement}</div></div>
            {(['A', 'B'] as const).map((side) => (
              <div key={side} className="col" style={{ gap: 6 }}>
                <div className="dim">{side === 'A' ? 'Dice que sí' : 'Dice que no'}</div>
                {Object.entries(b.duel!.participants).filter(([, p]) => p.side === side).map(([u, p]) => (
                  <Person key={u} uid={u} sub={p.accepted ? 'Ha aceptado' : 'Pendiente'} right={<Coins n={p.amount} />} />
                ))}
              </div>
            ))}
            {b.duel.counter && <div className="notice">Contraoferta de <Name uid={b.duel.counter.by} />: {b.duel.counter.amount} monedas cada lado.</div>}
            {b.status === 'rejected' && b.duel.rejectedBy && <div className="notice">🐔 <Name uid={b.duel.rejectedBy} /> se rajó. Queda en su perfil.</div>}
            {ph === 'pending' && isPart && !b.duel.participants[uid].accepted && !b.duel.counter && (
              <div className="col">
                <div className="grid2">
                  <button className="btn green" disabled={busy} onClick={() => run(() => duelAccept(b), '¡Duelo aceptado!')}>Aceptar ({b.duel.participants[uid].amount})</button>
                  <button className="btn red" disabled={busy} onClick={() => run(() => duelReject(b), 'Te has rajado')}>Rajarse</button>
                </div>
                {b.duel.participants[uid].side === 'B' && Object.keys(b.duel.participants).length === 2 && (
                  showCounter ? (
                    <div className="row"><input type="number" inputMode="numeric" placeholder="Cantidad" value={counter || ''} onChange={(e) => setCounter(+e.target.value)} /><button className="btn" disabled={busy} onClick={() => run(() => duelCounter(b, counter), 'Contraoferta enviada')}>Enviar</button></div>
                  ) : <button className="btn ghost" onClick={() => setShowCounter(true)}>Contraoferta</button>
                )}
                {unduel && <button className="btn ghost small" onClick={() => run(() => duelReject(b, unduel), 'Rechazado sin quedar como rajado')}>Rechazar con «Echarte atrás sin quedar como rajado»</button>}
              </div>
            )}
            {ph === 'pending' && b.duel.counter && b.creator === uid && (
              <div className="grid2">
                <button className="btn green" disabled={busy} onClick={() => run(() => duelAcceptCounter(b), 'Contraoferta aceptada')}>Aceptar {b.duel.counter.amount}</button>
                <button className="btn red" disabled={busy} onClick={() => run(() => duelReject(b), 'Duelo retirado')}>Retirar duelo</button>
              </div>
            )}
            {ph === 'pending' && b.creator === uid && !b.duel.counter && <button className="btn ghost small" disabled={busy} onClick={() => run(() => duelReject(b), 'Duelo retirado')}>Retirar duelo</button>}
            {b.status === 'open' && isPart && unduel && <button className="btn ghost small" onClick={() => run(() => duelReject(b, unduel), 'Te has echado atrás. Se devuelven las monedas.')}>Echarte atrás (privilegio)</button>}
            {b.status === 'open' && <div className="dim">Los demás pueden apostar quién gana, con máximo {ECO.spectatorMax} y peor cuota.</div>}
          </div>
        )}

        {b.kind === 'votacion' && (
          <div className="card col">
            <div className="bold">🍺 ¿Quién paga la ronda?</div>
            <div className="dim">Votan los de la quedada. Gana el más votado y la apuesta se resuelve sola.</div>
            {ph === 'open' && inQ && (
              <div className="grid2">
                {quedada!.members.map((u) => (
                  <button key={u} className={`opt ${roundVotes[uid] === u ? 'on' : ''}`} onClick={() => run(() => roundVote(b, u))}><Name uid={u} /></button>
                ))}
              </div>
            )}
            <div className="dim">{Object.keys(roundVotes).length} de {quedada?.members.length ?? 0} han votado</div>
            {ph !== 'open' && ph !== 'resolved' && <button className="btn primary" disabled={busy} onClick={() => run(() => finishRound(b), 'Resuelta')}>Ver a quién le toca</button>}
            {ph === 'resolved' && <div className="row wrap">{Object.entries(roundCounts).sort((a, c) => c[1] - a[1]).map(([u, n]) => <span key={u} className="chip">{nameById(u)} · {n}</span>)}</div>}
          </div>
        )}

        {!(b.kind === 'duel' && (b.status === 'pending' || b.status === 'rejected' || b.status === 'cancelled')) && <div className="col">
          <div className="sec"><h2>{b.kind === 'duel' ? 'Apuestas de los demás' : ph === 'open' ? 'Opciones' : 'Cómo quedó'}</h2><span className="dim">Apostado entre todos <Coins n={Object.values(totals).reduce((a, v) => a + v, 0)} /></span></div>
          {b.options.map((o) => {
            const win = b.result === o.id;
            const disabled = !canPlay || o.id === uid || !!myPaid;
            return (
              <button key={o.id} className={`opt ${sel === o.id ? 'on' : ''} ${win ? 'win' : ''}`} disabled={disabled && !win && sel !== o.id && ph === 'open' && !!myPaid} onClick={() => canPlay && o.id !== uid && setSel(o.id)}>
                <div className="grow">
                  <div className="bold">{win && '✅ '}{o.label}</div>
                  <div className="dim">{o.note ? `Historial: ${o.note} · ` : ''}{counts[o.id] || 0} {counts[o.id] === 1 ? 'jugada' : 'jugadas'} · {fmtCoins(totals[o.id] || 0)}</div>
                  <div className="bar" style={{ marginTop: 6 }}><div style={{ width: `${((totals[o.id] || 0) / totalAll) * 100}%` }} /></div>
                </div>
                <span className="odds">{fmtOdds(o.odds)}</span>
              </button>
            );
          })}
          {ph === 'open' && <div className="dim">{b.manualOdds ? `Cuota fija: la ha puesto a mano ${nameById(b.creator)} y no cambia.` : `Cuota fija: se calcula al abrir ${b.templateId ? 'con el historial ' : ''}y no cambia.`} Cuánto se ha apostado sí se ve; quién, al cerrar.</div>}
        </div>}

        {canPlay && (
          <div className="card col">
            {isQ && b.kind !== 'votacion' && (
              <>
                <div className="bold">1. Pronóstico gratis</div>
                <div className="dim">Elige opción sin poner nada. Si aciertas, te llevas {b.freePrize || ECO.freePrize} monedas.</div>
                {myFree ? <div className="chip ok">Tu pronóstico: {b.options.find((o) => o.id === myFree.optionId)?.label}</div> : (
                  <button className="btn" disabled={!sel || busy} onClick={() => run(() => placeStake(b.id, sel!, 0, true), 'Pronóstico hecho')}>{sel ? `Pronóstico gratis: ${opt?.label}` : 'Elige una opción arriba'}</button>
                )}
                <div className="bold" style={{ marginTop: 6 }}>2. Apuesta con monedas (si quieres)</div>
              </>
            )}
            {myPaid ? (
              <>
                <div className="chip ok">Has apostado {fmtCoins(myPaid.amount)} a {b.options.find((o) => o.id === myPaid.optionId)?.label} (cuota {fmtOdds(myPaid.odds)})</div>
                <CashOut st={myPaid} />
              </>
            ) : (
              <>
                <AmountInput value={amount} onChange={setAmount} max={maxNow} />
                {max != null && <div className="dim">Máximo en esta: {max}{opt && opt.odds < ECO.safeOdds ? ' (es muy clara)' : ''}</div>}
                <button className="btn primary" disabled={!opt || !amount || busy} onClick={() => run(() => placeStake(b.id, sel!, amount), '¡Apuesta hecha!').then(() => setAmount(0))}>{placeLabel()}</button>
                {isLast(s, uid) && <div className="dim gold">Vas último: cobras un 10 % extra de lo que ganes.</div>}
                {myCash && <div className="dim">Retiraste {fmtCoins(myCash.amount)} y recuperaste {fmtCoins(myCash.payout || 0)}. Puedes volver a apostar.</div>}
              </>
            )}
          </div>
        )}
        {ph === 'open' && isQ && !inQ && <div className="notice">Esta apuesta es de la quedada: solo pueden jugar los que están allí. <a onClick={() => go('#/quedada')}>Unirme a la quedada</a></div>}
        {ph === 'open' && b.aboutUid === uid && <div className="notice">Es sobre ti: no puedes apostar.</div>}
        {ph === 'open' && peek && !peeked && stakes.length > 0 && <button className="btn ghost small" onClick={() => run(() => usePurchase(peek, { betId: b.id }), 'Ya puedes ver quién apuesta a qué')}>👀 Usar «Ver a qué apuesta la gente»</button>}

        {(ph === 'closed' || ph === 'voting' || (b.kind === 'duel' && b.status === 'open')) && b.kind !== 'votacion' && b.kind !== 'match' && (
          <div className="card col">
            <div className="bold">Resultado</div>
            {(b.proposals ?? []).length === 0 && <div className="dim">{b.kind === 'duel' ? 'Cuando se sepa, uno lo propone y el otro (o dos testigos) lo confirma.' : 'Cualquiera propone lo que ha pasado y, con dos que lo confirmen, se reparte.'}</div>}
            {(b.proposals ?? []).map((p, i) => (
              <div key={i} className="row">
                <div className="grow">
                  <div><Name uid={p.by} /> dice: <b>{b.options.find((o) => o.id === p.optionId)?.label}</b></div>
                  <div className="dim">{p.confirms.length ? `Confirman: ${p.confirms.map(nameById).join(', ')}` : 'Nadie lo ha confirmado aún'}</div>
                </div>
                {ph !== 'voting' && p.by !== uid && !p.confirms.includes(uid) && <button className="btn small green" disabled={busy} onClick={() => run(() => confirmResult(b, i), 'Confirmado')}>Confirmar</button>}
                {ph !== 'voting' && proposalAccepted(b, p) && (b.proposals?.length ?? 0) === 1 && <button className="btn small" onClick={() => run(() => settleBet(b.id, p.optionId, 'confirmado'))}>Repartir</button>}
              </div>
            ))}
            {ph !== 'voting' && <button className="btn" onClick={() => setPropose(true)}>{(b.proposals ?? []).length ? 'Proponer otro resultado' : 'Decir qué ha pasado'}</button>}
            {ph === 'voting' && (
              <>
                <div className="notice">No hay acuerdo o han pasado 48 horas: vota toda la cuadrilla. Gana lo que tenga más de la mitad de votos.</div>
                {b.options.map((o) => (
                  <button key={o.id} className={`opt ${votes[uid] === o.id ? 'on' : ''}`} onClick={() => run(() => voteResult(b, o.id), 'Voto registrado')}>
                    <div className="grow bold">{o.label}</div><span className="dim">{voteCounts[o.id] || 0} votos</span>
                  </button>
                ))}
                <button className="btn ghost small" onClick={() => run(() => closeVote(b), 'Votación cerrada')}>Cerrar votación</button>
              </>
            )}
          </div>
        )}

        {(showNames && stakes.length > 0) && (
          <div className="card">
            <div className="bold" style={{ marginBottom: 6 }}>Quién ha jugado {peeked && ph === 'open' && <span className="badge gold">👀 privilegio</span>}</div>
            <div className="list">
              {stakes.sort((a, c) => c.amount - a.amount).map((x) => (
                <div key={x.id} className="li">
                  <Person uid={x.uid} sub={`${b.options.find((o) => o.id === x.optionId)?.label} · ${x.free ? 'pronóstico gratis' : `cuota ${fmtOdds(x.odds)}`}`}
                    right={x.settled ? <span className={x.payout ? 'green bold' : 'red'}>{x.payout ? `+${fmtCoins(x.payout)}` : x.free ? '—' : `-${fmtCoins(x.amount)}`}</span> : <Coins n={x.amount} />} />
                </div>
              ))}
            </div>
          </div>
        )}

        {s.me?.isAdmin && (b.status === 'open' || b.status === 'voting') && b.kind !== 'match' && (
          <details className="card">
            <summary className="bold">👑 Resolver como administrador</summary>
            <div className="col" style={{ marginTop: 8 }}>
              <div className="dim">Reparte ya con el resultado que elijas, sin confirmaciones ni votación. Queda en el muro.</div>
              {b.options.map((o) => <button key={o.id} className="opt" disabled={busy} onClick={() => confirm(`¿Resolver «${b.title}» como «${o.label}»?`) && run(() => adminResolve(b, o.id), 'Resuelta')}><span className="grow bold">{o.label}</span></button>)}
            </div>
          </details>
        )}
        {b.status !== 'resolved' && b.status !== 'cancelled' && b.status !== 'rejected' && ((b.kind !== 'duel' && b.creator === uid && !stakes.some((x) => x.amount > 0)) || s.me?.isAdmin) && (
          <button className="btn ghost small" onClick={() => confirm(b.kind === 'duel' ? '¿Anular el duelo y devolver lo que puso cada uno?' : '¿Anular la apuesta y devolver lo apostado?') && run(() => cancelBet(b), 'Anulada')}>Anular apuesta</button>
        )}
      </div>
      <Sheet open={propose} onClose={() => setPropose(false)}>
        <h2>¿Qué ha pasado?</h2>
        {b.options.map((o) => (
          <button key={o.id} className="opt" onClick={() => { setPropose(false); run(() => proposeResult(b, o.id), 'Propuesto. Faltan confirmaciones.'); }}><span className="bold grow">{o.label}</span></button>
        ))}
      </Sheet>
    </>
  );
}

function CashOut({ st }: { st: import('../types').Stake }) {
  const s = useApp();
  const { busy, run } = useAct();
  const b = s.bets.find((x) => x.id === st.betId)!;
  const v = cashoutValue(st, b, s.now);
  if (!v) return null;
  const grace = s.now - st.createdAt < CASHOUT_GRACE_MIN * 60000;
  return (
    <div className="col" style={{ gap: 4 }}>
      <button className="btn ghost small" disabled={busy} onClick={() => confirm(`¿Retirar la apuesta? Recuperas ${v} de ${st.amount} y deja de contar.`) && run(() => cashOut(st), (n) => `Retirada: +${n}`)}>💸 Retirar apuesta: recuperas {fmtCoins(v)} de {fmtCoins(st.amount)}</button>
      <div className="dim">{grace ? `Durante los ${CASHOUT_GRACE_MIN} primeros minutos te devuelve todo.` : 'Cuanto más cerca del cierre y menos probable tu opción, menos recuperas.'}</div>
    </div>
  );
}
