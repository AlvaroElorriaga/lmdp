import {
  collection, doc, onSnapshot, query, where, orderBy, limit as qlimit, setDoc, updateDoc, deleteDoc,
  runTransaction, increment, arrayUnion, documentId, getDocsFromServer, type DocumentData, type QueryConstraint,
} from 'firebase/firestore';
import { db, demoMode } from '../firebase';

export type Doc = { id: string; [k: string]: any };
export type Where = [string, '==' | '>=' | '<=' | '>' | '<', any];
export type ListenOpts = { where?: Where[]; orderDesc?: string; limit?: number; ids?: string[] };

/** Valores especiales para update: sumar y añadir a lista. */
export const inc = (n: number) => ({ __inc: n });
export const push = (v: any) => ({ __push: v });

export interface Tx {
  get(col: string, id: string): Promise<Doc | null>;
  set(col: string, id: string, data: any): void;
  update(col: string, id: string, patch: any): void;
}

export interface Backend {
  listen(col: string, cb: (docs: Doc[]) => void, opts?: ListenOpts): () => void;
  /** Lee una vez, siempre del servidor (falla sin conexión). */
  list(col: string, opts?: ListenOpts): Promise<Doc[]>;
  get(col: string, id: string): Promise<Doc | null>;
  set(col: string, id: string, data: any, merge?: boolean): Promise<void>;
  update(col: string, id: string, patch: any): Promise<void>;
  del(col: string, id: string): Promise<void>;
  tx<T>(fn: (t: Tx) => Promise<T>): Promise<T>;
}

export function newId(): string {
  const a = 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 16; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}

/* ---------------- Firestore ---------------- */

function toFs(patch: any): DocumentData {
  const out: DocumentData = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === 'object' && '__inc' in (v as any)) out[k] = increment((v as any).__inc);
    else if (v && typeof v === 'object' && '__push' in (v as any)) out[k] = arrayUnion((v as any).__push);
    else out[k] = v === undefined ? null : v;
  }
  return out;
}

function clean(data: any): any {
  return JSON.parse(JSON.stringify(data, (_k, v) => (v === undefined ? null : v)));
}

function fsQuery(col: string, opts?: ListenOpts) {
  const cons: QueryConstraint[] = [];
  if (opts?.ids) cons.push(where(documentId(), 'in', opts.ids));
  for (const w of opts?.where ?? []) cons.push(where(w[0], w[1], w[2]));
  if (opts?.orderDesc) cons.push(orderBy(opts.orderDesc, 'desc'));
  if (opts?.limit) cons.push(qlimit(opts.limit));
  return query(collection(db!, col), ...cons);
}

const fsBackend: Backend = {
  async list(col, opts) {
    const snap = await getDocsFromServer(fsQuery(col, opts));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },
  listen(col, cb, opts) {
    return onSnapshot(fsQuery(col, opts), (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (err) => console.error('listen', col, err));
  },
  async get(col, id) {
    return this.tx(async (t) => t.get(col, id));
  },
  async set(col, id, data, merge) {
    await setDoc(doc(db!, col, id), toFs(clean(data)), { merge: !!merge });
  },
  async update(col, id, patch) {
    await updateDoc(doc(db!, col, id), toFs(patch));
  },
  async del(col, id) {
    await deleteDoc(doc(db!, col, id));
  },
  async tx(fn) {
    return runTransaction(db!, async (t) => {
      const wrapped: Tx = {
        async get(col, id) {
          const s = await t.get(doc(db!, col, id));
          return s.exists() ? { id: s.id, ...s.data() } : null;
        },
        set(col, id, data) { t.set(doc(db!, col, id), toFs(clean(data))); },
        update(col, id, patch) { t.update(doc(db!, col, id), toFs(patch)); },
      };
      return fn(wrapped);
    });
  },
};

/* ---------------- Modo prueba (localStorage) ---------------- */

const KEY = 'lmdp-demo-db-v1';
type Mem = Record<string, Record<string, any>>;
let mem: Mem = {};
try { mem = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { mem = {}; }
const listeners = new Set<() => void>();
let saveTimer: any = null;
function changed() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { console.warn('No cabe en localStorage', e); }
  }, 150);
  queueMicrotask(() => listeners.forEach((l) => l()));
}
function applyPatch(cur: any, patch: any): any {
  const next = { ...cur };
  for (const [k, v] of Object.entries(patch)) {
    if (k.includes('.')) {
      const i = k.indexOf('.');
      const a = k.slice(0, i);
      next[a] = applyPatch(next[a] && typeof next[a] === 'object' ? next[a] : {}, { [k.slice(i + 1)]: v });
      continue;
    }
    if (v && typeof v === 'object' && '__inc' in (v as any)) next[k] = (Number(next[k]) || 0) + (v as any).__inc;
    else if (v && typeof v === 'object' && '__push' in (v as any)) {
      const arr = Array.isArray(next[k]) ? [...next[k]] : [];
      const val = (v as any).__push;
      if (!arr.some((x) => JSON.stringify(x) === JSON.stringify(val))) arr.push(val);
      next[k] = arr;
    } else next[k] = v;
  }
  return next;
}
function match(d: any, w: Where) {
  const v = d[w[0]];
  switch (w[1]) {
    case '==': return v === w[2];
    case '>=': return v >= w[2];
    case '<=': return v <= w[2];
    case '>': return v > w[2];
    case '<': return v < w[2];
  }
}

