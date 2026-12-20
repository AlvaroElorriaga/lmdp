import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore';

/**
 * Pega aquí el firebaseConfig del proyecto «lmdp»
 * (Firebase › Configuración del proyecto › Tus apps › App web).
 * Mientras esté vacío, la app funciona en «modo prueba»: datos solo en este dispositivo
 * y 8 amigos de mentira para probarlo todo.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyDgqbjAbx3sTYFhMv-8NpV7JHtZpjZiPSw',
  authDomain: 'lmpd-ff0c0.firebaseapp.com',
  projectId: 'lmpd-ff0c0',
  storageBucket: 'lmpd-ff0c0.firebasestorage.app',
  messagingSenderId: '632837133531',
  appId: '1:632837133531:web:5d4f7ebedefeefb59328fe',
};

/**
 * Clave para las notificaciones (Firebase › Configuración del proyecto › Cloud Messaging ›
 * Certificados push web › Generar par de claves). Sin ella, la app funciona pero sin avisos.
 */
export const vapidKey = 'BNqMWWg8RypcZ4JPT6gQDxUDfJKUsa0EFrcS3fs4XOLi7XFbK4D9eyoIaYISws9fMj4xTyoCPru5OrMIGOpQS2M';

/** Modo prueba también si se arranca en local con VITE_DEMO=1 (para capturas sin tocar datos reales). */
export const demoMode = !firebaseConfig.apiKey || import.meta.env.VITE_DEMO === '1';

export let app: FirebaseApp | null = null;
export let auth: Auth | null = null;
export let db: Firestore | null = null;

if (!demoMode) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
}
