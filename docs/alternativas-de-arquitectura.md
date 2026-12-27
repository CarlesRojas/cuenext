# ¿Otra forma de escribir CueNext para que sea mucho más rápida?

Solo es un plan: nada de esto está implementado. Diciembre de 2026.

## Respuesta corta

**No compensa reescribirla ahora.** Con las mejoras de esta rama, casi todo lo que se toca responde en menos de 110 ms incluso en un móvil lento simulado. Una app nativa no se notaría más rápida ahí. Lo que queda por ganar es el arranque, y eso se puede atacar sin reescribir pantallas.

1. **Publicar las mejoras de esta rama y medir en móviles reales.**
2. **Si abrir la app aún se nota lento en móvil, meter la web dentro de la app** (opción B). Se conservan las pantallas y Convex.
3. **React Native solo si se quiere una app que se sienta nativa**, no por velocidad (opción D).

## De dónde partimos

La misma web sirve a todo: navegador, Android (TWA, o sea Chrome sin barra) e iOS (WKWebView). El widget de Android es nativo. Son unas 15.000 líneas de interfaz y 4.000 de Convex.

Mediana de 8 pasadas en un Pixel 7 simulado (CPU 4 veces más lenta, 100 ms de ida y vuelta a Convex, 150 series y 300 películas):

| Acción                     | Antes    | Con esta rama |
| -------------------------- | -------- | ------------- |
| Abrir por primera vez      | 1.623 ms | 1.516 ms      |
| Abrir otra vez             | 997 ms   | 606 ms        |
| Ir a Discover              | 481 ms   | 109 ms        |
| Ir a Upcoming              | 428 ms   | 59 ms         |
| Volver a Watchlist         | 413 ms   | 64 ms         |
| Abrir una ficha            | 864 ms   | 102 ms        |
| Seguir un título           | 510 ms   | 18 ms         |
| Marcar visto en la portada | 298 ms   | 47 ms         |
| Marcar visto en la ficha   | 277 ms   | 23 ms         |

Queda por mejorar:

- **Arranque.** Unos 600 ms en ese móvil simulado: cargar y ejecutar 276 KB (gzip) de JavaScript y dibujar. En el móvil real se suma lo que tarda en abrirse Chrome o el WebView, que esta prueba no mide.
- **Datos nuevos de TMDB.** Dependen de la red en cualquier arquitectura.
- **Sin conexión.** Se ve lo guardado, pero los cambios pendientes se pierden si se cierra la app.

## Opciones

Las ganancias de B a E son estimaciones, no medidas. El tamaño es relativo al código actual.

| Opción                                | Qué se gana                                                       | Tamaño                      | Riesgo                      |
| ------------------------------------- | ----------------------------------------------------------------- | --------------------------- | --------------------------- |
| A. Seguir igual, con esta rama        | Lo de la tabla de arriba                                          | Hecho                       | Bajo                        |
| B. Web incluida en la app (Capacitor) | Primera apertura sin descargar la web. Poco en las siguientes     | Pequeño o medio             | Medio: login y tiendas      |
| C. Base de datos local (TanStack DB)  | Cambios sin conexión y filtros locales. Poco en velocidad visible | Medio                       | Medio: permisos, duplicados |
| D. React Native (Expo)                | Arranque, gestos y listas nativos                                 | Grande: toda la interfaz    | Alto                        |
| E. Swift y Kotlin, más la web         | El mejor resultado en móvil                                       | Muy grande: tres interfaces | Muy alto                    |

### A. Seguir igual, con las mejoras de esta rama

La web se guarda en el dispositivo con un service worker, los datos también, y las acciones se pintan antes de que responda el servidor.

