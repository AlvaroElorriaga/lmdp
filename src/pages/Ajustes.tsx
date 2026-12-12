import { useState } from 'react';
import { useApp } from '../data/store';
import { Top, useAct, Toggle, Avatar, go } from '../components/ui';
import { backend, newId } from '../data/backend';
import { demoReset } from '../data/backend';
import { buildDemo } from '../data/demo';
import { demoMode } from '../firebase';
import { enablePush, NOTIF_CATS, pushStatus } from '../lib/push';

const EMOJIS = ['😎', '🐐', '🦁', '🍺', '🎯', '🚗', '🏄', '🧀', '🐺', '🦊', '🐻', '🐸', '🦄', '🐙', '🔥', '⚽', '🎸', '🍕', '🌶️', '👻', '🤠', '🥷', '🧙', '🦖'];
const COLORS = ['#f5c542', '#5cc8ff', '#7cf29c', '#ff8a5c', '#c38bff', '#ff5c8a', '#4ad6c0', '#ffd166'];

export function ProfileForm({ initial, onSave, cta }: { initial?: { name: string; emoji: string; color: string }; onSave: (v: { name: string; emoji: string; color: string }) => Promise<any>; cta: string }) {
  const { busy, run } = useAct();
  const [name, setName] = useState(initial?.name ?? '');
  const [emoji, setEmoji] = useState(initial?.emoji ?? '😎');
  const [color, setColor] = useState(initial?.color ?? COLORS[0]);
  return (
    <div className="col">
      <div className="row"><Avatar u={{ id: '', name, emoji, color }} size="lg" /><input placeholder="Tu nombre" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="chips">{EMOJIS.map((e) => <button key={e} className={`chip ${emoji === e ? 'on' : ''}`} style={{ fontSize: 20 }} onClick={() => setEmoji(e)}>{e}</button>)}</div>
      <div className="row">{COLORS.map((c) => <button key={c} onClick={() => setColor(c)} style={{ width: 32, height: 32, borderRadius: 16, background: c, outline: color === c ? '3px solid white' : 'none' }} />)}</div>
      <button className="btn primary" disabled={busy || !name.trim()} onClick={() => run(() => onSave({ name: name.trim(), emoji, color }), 'Guardado')}>{cta}</button>
    </div>
  );
}

export function Ajustes() {
  const s = useApp();
  const { busy, run } = useAct();
  const me = s.me!;
  const st = pushStatus();
  const notif = me.notif ?? {};
  const hasToken = !!localStorage.getItem('lmdp-push-token') && (me.tokens ?? []).includes(localStorage.getItem('lmdp-push-token')!);
  return (
    <>
      <Top title="Ajustes" backBtn />
      <div className="page">
        <div className="card"><ProfileForm initial={me} cta="Guardar perfil" onSave={(v) => backend.update('users', me.id, v)} /></div>

        <div className="card col">
          <div className="bold">🔔 Notificaciones</div>
          {st === 'demo' && <div className="dim">En el modo prueba no hay avisos al móvil.</div>}
          {st === 'nokey' && <div className="dim">Falta configurar los avisos (clave de Cloud Messaging en la app).</div>}
          {st === 'install' && <div className="notice">En iPhone, primero añade LMDP a la pantalla de inicio (Compartir › Añadir a pantalla de inicio) y ábrela desde ahí. Necesita iOS 16.4 o posterior.</div>}
          {st === 'unsupported' && <div className="dim">Este navegador no admite avisos.</div>}
          {st === 'denied' && <div className="notice">Has bloqueado los avisos. Actívalos en los ajustes del móvil para esta app.</div>}
          {(st === 'default' || (st === 'granted' && !hasToken)) && <button className="btn primary" disabled={busy} onClick={() => run(() => enablePush(me.id), 'Avisos activados')}>Activar avisos en este móvil</button>}
          {st === 'granted' && hasToken && (
            <>
              <div className="chip ok">Activados en este móvil</div>
              <button className="btn ghost small" disabled={busy} onClick={() => run(() => backend.set('outbox', newId(), { at: Date.now(), to: [me.id], cat: 'prueba', title: '🔔 Aviso de prueba', body: 'Si lees esto, los avisos de LMDP te llegan bien.', url: '#/ajustes' }), 'Enviado. Debería llegarte en unos minutos (GitHub lo manda cada 5-15 minutos).')}>Mandarme un aviso de prueba</button>
            </>
          )}
          {!demoMode && <div className="dim">Los avisos no son al instante: los manda GitHub cada 5 minutos, y a veces se retrasa hasta 15. Cada móvil se activa por separado.</div>}
          {NOTIF_CATS.map(([k, l]) => (
            <div key={k} className="row"><span className="grow">{l}</span><Toggle on={notif[k] !== false} onChange={(v) => backend.update('users', me.id, { [`notif.${k}`]: v })} /></div>
          ))}
        </div>

        {demoMode && (
          <div className="card col">
            <div className="bold">🧪 Modo prueba</div>
            <div className="dim">Los datos son de mentira y solo están en este móvil. Puedes hacerte pasar por otro para probar duelos y confirmaciones.</div>
            <div className="chips">{s.users.map((u) => <button key={u.id} className={`chip ${u.id === s.uid ? 'on' : ''}`} onClick={() => s.actAs(u.id)}>{u.emoji} {u.name}</button>)}</div>
            <button className="btn ghost small" onClick={() => { if (confirm('¿Borrar todo y volver a los datos de ejemplo?')) { demoReset(buildDemo()); location.hash = '#/'; } }}>Reiniciar datos de prueba</button>
          </div>
        )}

        {me.isAdmin && (
          <div className="card col">
            <div className="bold">👑 Administrador</div>
            <div className="dim">Las cuentas nuevas se crean en Firebase › Authentication › Añadir usuario (email y contraseña). Al entrar la primera vez, cada uno pone su nombre y su emoji.</div>
            <button className="btn primary" onClick={() => go('#/admin')}>Abrir panel de administrador</button>
          </div>
        )}

        {!demoMode && <button className="btn red" onClick={() => s.logout()}>Cerrar sesión</button>}
        <div className="dim center">LMDP v1 · Las apuestas de la cuadrilla</div>
      </div>
    </>
  );
}
