/**
 * Proceso automático de LMDP (lo ejecuta GitHub cada 5 minutos, gratis):
 *  1. Manda al móvil los avisos que deja la app en la colección «outbox».
 *  2. ¿Me conoces?: recuerda al protagonista de mañana que prepare sus preguntas y avisa a los demás cuando las hay.
 *  3. Mentes conectadas: avisa a los que jugaron ayer de que ya hay resultados.
 *  4. Si hay clave de football-data.org, carga los partidos de Liga y sus resultados (cada hora).
 *  5. Si hay clave de the-odds-api.com, pone las probabilidades de las casas reales (cada 12 horas).
 */
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

const APP_URL = process.env.APP_URL || 'https://alvaroelorriaga.github.io/lmdp/';
const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
if (!sa.project_id) { console.log('Falta el secreto FIREBASE_SERVICE_ACCOUNT'); process.exit(0); }
initializeApp({ credential: cert(sa) });
const db = getFirestore();
const now = Date.now();
const MIN = 60000, HOUR = 3600000, DAY = 86400000;

/* ---------- Fechas de Madrid (igual que en la app) ---------- */
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
function madrid(ts) { const p = {}; for (const x of fmt.formatToParts(new Date(ts))) p[x.type] = x.value; return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute }; }
function dayId(ts) { const t = madrid(ts); return `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`; }
function seasonId(ts) { const t = madrid(ts); return `${t.y}-${String(t.m).padStart(2, '0')}`; }
function madridTime(day, h, min = 0) {
  const [y, m, d] = day.split('-').map(Number);
  const naive = Date.UTC(y, m - 1, d, h, min);
  const t = madrid(naive);
  return naive - (Date.UTC(t.y, t.m - 1, t.d, t.h, t.min) - naive);
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function seeded(seed) {
  let a = hash(seed) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- Cuotas (igual que en la app) ---------- */
const MARGIN = 0.06;
function buildOptions(items, probs) {
  const s = probs.reduce((a, b) => a + b, 0) || 1;
  return items.map((it, i) => { const p = probs[i] / s; return { id: it.id, label: it.label, prob: p, odds: Math.max(1.01, Math.round((1 / (Math.max(0.001, p) * (1 + MARGIN))) * 100) / 100) }; });
}

/* ---------- Avisos ---------- */
// Este proceso corre cientos de veces al día: solo se lee lo imprescindible (la cuota gratis son 50.000 lecturas diarias).
const users = {};
async function loadUsers() {
  if (Object.keys(users).length) return;
  for (const d of (await db.collection('users').get()).docs) users[d.id] = d.data();
}
// Estado del propio proceso: qué avisos diarios se han mandado ya.
const stateRef = db.collection('meta').doc('avisos');
const state = (await stateRef.get()).data() || {};

async function send(uids, cat, title, body, url = '') {
  await loadUsers();
  const tokens = [];
  const owner = {};
  for (const u of uids) {
    const user = users[u];
    if (!user || (user.notif && user.notif[cat] === false)) continue;
    for (const t of user.tokens || []) { tokens.push(t); owner[t] = u; }
  }
  if (!tokens.length) return 0;
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    webpush: {
      headers: { Urgency: 'high', TTL: String(6 * 3600) },
      notification: { title, body, icon: `${APP_URL}icons/icon-192.png` },
      fcmOptions: { link: APP_URL + (url || '') },
    },
    data: { title, body, url: url || '' },
  });
  const per = {};
  for (const [i, r] of res.responses.entries()) {
    const u = owner[tokens[i]];
    per[u] = per[u] || { ok: 0, fail: 0, err: '' };
    if (r.success) { per[u].ok++; continue; }
    const code = r.error?.code || 'error';
    per[u].fail++; per[u].err = code.replace('messaging/', '');
    console.log(`  ✗ ${users[u]?.name || u}: ${code}`);
    if (code.includes('registration-token-not-registered') || code.includes('invalid-registration-token') || code.includes('invalid-argument')) {
      await db.collection('users').doc(u).update({ tokens: FieldValue.arrayRemove(tokens[i]) });
    }
  }
  // Para el diagnóstico del panel de administrador: último aviso de cada uno.
  for (const [u, x] of Object.entries(per)) {
    await db.collection('users').doc(u).update({ lastPush: { at: Date.now(), title, ...x } }).catch(() => {});
  }
  return res.successCount;
}

