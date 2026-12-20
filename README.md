# LMDP

Las apuestas de mentira de la cuadrilla (PWA para iPhone y Android).

- Apuestas con cuota fija calculada por la app (historial + margen de la casa), resultado con 2 confirmaciones o votación.
- Quedadas: solo en persona (ubicación), pronóstico gratis + apuesta opcional, votación de quién paga la ronda.
- Duelos 1 contra 1 y 2 contra 1 con contraoferta; los demás apuestan con peor cuota y máximo 50.
- Porra de Liga, tienda (se canjea cuando quieras), muro de la vergüenza, temporadas mensuales con campeón.
- Juegos: Dónde y cuándo (sitio + fecha), trivial, palabra del día, palabra rara, más o menos, ¿me conoces?, predicciones. Casino y acciones de amigos.

## Publicar

1. **GitHub:** repo público `lmdp`; sube todo el contenido de esta carpeta (también `.github`). Settings › Pages › Source: **GitHub Actions**.
2. **Firebase:** proyecto nuevo `lmdp` (plan gratis).
   - Authentication › Email/contraseña. En Configuración › Acciones del usuario, quita «Habilitar la creación» para que nadie se registre solo.
   - Firestore (eur3) con las reglas de `firestore.rules`.
   - Configuración del proyecto › Tus apps › App web → copia el `firebaseConfig` en `src/firebase.ts`.
   - Cloud Messaging › Certificados push web › Generar par de claves → pégala en `vapidKey` de `src/firebase.ts`.
   - Cuentas de servicio › Generar nueva clave privada → en GitHub, Settings › Secrets and variables › Actions › secreto `FIREBASE_SERVICE_ACCOUNT` con el JSON entero.
3. **Liga (opcional):** clave gratis de football-data.org → secreto `FOOTBALL_DATA_KEY`. Cuotas de casas reales: clave gratis de the-odds-api.com → secreto `ODDS_API_KEY`.
4. **Cuentas:** Authentication › Añadir usuario (email + contraseña) para cada uno. El primero que entre y ponga su nombre queda como administrador.
5. La app queda en https://alvaroelorriaga.github.io/lmdp/. En iPhone: Safari › Compartir › Añadir a pantalla de inicio, abrirla desde ahí y en Ajustes › Activar avisos (iOS 16.4 o posterior).

Los avisos y la Liga los lleva el flujo «Avisos y Liga» de GitHub cada 5 minutos (gratis en repos públicos; GitHub puede retrasarlo unos minutos). Si el repo pasa 60 días sin cambios, GitHub pausa ese flujo y hay que reactivarlo en la pestaña Actions.

Sin `firebaseConfig` la app funciona en «modo prueba» (datos de ejemplo solo en ese dispositivo, con 8 amigos de mentira).
