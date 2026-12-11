/** Fechas en hora de Madrid. */
const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short',
});

export function madrid(ts = Date.now()) {
  const p: Record<string, string> = {};
  for (const x of fmt.formatToParts(new Date(ts))) p[x.type] = x.value;
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute, wd };
}

/** Día «2026-12-11». */
export function dayId(ts = Date.now()) {
  const t = madrid(ts);
  return `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;
}

/** Temporada = mes «2026-12». */
export function seasonId(ts = Date.now()) {
  const t = madrid(ts);
  return `${t.y}-${String(t.m).padStart(2, '0')}`;
}

export function prevSeasonId(season: string) {
  let [y, m] = season.split('-').map(Number);
  m -= 1;
  if (m === 0) { m = 12; y -= 1; }
  return `${y}-${String(m).padStart(2, '0')}`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function seasonName(season: string) {
  const [y, m] = season.split('-').map(Number);
  return `${MESES[m - 1]} ${y}`;
}

/** Semana: lunes de esa semana «2026-12-07». */
export function weekId(ts = Date.now()) {
  const t = madrid(ts);
  const back = (t.wd + 6) % 7;
  const n = dayNumber(ts) - back;
  return new Date(n * 86400000).toISOString().slice(0, 10);
}

/** Número de día desde 1970 (hora de Madrid). */
export function dayNumber(ts = Date.now()) {
  const [y, m, d] = dayId(ts).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/** Momento (ms) de una hora de Madrid en el día dado. */
export function madridTime(day: string, h: number, min = 0) {
  const [y, m, d] = day.split('-').map(Number);
  const naive = Date.UTC(y, m - 1, d, h, min);
  const t = madrid(naive);
  const offset = Date.UTC(t.y, t.m - 1, t.d, t.h, t.min) - naive;
  return naive - offset;
}

export function fmtTime(ts: number) {
  const t = madrid(ts);
  return `${String(t.h).padStart(2, '0')}:${String(t.min).padStart(2, '0')}`;
}

export function fmtDate(ts: number) {
  const t = madrid(ts);
  return `${t.d} ${MESES[t.m - 1].slice(0, 3)}`;
}

export function fmtDayId(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return `${d} de ${MESES[m - 1]} de ${y}`;
}

export function ago(ts: number) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'ahora';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  return fmtDate(ts);
}

export function left(ts: number) {
  const s = Math.round((ts - Date.now()) / 1000);
  if (s <= 0) return 'cerrada';
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  return `${Math.floor(s / 86400)} d`;
}

export const DAY = 86400000;
export const HOUR = 3600000;