const out = await db.collection('outbox').get();
if (out.size) await loadUsers();
// GitHub a veces se retrasa horas. Para no soltar 30 avisos de golpe:
//  - lo que ya no sirve (quedada, apuestas nuevas…) se tira si tiene más de 1 hora;
//  - todo se tira si tiene más de 6 horas (salvo resultados y duelos, hasta 1 día);
//  - si a alguien le tocan 3 o más a la vez, le llega uno solo con el resumen.
const SHORT = new Set(['quedada', 'apuestas', 'sorpresa', 'geo', 'tienda', 'porra']);
const LONG = new Set(['resultados', 'retos']);
const perUser = {};
for (const d of out.docs) {
  const m = d.data();
  const age = now - (m.at || 0);
  const cat = m.cat || 'apuestas';
  const max = SHORT.has(cat) ? HOUR : LONG.has(cat) ? DAY : 6 * HOUR;
  if (age < max) {
    for (const u of m.to || []) {
      const user = users[u];
      if (!user || (user.notif && user.notif[cat] === false)) continue;
      (perUser[u] = perUser[u] || []).push({ ...m, cat });
    }
  } else console.log(`Aviso caducado «${m.title}» (${Math.round(age / MIN)} min)`);
  await d.ref.delete();
}
for (const [u, list] of Object.entries(perUser)) {
  list.sort((a, b) => (a.at || 0) - (b.at || 0));
  try {
    if (list.length <= 2) {
      for (const m of list) console.log(`Aviso «${m.title}» → ${await send([u], m.cat, m.title || 'LMDP', m.body || '', m.url || '')}`);
    } else {
      const last = list.slice(-3).reverse().map((m) => m.title).join(' · ');
      console.log(`Resumen de ${list.length} → ${await send([u], 'resumen', `LMDP: ${list.length} novedades`, last, '')}`);
    }
  } catch (e) { console.error('Aviso fallido', e.message); }
}

await stateRef.set({ runAt: now }, { merge: true });

/* ---------- ¿Me conoces? ---------- */
// Mismo turno que en la app: usuarios por orden de alta y uno cada día.
const today = dayId(now);
const dayNumber = (day) => { const [y, m, d] = day.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / DAY); };
const conocesAuthor = (day) => {
  const order = Object.entries(users).sort((a, b) => (a[1].createdAt ?? 0) - (b[1].createdAt ?? 0) || a[0].localeCompare(b[0])).map(([id]) => id);
  return order.length ? order[(dayNumber(day) + 3) % order.length] : null;
};
const nameOf = (u) => users[u]?.name || '¿?';
try {
  const h = madrid(now).h;
  // A partir de las 19:00, recordar al de mañana que prepare sus preguntas (una vez).
  const tomorrow = dayId(madridTime(today, 12) + DAY);
  if (h >= 19 && h < 23 && state.conocesAviso !== tomorrow) {
    await stateRef.set({ conocesAviso: tomorrow }, { merge: true });
    await loadUsers();
    const tAuthor = conocesAuthor(tomorrow);
    if (tAuthor && !(await db.collection('conoces').doc(tomorrow).get()).exists) {
      console.log('Recordatorio ¿Me conoces? →', await send([tAuthor], 'conoces', '🤔 Mañana te toca', 'Prepara tus 5 preguntas de ¿Me conoces? antes de las 23:00', '#/juego/conoces'));
    }
  }
  // Desde las 9:00, avisar a los demás de que ya hay preguntas (una vez).
  if (h >= 9 && state.conocesHoy !== today) {
    const round = await db.collection('conoces').doc(today).get();
    if (round.exists) {
      await stateRef.set({ conocesHoy: today }, { merge: true });
      await loadUsers();
      const author = round.data().uid;
      console.log('Aviso ¿Me conoces? →', await send(Object.keys(users).filter((u) => u !== author), 'conoces', '🤔 ¿Me conoces?', `¿Cuánto conoces a ${nameOf(author)}? Contesta sus 5 preguntas`, '#/juego/conoces'));
    }
  }
} catch (e) { console.error('¿Me conoces?', e.message); }

/* ---------- Mentes conectadas ---------- */
// Desde las 9:00, avisar a los que jugaron ayer de que ya están los resultados (una vez).
try {
  const yday = dayId(madridTime(today, 12) - DAY);
  if (madrid(now).h >= 9 && state.mentes !== yday) {
    await stateRef.set({ mentes: yday }, { merge: true });
    const games = await db.collection('games').where('day', '==', yday).get();
    const players = games.docs.map((d) => d.data()).filter((g) => g.game === 'mentes').map((g) => g.uid);
    if (players.length > 1) console.log('Aviso Mentes conectadas →', await send(players, 'mentes', '🔗 Mentes conectadas', 'Ya se sabe con quién conectaste ayer', '#/juego/mentes'));
  }
} catch (e) { console.error('Mentes conectadas', e.message); }

