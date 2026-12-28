import { buildOptions, ECO } from '../lib/economy';
import { DAY, HOUR, dayId, prevSeasonId, seasonId, weekId, madridTime } from '../lib/time';
import { DEMO_PHOTO } from './demoPhoto';

/** Datos de mentira para el «modo prueba». */
export function buildDemo() {
  const now = Date.now();
  const season = seasonId(now);
  const prev = prevSeasonId(season);
  const week = weekId(now);
  const today = dayId(now);
  const U: [string, string, string, string][] = [
    ['alvaro', 'Alvaro', '😎', '#f5c542'], ['jon', 'Jon', '🐐', '#5cc8ff'], ['mikel', 'Mikel', '🦁', '#7cf29c'], ['ander', 'Ander', '🍺', '#ff8a5c'],
    ['iker', 'Iker', '🎯', '#c38bff'], ['unai', 'Unai', '🚗', '#ff5c8a'], ['asier', 'Asier', '🏄', '#4ad6c0'], ['gorka', 'Gorka', '🧀', '#ffd166'],
  ];
  const db: Record<string, Record<string, any>> = {};
  const put = (col: string, id: string, data: any) => { (db[col] = db[col] || {})[id] = data; };

  U.forEach(([id, name, emoji, color], i) => put('users', id, { name, emoji, color, isAdmin: id === 'alvaro', createdAt: i + 1 }));
  put('users', 'mikel', { ...db.users.mikel, crownUntil: now + 3 * DAY });
  put('users', 'gorka', { ...db.users.gorka, nickname: { text: 'El Gafe', until: now + 4 * DAY, by: 'jon' } });

  const bal: Record<string, number> = { alvaro: 1240, jon: 1580, mikel: 1890, ander: 960, iker: 1110, unai: 730, asier: 1320, gorka: 410 };
  for (const [id] of U) put('wallets', `${season}_${id}`, { uid: id, season, balance: bal[id], lastDaily: id === 'alvaro' ? '' : today, lastWeekly: week });
  const prevBal: Record<string, number> = { alvaro: 2100, jon: 1300, mikel: 2650, ander: 800, iker: 1500, unai: 600, asier: 1100, gorka: 900 };
  for (const [id] of U) put('wallets', `${prev}_${id}`, { uid: id, season: prev, balance: prevBal[id] });
  put('seasons', prev, { champion: 'mikel', ranking: Object.entries(prevBal).sort((a, b) => b[1] - a[1]).map(([uid, balance]) => ({ uid, balance })), at: now - 10 * DAY });

  // Acciones de antes de quitarlas: al abrir, se devuelve lo pagado
  put('holdings', `${season}_alvaro_mikel`, { season, uid: 'alvaro', target: 'mikel', qty: 3, cost: 375 });

  // Apuestas
  const bet = (id: string, b: any) => put('bets', id, { season, proposals: [], votes: {}, maxStake: null, freePrize: 0, aboutUid: null, secret: false, templateId: null, quedadaId: null, ...b });
  const stake = (betId: string, uid: string, optionId: string, amount: number, odds: number, extra: any = {}) =>
    put('stakes', `${betId}_${uid}`, { season, betId, uid, optionId, amount, odds, free: false, createdAt: now - 5 * HOUR, ...extra });

  const o1 = buildOptions([{ id: 'si', label: 'Sí' }, { id: 'no', label: 'No' }], [0.55, 0.45]);
  bet('b1', { kind: 'normal', title: '¿Ganará el Athletic el domingo?', options: o1, creator: 'jon', createdAt: now - 6 * HOUR, closesAt: now + 2 * DAY, status: 'open' });
  stake('b1', 'jon', 'si', 150, o1[0].odds); stake('b1', 'mikel', 'si', 80, o1[0].odds); stake('b1', 'gorka', 'no', 200, o1[1].odds);

  const o2 = buildOptions([{ id: 'si', label: 'Sí' }, { id: 'no', label: 'No' }], [0.4, 0.6], ECO.margin, ['2 de 5', '3 de 5']);
  bet('b2', { kind: 'normal', title: '¿Aprobará Unai el práctico del carné?', options: o2, creator: 'iker', aboutUid: 'unai', createdAt: now - 3 * DAY, closesAt: now - 1 * DAY, status: 'open',
    proposals: [{ optionId: 'si', by: 'iker', at: now - 20 * HOUR, confirms: ['ander'] }] });
  stake('b2', 'iker', 'no', 100, o2[1].odds); stake('b2', 'ander', 'si', 120, o2[0].odds); stake('b2', 'alvaro', 'si', 100, o2[0].odds);

  const people = U.map(([id, name]) => ({ id, label: name }));
  const o3 = buildOptions(people);
  bet('b3', { kind: 'normal', title: '¿Quién llegará antes al próximo plan?', options: o3, creator: 'asier', createdAt: now - 4 * DAY, closesAt: now - 3 * DAY, status: 'resolved', result: 'mikel', resolvedAt: now - 2 * DAY });
  stake('b3', 'gorka', 'jon', 400, o3[1].odds, { settled: true, payout: 0, settledAt: now - 2 * DAY, won: false });
  stake('b3', 'asier', 'mikel', 60, o3[2].odds, { settled: true, payout: Math.round(60 * o3[2].odds), settledAt: now - 2 * DAY, won: true });

  bet('d1', { kind: 'duel', title: 'Te apuesto a que el Athletic gana al Betis', creator: 'jon', createdAt: now - 2 * HOUR, closesAt: now + 3 * DAY, status: 'pending', maxStake: ECO.spectatorMax,
    options: buildOptions([{ id: 'A', label: 'Gana Jon' }, { id: 'B', label: 'Gana Alvaro' }], [0.5, 0.5], ECO.spectatorMargin),
    duel: { statement: 'Te apuesto a que el Athletic gana al Betis', participants: { jon: { side: 'A', amount: 200, accepted: true, paid: true }, alvaro: { side: 'B', amount: 200, accepted: false, paid: false } }, counter: null, rejectedBy: null } });
  bet('d2', { kind: 'duel', title: 'Mikel no aguanta una semana sin Glovo', creator: 'asier', createdAt: now - DAY, closesAt: now + 5 * DAY, status: 'open', maxStake: ECO.spectatorMax,
    options: buildOptions([{ id: 'A', label: 'Gana Asier' }, { id: 'B', label: 'Gana Mikel' }], [0.5, 0.5], ECO.spectatorMargin),
    duel: { statement: 'Mikel no aguanta una semana sin Glovo', participants: { asier: { side: 'A', amount: 150, accepted: true, paid: true }, mikel: { side: 'B', amount: 150, accepted: true, paid: true } }, counter: null, rejectedBy: null } });
  stake('d2', 'unai', 'A', 30, buildOptions([{ id: 'A', label: '' }, { id: 'B', label: '' }], [0.5, 0.5], ECO.spectatorMargin)[0].odds);
  bet('d3', { kind: 'duel', title: 'Te apuesto 300 a que no subes Artxanda andando', creator: 'ander', createdAt: now - 4 * DAY, closesAt: now - 2 * DAY, status: 'rejected', options: o1,
    duel: { statement: 'Te apuesto 300 a que no subes Artxanda andando', participants: { ander: { side: 'A', amount: 300, accepted: true, paid: true }, iker: { side: 'B', amount: 300, accepted: false, paid: false } }, counter: null, rejectedBy: 'iker' } });
  bet('b4', { kind: 'normal', title: '¿Llegará Alvaro tarde a la cena del viernes?', options: o1, creator: 'jon', aboutUid: 'alvaro', secret: true, createdAt: now - HOUR, closesAt: now + DAY, status: 'open' });

  put('history', 'conocido', { c_mikel: 3, c_jon: 2, c_ander: 1, c_nadie: 2, total: 8 });

  // Porra
  const nextFri = madridTime(dayId(now + ((5 - new Date(now).getDay() + 7) % 7 || 7) * DAY), 21, 0);
  const fx: [string, string, number, number, number, number][] = [
    ['Athletic', 'Betis', 0, 0.52, 0.26, 0.22], ['Real Madrid', 'Sevilla', 1, 0.68, 0.18, 0.14], ['Osasuna', 'Real Sociedad', 1.5, 0.33, 0.31, 0.36],
    ['Barcelona', 'Villarreal', 2, 0.64, 0.2, 0.16], ['Alavés', 'Getafe', 2.2, 0.41, 0.33, 0.26],
  ];
  fx.forEach(([h, a, off, ph, pd, pa], i) => {
    const id = `j${i}`;
    const kickoff = nextFri + off * DAY;
    put('matches', id, { jornada: 16, home: h, away: a, kickoff, probs: { h: ph, d: pd, a: pa }, result: null, proposal: null, paid: false, source: 'demo' });
    put('bets', `m_${id}`, { season: seasonId(kickoff), kind: 'match', title: `${h} - ${a}`, matchId: id, options: buildOptions([{ id: '1', label: h }, { id: 'X', label: 'Empate' }, { id: '2', label: a }], [ph, pd, pa]),
      creator: 'alvaro', createdAt: now - DAY, closesAt: kickoff, status: 'open', proposals: [], votes: {}, maxStake: null, freePrize: 0 });
  });
  put('matches', 'p0', { jornada: 15, home: 'Girona', away: 'Athletic', kickoff: now - 4 * DAY, probs: { h: 0.35, d: 0.3, a: 0.35 }, result: { hg: 1, ag: 2 }, proposal: null, paid: false, source: 'demo' });
  put('matches', 'p1', { jornada: 15, home: 'Valencia', away: 'Atlético', kickoff: now - 3 * DAY, probs: { h: 0.25, d: 0.3, a: 0.45 }, result: null, proposal: { hg: 0, ag: 0, by: 'mikel', confirms: [] }, paid: false, source: 'demo' });
  const pk = (m: string, u: string, p: string, hg: number | null, ag: number | null, season2 = season) => put('picks', `${m}_${u}`, { matchId: m, uid: u, pick: p, hg, ag, at: now - 5 * DAY, season: season2 });
  pk('p0', 'alvaro', '2', 1, 2); pk('p0', 'jon', '2', 0, 1); pk('p0', 'gorka', '1', 2, 0); pk('p0', 'mikel', 'X', 1, 1);
  pk('j0', 'jon', '1', 2, 0); pk('j0', 'mikel', '1', null, null);

  // Tienda
  put('purchases', 'pu1', { uid: 'alvaro', itemId: 'nickname', price: 200, boughtAt: now - DAY, usedAt: null });
  put('purchases', 'pu2', { uid: 'alvaro', itemId: 'crown', price: 150, boughtAt: now - 2 * DAY, usedAt: null });
  put('purchases', 'pu3', { uid: 'jon', itemId: 'nickname', price: 200, boughtAt: now - 3 * DAY, usedAt: now - 3 * DAY, target: 'gorka', note: 'El Gafe' });
  put('meta', 'pin', { text: 'Viernes cena en el txoko a las 21:30. ¡No faltéis!', by: 'ander', until: now + 20 * HOUR });

  // Muro y avisos
  const feed = [
    [now - 3 * HOUR, 'jon', 'Jon reta a Alvaro: Te apuesto a que el Athletic gana al Betis (200)', 'duelo'],
    [now - DAY, 'asier', 'Resuelta: ¿Quién llegará antes al próximo plan? → Mikel', 'resultado'],
    [now - 2 * DAY, 'iker', 'Iker se ha rajado: Te apuesto 300 a que no subes Artxanda andando', 'rajado'],
    [now - 3 * DAY, 'jon', 'Jon usa «Poner un mote a alguien durante una semana» con Gorka: El Gafe', 'canje'],
    [now - 10 * DAY, 'mikel', `Mikel es campeón del mes pasado`, 'campeon'],
  ] as const;
  feed.forEach(([at, uid, text, kind], i) => put('feed', `f${i}`, { at, uid, text, kind }));

  // Juegos
  const yday = dayId(now - DAY);
  put('geo', yday, { day: yday, author: 'gorka', photo: DEMO_PHOTO, phrase: 'La noche que perdimos el último metro', answer: { lat: 43.2627, lng: -2.9253, date: '2019-08-24' }, createdAt: now - 26 * HOUR, closesAt: now - 2 * HOUR, paid: false });
  put('geoGuesses', `${yday}_jon`, { round: yday, uid: 'jon', lat: 43.265, lng: -2.93, date: '2019-08-20', dist: 470, days: 4, score: 8300, at: now - 20 * HOUR });
  put('geo', today, { day: today, author: 'jon', photo: DEMO_PHOTO, phrase: 'Pista: había fiestas', answer: { lat: 43.3306, lng: -3.0306, date: '2021-08-21' }, createdAt: now - 3 * HOUR, closesAt: now + 21 * HOUR, paid: false });
  put('geoGuesses', `${today}_mikel`, { round: today, uid: 'mikel', lat: 43.32, lng: -3.01, date: '2021-08-15', dist: 2000, days: 6, score: 7120, at: now - HOUR });
  put('games', `trivial_${today}_mikel`, { game: 'trivial', day: today, uid: 'mikel', score: 8, coins: 40, at: now - 2 * HOUR, season });
  put('games', `trivial_${today}_jon`, { game: 'trivial', day: today, uid: 'jon', score: 6, coins: 30, at: now - HOUR, season });
  put('games', `palabra_${today}_asier`, { game: 'palabra', day: today, uid: 'asier', score: 4, coins: 30, at: now - HOUR, season, detail: { grid: ['bbybb', 'gbybb', 'ggbgb', 'ggggg'] } });
  put('games', `masomenos_${today}_ander`, { game: 'masomenos', day: today, uid: 'ander', score: 7, coins: 21, at: now - HOUR, season });
  put('games', `masomenos_${today}_iker`, { game: 'masomenos', day: today, uid: 'iker', score: 4, coins: 12, at: now - 2 * HOUR, season });

  // Mentes conectadas: ayer jugaron seis (se reparte al abrir) y hoy, dos.
  const mentes: Record<string, string[]> = {
    alvaro: ['playa', 'croquetas', 'resaca', 'queso', 'araña'], jon: ['la playa', 'cocina', 'trabajo', 'piña', 'arañas'], mikel: ['calor', 'croqueta', 'trabajo', 'queso', 'oscuridad'],
    unai: ['mosquitos', 'croquetas', 'trabajo', 'Italia', 'oscuridad'], asier: ['Playa', 'croquetas', 'sueño', 'keso', 'examen'], gorka: ['calor', 'bizcocho', 'resaca', 'queso', 'suegra'],
  };
  for (const [uid, as] of Object.entries(mentes)) put('games', `mentes_${yday}_${uid}`, { game: 'mentes', day: yday, uid, score: 0, coins: 0, paid: false, at: now - DAY, season,
    detail: { answers: ['verano', 'abuela', 'lunes', 'pizza', 'miedo'].map((w, i) => ({ w, a: as[i] })) } });
  for (const uid of ['jon', 'unai']) put('games', `mentes_${today}_${uid}`, { game: 'mentes', day: today, uid, score: 0, coins: 0, paid: false, at: now - HOUR, season, detail: { answers: [] } });

  // ¿Me conoces?: el protagonista de hoy, por turno (mismo cálculo que la app).
  const dn = (day: string) => { const [y, m, d] = day.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / DAY); };
  const conAuthor = U[(dn(today) + 3) % U.length][0];
  const other = U.find(([id]) => id !== conAuthor && id !== 'alvaro')![0];
  put('conoces', today, { day: today, uid: conAuthor, at: now - 12 * HOUR, questions: [
    { q: '¿Qué día es mi cumpleaños?', type: 'fecha', answer: '03-14' },
    { q: '¿Qué pido siempre en el bar?', type: 'opciones', options: ['Kalimotxo', 'Caña', 'Zurito', 'Agua con gas'], answer: 'Zurito' },
    { q: '¿Con quién de la cuadrilla hablo más por privado?', type: 'amigo', answer: other },
    { q: '¿A qué hora me levanto los domingos?', type: 'hora', answer: '11:30' },
    { q: '¿Cuál es mi comida favorita?', type: 'texto', answer: 'bacalao al pil pil', accepted: ['bacalao al pil pil', 'bacalao', 'pil pil'] },
  ] });
  put('games', `conoces_${today}_${other}`, { game: 'conoces', day: today, uid: other, score: 3, coins: 30, at: now - 3 * HOUR, season, detail: { answers: ['03-14', 'Caña', other, '11:00', 'bakalao'] } });
  return db;
}