export function demoReset(seed: Mem) {
  mem = JSON.parse(JSON.stringify(seed));
  changed();
}
export function demoIsEmpty() { return Object.keys(mem).length === 0; }

function demoQuery(col: string, opts?: ListenOpts): Doc[] {
  let docs: Doc[] = Object.entries(mem[col] || {}).map(([id, d]) => ({ ...JSON.parse(JSON.stringify(d)), id }));
  if (opts?.ids) docs = docs.filter((d) => opts.ids!.includes(d.id));
  for (const w of opts?.where ?? []) docs = docs.filter((d) => match(d, w));
  if (opts?.orderDesc) { const f = opts.orderDesc; docs.sort((a, b) => (b[f] ?? 0) - (a[f] ?? 0)); }
  return opts?.limit ? docs.slice(0, opts.limit) : docs;
}

const demoBackend: Backend = {
  async list(col, opts) { return demoQuery(col, opts); },
  listen(col, cb, opts) {
    const run = () => cb(demoQuery(col, opts));
    listeners.add(run);
    run();
    return () => { listeners.delete(run); };
  },
  async get(col, id) {
    const d = mem[col]?.[id];
    return d ? { ...JSON.parse(JSON.stringify(d)), id } : null;
  },
  async set(col, id, data, merge) {
    mem[col] = mem[col] || {};
    const cleanData = JSON.parse(JSON.stringify(data, (_k, v) => (v === undefined ? null : v)));
    mem[col][id] = merge ? applyPatch(mem[col][id] || {}, cleanData) : cleanData;
    changed();
  },
  async update(col, id, patch) {
    if (!mem[col]?.[id]) throw new Error(`No existe ${col}/${id}`);
    mem[col][id] = applyPatch(mem[col][id], patch);
    changed();
  },
  async del(col, id) {
    if (mem[col]) delete mem[col][id];
    changed();
  },
  async tx(fn) {
    const writes: (() => void)[] = [];
    const t: Tx = {
      async get(col, id) { const d = mem[col]?.[id]; return d ? { ...JSON.parse(JSON.stringify(d)), id } : null; },
      set(col, id, data) { writes.push(() => { mem[col] = mem[col] || {}; mem[col][id] = JSON.parse(JSON.stringify(data, (_k, v) => (v === undefined ? null : v))); }); },
      update(col, id, patch) { writes.push(() => { if (!mem[col]?.[id]) throw new Error(`No existe ${col}/${id}`); mem[col][id] = applyPatch(mem[col][id], patch); }); },
    };
    const r = await fn(t);
    writes.forEach((w) => w());
    changed();
    return r;
  },
};

export const backend: Backend = demoMode ? demoBackend : fsBackend;
