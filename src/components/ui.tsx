import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../data/store';
import { emojiOf, nameOf, UserError, balanceOf } from '../data/actions';
import { fmtCoins } from '../lib/economy';
import type { User } from '../types';

/* ---------- Navegación por #ruta ---------- */
export function useRoute() {
  const [h, setH] = useState(location.hash || '#/');
  useEffect(() => {
    const f = () => { setH(location.hash || '#/'); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  const parts = h.replace(/^#\/?/, '').split('/').filter(Boolean);
  return parts;
}
export const go = (path: string) => { location.hash = path; };
export const back = () => (history.length > 1 ? history.back() : go('#/'));

/* ---------- Avisos flotantes ---------- */
type T = { text: string; kind: 'ok' | 'err' | '' } | null;
let setToastGlobal: (t: T) => void = () => {};
export function toast(text: string, kind: 'ok' | 'err' | '' = '') {
  setToastGlobal({ text, kind });
}
export function Toaster() {
  const [t, setT] = useState<T>(null);
  useEffect(() => { setToastGlobal = setT; }, []);
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(() => setT(null), t.kind === 'err' ? 4200 : 2600);
    return () => clearTimeout(id);
  }, [t]);
  return t ? <div className={`toast ${t.kind}`} onClick={() => setT(null)}>{t.text}</div> : null;
}

/** Ejecuta una acción y enseña el error si falla. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const run = async <R,>(fn: () => Promise<R>, ok?: string | ((r: R) => string | undefined)): Promise<R | undefined> => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fn();
      const msg = typeof ok === 'function' ? ok(r) : ok;
      if (msg) toast(msg, 'ok');
      return r;
    } catch (e: any) {
      console.error(e);
      toast(e instanceof UserError ? e.message : `Algo ha fallado: ${e?.message ?? e}`, 'err');
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/* ---------- Piezas ---------- */
export function Coins({ n, className = '' }: { n: number; className?: string }) {
  return <span className={`coins ${className}`}>{fmtCoins(n)}</span>;
}

export function Avatar({ u, size = '' }: { u?: User | null; size?: '' | 'sm' | 'lg' }) {
  const now = Date.now();
  const crown = !!u?.crownUntil && u.crownUntil > now;
  const frame = !!u?.frameUntil && u.frameUntil > now;
  return (
    <span className={`avatar ${size} ${frame ? 'frame' : ''}`} style={{ background: u?.color ? `${u.color}26` : undefined }}>
      {crown && <span className="crown">👑</span>}
      {emojiOf(u)}
    </span>
  );
}

export function Name({ u, uid }: { u?: User | null; uid?: string | null }) {
  const s = useApp();
  const user = u ?? (uid ? s.userMap[uid] : null);
  const col = user?.nameColor && user.nameColor.until > Date.now() ? user.nameColor.color : undefined;
  return <span style={{ color: col }} className="bold">{nameOf(user)}</span>;
}

export function Person({ uid, sub, right }: { uid: string; sub?: ReactNode; right?: ReactNode }) {
  const s = useApp();
  const u = s.userMap[uid];
  return (
    <div className="row" onClick={() => go(`#/perfil/${uid}`)} style={{ cursor: 'pointer' }}>
      <Avatar u={u} size="sm" />
      <div className="grow">
        <Name u={u} />
        {sub && <div className="dim">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

export function Top({ title, backBtn, right }: { title: ReactNode; backBtn?: boolean; right?: ReactNode }) {
  const s = useApp();
  return (
    <div className="top">
      {backBtn && <button className="back" onClick={back} aria-label="Volver">‹</button>}
      <div className="title ellipsis">{title}</div>
      {right ?? (s.uid && <button className="balance" onClick={() => go('#/ranking')}><Coins n={balanceOf(s, s.uid)} /></button>)}
    </div>
  );
}

export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        {children}
      </div>
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button className={`toggle ${on ? 'on' : ''}`} onClick={() => onChange(!on)} aria-pressed={on} />;
}

export function AmountInput({ value, onChange, max, quick = [10, 50, 100, 250] }: { value: number; onChange: (n: number) => void; max: number; quick?: number[] }) {
  return (
    <div className="col">
      <input type="number" inputMode="numeric" min={1} value={value || ''} placeholder="Monedas" onChange={(e) => onChange(Math.max(0, Math.floor(+e.target.value)))} />
      <div className="chips">
        {quick.filter((q) => q <= max).map((q) => <button key={q} className={`chip ${value === q ? 'on' : ''}`} onClick={() => onChange(q)}>{q}</button>)}
        {max > 0 && <button className={`chip ${value === max ? 'on' : ''}`} onClick={() => onChange(max)}>{max === Infinity ? 'Todo' : `Máx. ${fmtCoins(max)}`}</button>}
      </div>
    </div>
  );
}

export function Spark({ values, w = 90, h = 30 }: { values: number[]; w?: number; h?: number }) {
  if (values.length < 2) return <svg width={w} height={h} />;
  const min = Math.min(...values), max = Math.max(...values);
  const sx = (i: number) => (i / (values.length - 1)) * (w - 4) + 2;
  const sy = (v: number) => h - 3 - ((v - min) / (max - min || 1)) * (h - 6);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');
  const up = values[values.length - 1] >= values[0];
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <path d={d} fill="none" stroke={up ? 'var(--green)' : 'var(--red)'} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={sx(values.length - 1)} cy={sy(values[values.length - 1])} r={2.6} fill={up ? 'var(--green)' : 'var(--red)'} />
    </svg>
  );
}

export function Countdown({ to }: { to: number }) {
  const [, setT] = useState(0);
  useEffect(() => { const i = setInterval(() => setT((x) => x + 1), 1000); return () => clearInterval(i); }, []);
  const s = Math.max(0, Math.round((to - Date.now()) / 1000));
  const m = Math.floor(s / 60);
  if (s >= 3600) return <span className="timer">{Math.floor(s / 3600)} h {Math.floor((s % 3600) / 60)} min</span>;
  return <span className="timer">{m}:{String(s % 60).padStart(2, '0')}</span>;
}
