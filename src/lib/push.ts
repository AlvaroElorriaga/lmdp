import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { app, vapidKey, demoMode } from '../firebase';
import { backend, push } from '../data/backend';

export const NOTIF_CATS: [string, string][] = [
  ['retos', 'Te retan a un duelo'],
  ['apuestas', 'Apuestas nuevas'],
  ['quedada', 'Quedada y apuestas en directo'],
  ['resultados', 'Resultados y confirmaciones'],
  ['geo', 'Foto nueva de amigos'],
  ['conoces', '¿Me conoces? (te toca o ya hay preguntas)'],
  ['mentes', 'Mentes conectadas (resultados de ayer)'],
  ['porra', 'Porra de la jornada'],
  ['tienda', 'Privilegios canjeados'],
];

export function pushStatus(): 'demo' | 'nokey' | 'unsupported' | 'install' | 'denied' | 'granted' | 'default' {
  if (demoMode) return 'demo';
  if (!vapidKey) return 'nokey';
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    const ios = /iphone|ipad/i.test(navigator.userAgent);
    const standalone = (navigator as any).standalone || matchMedia('(display-mode: standalone)').matches;
    return ios && !standalone ? 'install' : 'unsupported';
  }
  return Notification.permission as any;
}

export async function enablePush(uid: string) {
  if (!(await isSupported())) throw new Error('Este navegador no admite avisos. En iPhone, añade la app a la pantalla de inicio primero.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Sin permiso no se pueden mandar avisos. Actívalo en Ajustes del móvil.');
  const reg = await navigator.serviceWorker.ready;
  const token = await getToken(getMessaging(app!), { vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new Error('No se ha podido activar');
  await backend.update('users', uid, { tokens: push(token) });
  localStorage.setItem('lmdp-push-token', token);
  return token;
}