/* ---------- Liga (football-data.org) ---------- */
const metaRef = db.collection('meta').doc('liga');
const meta = (await metaRef.get()).data() || {};
const FD = process.env.FOOTBALL_DATA_KEY;
if (FD && now - (meta.lastRun || 0) > 55 * MIN) {
  try {
    const from = new Date(now - 3 * DAY).toISOString().slice(0, 10);
    const to = new Date(now + 9 * DAY).toISOString().slice(0, 10);
    const r = await fetch(`https://api.football-data.org/v4/competitions/PD/matches?dateFrom=${from}&dateTo=${to}`, { headers: { 'X-Auth-Token': FD } });
    const j = await r.json();
    let created = 0, jornada = null;
    for (const m of j.matches || []) {
      const id = `fd_${m.id}`;
      const ref = db.collection('matches').doc(id);
      const cur = (await ref.get()).data();
      const home = m.homeTeam.shortName || m.homeTeam.name;
      const away = m.awayTeam.shortName || m.awayTeam.name;
      const kickoff = Date.parse(m.utcDate);
      const result = m.status === 'FINISHED' && m.score?.fullTime?.home != null ? { hg: m.score.fullTime.home, ag: m.score.fullTime.away } : null;
      if (!cur) {
        await ref.set({ jornada: m.matchday, home, away, kickoff, probs: null, result, proposal: null, paid: false, source: 'football-data' });
        if (kickoff > now) {
          await db.collection('bets').doc(`m_${id}`).set({
            season: seasonId(kickoff), kind: 'match', title: `${home} - ${away}`, matchId: id,
            options: buildOptions([{ id: '1', label: home }, { id: 'X', label: 'Empate' }, { id: '2', label: away }], [0.45, 0.27, 0.28]),
            creator: 'liga', createdAt: now, closesAt: kickoff, status: 'open', proposals: [], votes: {}, maxStake: null, freePrize: 0,
          });
          created++; jornada = m.matchday;
        }
      } else {
        const patch = {};
        if (cur.kickoff !== kickoff) patch.kickoff = kickoff;
        if (result && !cur.result) patch.result = result;
        if (Object.keys(patch).length) await ref.update(patch);
        if (patch.kickoff) await db.collection('bets').doc(`m_${id}`).update({ closesAt: kickoff }).catch(() => {});
      }
    }
    await metaRef.set({ lastRun: now }, { merge: true });
    if (created) await loadUsers();
    if (created) await send(Object.keys(users), 'porra', '⚽ Porra', `Ya está la jornada ${jornada}. Haz tu porra antes de que empiece.`, '#/porra');
    console.log('Liga: partidos nuevos', created);
  } catch (e) { console.error('Liga', e.message); }
}

/* ---------- Probabilidades de casas reales (the-odds-api.com) ---------- */
const ODDS = process.env.ODDS_API_KEY;
if (ODDS && now - (meta.lastOdds || 0) > 12 * HOUR) {
  try {
    const r = await fetch(`https://api.the-odds-api.com/v4/sports/soccer_spain_la_liga/odds?regions=eu&markets=h2h&oddsFormat=decimal&apiKey=${ODDS}`);
    const events = await r.json();
    const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/barca/g, 'barcelona').replace(/atleti\b/g, 'atletico');
    const toks = (s) => norm(s).split(/[^a-z]+/).filter((w) => w.length >= 4 && !['club', 'real', 'deportivo', 'union'].includes(w));
    const same = (a, b) => { const A = toks(a), B = toks(b); return A.some((x) => B.includes(x)) || norm(a) === norm(b); };
    const upcoming = await db.collection('matches').where('kickoff', '>=', now).get();
    let n = 0;
    for (const d of upcoming.docs) {
      const m = d.data();
      const ev = (Array.isArray(events) ? events : []).find((e) => same(e.home_team, m.home) && same(e.away_team, m.away));
      if (!ev) continue;
      const acc = { h: [], d: [], a: [] };
      for (const bk of ev.bookmakers || []) {
        const mk = (bk.markets || []).find((x) => x.key === 'h2h');
        if (!mk) continue;
        const o = Object.fromEntries(mk.outcomes.map((x) => [x.name, x.price]));
        const h = o[ev.home_team], a = o[ev.away_team], dr = o.Draw;
        if (!h || !a || !dr) continue;
        const s = 1 / h + 1 / a + 1 / dr;
        acc.h.push(1 / h / s); acc.a.push(1 / a / s); acc.d.push(1 / dr / s);
      }
      if (!acc.h.length) continue;
      const avg = (x) => x.reduce((p, c) => p + c, 0) / x.length;
      const probs = { h: avg(acc.h), d: avg(acc.d), a: avg(acc.a) };
      await d.ref.update({ probs });
      const stakes = await db.collection('stakes').where('betId', '==', `m_${d.id}`).limit(1).get();
      if (stakes.empty) {
        await db.collection('bets').doc(`m_${d.id}`).update({
          options: buildOptions([{ id: '1', label: m.home }, { id: 'X', label: 'Empate' }, { id: '2', label: m.away }], [probs.h, probs.d, probs.a]),
        }).catch(() => {});
      }
      n++;
    }
    await metaRef.set({ lastOdds: now }, { merge: true });
    console.log('Cuotas actualizadas', n);
  } catch (e) { console.error('Cuotas', e.message); }
}
console.log('Listo');
process.exit(0);