- **Coste:** ninguno más.
- **Límite:** el arranque de Chrome en Android no se controla del todo. Chrome documenta hasta 700 ms de ahorro si se precalienta el navegador ([guía de Chrome](https://developer.chrome.com/docs/android/custom-tabs/guide-warmup-prefetch)); hay que comprobar cuánto hace ya la TWA.
- **iOS:** un service worker en WKWebView necesita dominios declarados en la app. El proyecto ya los declara, pero hay que probarlo en un iPhone. Hay [avisos de fallos en los foros de Apple](https://developer.apple.com/forums/thread/773539). Si no funciona, la app sigue yendo, solo que cargando la web de la red.

### B. La misma web, incluida en la app con Capacitor

HTML, JavaScript y estilos viajan dentro de la app. El navegador sigue usando la web de Vercel.

- **Gana:** la primera apertura no descarga la web, y iOS deja de depender del service worker. El JavaScript hay que ejecutarlo igual, así que **no** hay salto grande en las siguientes aperturas.
- **Cuesta:** generar una versión sin servidor de la web, y cambiar las rutas `/api/` y las funciones de servidor a direcciones completas. Las pantallas no se tocan.
- **Login:** es lo delicado. Google bloquea su login dentro de un WebView, y no he encontrado una vía oficial de Clerk para Capacitor. El login de iOS por hoja del sistema (`/native-sign-in`) puede servir de base también en Android.
- **Android empeora algo:** se deja Chrome por WebView, y se pierde su sesión. Los usuarios tendrían que volver a entrar una vez.
- **Actualizaciones:** hoy un merge llega a todos. Con B haría falta publicar en las tiendas o un servicio de actualizaciones web. Eso obliga a mantener Convex compatible con versiones viejas más tiempo.
- **Tiendas:** Apple puede rechazar apps que sean solo una web (norma 4.2). El riesgo ya existe hoy.
- **Widget y notificaciones:** hay que volver a conectarlos. El código del widget se aprovecha.

### C. Base de datos local

Las listas viven en el móvil y se sincronizan con Convex. [TanStack DB tiene conector para Convex](https://tanstack.com/db/latest/docs/collections/convex-collection.md), pero guardar los datos entre aperturas y la cola sin conexión van aparte, y cada mutación debe aceptar una clave para no aplicarse dos veces.

- **Gana:** cambios sin conexión que sobreviven a cerrar la app.
- **No gana mucha velocidad:** esta rama ya muestra los datos guardados y pinta las acciones al momento.
- **Cuesta:** consultas de Convex que devuelvan filas en vez de listas hechas, y rehacer «Deshacer» para que funcione sin servidor.
- Es compatible con A y B, y se puede hacer lista a lista. Cambiar a otro motor de sincronización obligaría a dejar Convex y mover los datos; no lo recomiendo.

### D. React Native con Expo

Convex y Clerk funcionan en Expo, y [Clerk tiene login nativo de Google](https://clerk.com/docs/expo/guides/configure/auth-strategies/sign-in-with-google).

- **Gana:** arranque sin navegador, y navegación, gestos y listas nativos. No he encontrado comparativas fiables de arranque frente a una web incluida, así que habría que medir un prototipo.
- **Se conserva:** Convex entero, los tipos y parte de los hooks.
- **Se reescribe:** todas las pantallas, los estilos, los diálogos, las animaciones y el efecto de cristal.
- **Web:** hay dos caminos. Usar Expo también en la web da una sola interfaz, pero su base de JavaScript ya era de [1,05 MB sin comprimir en 2024](https://expo.dev/changelog/2024-01-23-router-3) y la web podría ir peor que ahora. Mantener la web actual obliga a hacer cada pantalla dos veces.
- **Widget:** Expo tiene [widgets para iOS y Android](https://docs.expo.dev/versions/latest/sdk/widgets/), con límites. También se puede conservar el actual.

### E. Swift y Kotlin

Lo más rápido posible, pero cada cambio se haría tres veces: iOS, Android y web. Para este proyecto no compensa.

## Recomendación y pasos

**Paso 1: publicar esta rama.** Primero Convex, luego la web. No hay migración de datos.

**Paso 2: medir en móviles reales.** Un Android de gama media y un iPhone, app cerrada del todo, 10 aperturas, desde tocar el icono hasta ver portadas. También comprobar en el iPhone que el service worker funciona.

- Menos de 1,5 s: parar aquí. Es el [máximo que Expo recomienda](https://expo.dev/guides/react-native-startup-metrics-explained) para una apertura en frío.
- Más de 1,5 s: mirar qué parte es. Si es el JavaScript, recortarlo mejora todas las versiones. Si es descargar la web, probar B. Si es abrir Chrome, comparar la TWA con un WebView.

**Paso 3: prototipo de B**, solo si el paso 2 lo pide. Una pantalla (Watchlist) y el login con Google, en los dos sistemas. Seguir solo si baja el arranque al menos un 30 % y el login funciona.

**Paso 4: migrar a B.**

1. Compilar la web también sin servidor, junto a la versión actual.
2. Publicar en pruebas internas con el mismo identificador de app, para que se actualice encima.
3. Reconectar login, notificaciones, enlaces y widget.
4. Publicar por porcentajes: 5 %, 25 %, 100 %. La web de Vercel sigue igual, así que volver atrás es publicar la envoltura actual.

Los datos no se mueven en ningún paso, porque Convex no cambia.

**Cuándo replantear D:** si se quieren cosas que la web no da bien, como gestos nativos o widgets en iOS. Empezaría por un prototipo de Watchlist y ficha, manteniendo la web actual.

## Lo que no se sabe

- El tiempo real en dispositivos, sobre todo el de Chrome y el de WKWebView.
- Si Clerk acepta producción desde el origen local de Capacitor.
- Cuánto ahorraría React Native frente a esta web ya optimizada.
