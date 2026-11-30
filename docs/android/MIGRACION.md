# Migración de LukApp a Android nativo: estado

Este es el resumen que se mantiene al día de una sesión a otra. El detalle está en
[auditoria-diseno.md](auditoria-diseno.md), [auditoria-datos.md](auditoria-datos.md) y
[inventario-pantallas.md](inventario-pantallas.md), cuya §11 es el checklist por funcionalidad.

- **Rama:** `android-nativo`. **Código:** `apps/android` (Kotlin, Compose, una sola actividad).
- **App publicada:** sigue siendo la de Expo con WebView (`apps/mobile`). No se toca ni se
  reemplaza hasta alcanzar la paridad.
- **Identidad:** la app nativa usa `applicationId` `lukApp.App`. El `versionCode` sale de
  `src/version.ts`, con el mismo esquema que Expo (10.14.1 → 1014001). La compilación de debug
  se llama `lukApp.App.nativa.debug`, así que convive con la de Play.

## Arquitectura

| Capa | Paquete | Qué hay |
|---|---|---|
| Dominio | `dominio/`, `dominio/voz/` | Reglas de `src/features/lukapp/lib` en Kotlin puro, con resultados idénticos a los de la web |
| Datos | `datos/` | `RepositorioFinanzas`: lee las 9 tablas de 500 en 500 y escribe solo por la RPC `aplicar_cambios_financieros` con `id_operacion`. Usa una cola en orden y una copia local cifrada. `PreferenciasCuenta` (`user_metadata`) y `Preferencias` (DataStore) |
| Seguridad | `seguridad/` | Sesión de Supabase cifrada (AES-GCM, Keystore), archivos cifrados, BiometricPrompt y Google con Credential Manager e ID token + nonce |
| Sesión | `sesion/` | `ServicioSesion`: entrar, registro, recuperación, nueva contraseña, apodo libre, enlaces `lukapp://auth/callback` |
| UI | `ui/` | Tema con los tokens `--fin-*` exactos, Poppins, íconos lucide con sus trazos reales (generados), acceso, shell e Inicio |
| Nativo | `nativo/` | Hápticos con los 7 patrones de `useHapticFeedback` |

No usa Hilt: la inyección es manual en `Contenedor.kt` (el porqué está en el archivo). Las
herramientas viven en `apps/android/herramientas/`: el generador de íconos y el corpus de
paridad del intérprete de voz.

## Verificado de verdad (2026-11-11)

- `./gradlew :app:testDebugUnitTest` → **269 pruebas, 0 fallos**: 109 de reglas financieras y 160
  del intérprete de voz. Entre las de voz, `ParidadWebTest` compara contra la salida real de la
  web sobre 167 frases.
- `./gradlew :app:assembleDebug` → genera el APK de debug.
- `./gradlew :app:bundleRelease` → genera el AAB con R8, **sin firmar**.

## Verificado en emulador (2026-11-11, Android 16, Pixel 7, AVD `LukAppPrueba`)

- La app abre sin cierres inesperados (`logcat -b crash` vacío). El splash da paso al acceso.
- Acceso en claro y en oscuro: tarjeta, pastilla Entrar/Crear cuenta, campos, «Recuérdame» y pie.
- Crear cuenta: el apodo consulta la RPC real `usuario_disponible` en Supabase y muestra
  «disponible». Con «Abc12», el checklist marca mayúscula y minúscula y deja pendientes largo y
  carácter especial, como la web.
- Recuperar contraseña: encabezado, «Volver» y botón deshabilitado sin correo válido.
- La preferencia de tema sobrevive al reinicio de la app. La barra de estado sigue al tema.
- Google, sin `GOOGLE_WEB_CLIENT_ID`, muestra «El acceso con Google todavía no está disponible
  en esta versión.» en lugar de fallar.

Defectos encontrados en el emulador y corregidos: sombras que se transparentaban debajo de
superficies translúcidas, el selector de tema fijo encima del formulario, los íconos de la barra
de estado oscuros en el tema oscuro y la tarjeta sin centrar en vertical.

### Con sesión real (el dueño entró en el emulador)

- Inicio carga los datos reales de Supabase, sin errores en el registro. Toma el período semanal
  guardado en `user_metadata` y muestra disponible, bancos/efectivo, gastos/ingresos, racha y
  movimientos agrupados por día.
- El menú de período lista 13 períodos semanales. Se corrigió que ocupara todo el ancho.
- La barra inferior cambia de sección, y Atrás desde una sección vuelve a Inicio.
- Dinero y Mes, con los datos reales. Se corrigieron: la proporción de la fila de cuenta (60/40), el
  recorte del logo de Davivienda (`auto 80%`) y el contenido que pasaba por detrás de la barra de estado.
- Para comparar con la web: la racha de Dinero sale con todo el historial (366 días en esta cuenta) y
  la de Inicio solo con el período. Es igual en la web.

### Barra de anotar (v10.14.5)

- Probado en emulador: la barra aparece en Inicio, Dinero y Mes; Captura abre con la cuenta principal,
  el teclado propio escribe el monto, «almuerzo» detecta Comida y «taxi» Transporte, y al cerrar el
  teclado del sistema vuelve el de LukApp. El micrófono pide permiso solo al tocarlo y abre la capa
  de dictado grabando.
- Corregido de paso: con el token vencido al abrir, la app mostraba un instante el acceso; ahora
  entra con la copia local mientras renueva la sesión.
- Guardado verificado de punta a punta (con permiso del dueño): un gasto de $1 «PruebaAppNativa» se
  guardó por la RPC, la cola quedó vacía y, borrando la copia local, volvió a bajar desde Supabase.
  Ese movimiento de prueba sigue en la cuenta: hay que borrarlo desde la web.
- **No probado:** enviar audio a transcribir (gasta cupo de dictado y el emulador no tiene micrófono).

### Detalle, edición y borrado (v10.14.7)

- Probado en emulador con la cuenta real: tocar un movimiento abre su detalle; Editar abre la hoja con
  los datos; **Borrar** quitó el movimiento de prueba de $1 y las cifras volvieron exactas a las de antes
  (disponible $5.162.394, Bancos $3.674.544, racha 2). La cola quedó vacía. Cuenta limpia.
- Pruebas JUnit nuevas (6): editar o borrar una compra de tarjeta actualiza o borra también su
  movimiento de la tarjeta, y el detector de montos fuera de lo usual.
- No probado en pantalla: guardar una edición y el aviso con Deshacer (el aviso aparece tras guardar).
- **Pendiente a revisar en un teléfono real:** con el emulador recién arrancado, la pantalla de acceso se
  ve unos 10 s mientras la sesión cifrada termina de cargar. Hay que comprobar si pasa en un teléfono
  y, si pasa, mostrar la pantalla de carga en ese intervalo.

### Mes completo (v10.14.8)

- Probado en emulador con la cuenta real: «Cómo vienes» con la gráfica de líneas (6 meses), selector
  3M/6M/12M, lectura del mes, frase comparativa, «Promedio mensual», «Contra el mes pasado» y los topes
  con su barra y «Te quedan…». Corregido: la lectura del mes partía la cifra en 3 líneas.
- 8 pruebas JUnit nuevas de `lib/tendencias`. Los topes usan `estadoDeTodos`, ya probado.
- No probado en pantalla: tocar un mes en la gráfica y el aro de aviso (ningún tope está cerca del límite).
- Decisión: los dos «Otros» seguidos son categorías propias del usuario con el mismo nombre; igual en la web.

### Detalle de cuenta (v10.14.9)

- Probado en emulador con la cuenta real: al tocar Bancolombia abre su detalle (saldo $3.670.600, «Cuenta
  principal activa», historial con 2 ajustes); la edición del saldo abre con el teclado numérico y se
  cancela; «Eliminar cuenta» pregunta «¿Eliminar Bancolombia? Esta acción no se puede deshacer» y se
  canceló. Las filas de tarjetas y deudas no se pueden tocar todavía (su pantalla no está migrada).
- 3 pruebas JUnit nuevas: «mi saldo es X» mide contra el saldo efectivo y registra el ajuste, el primer
  cero de una cuenta cuenta como dato, y borrar una cuenta deja los movimientos, recurrentes y metas sin
  vínculo y se refleja igual en la copia local.
- **No probado a propósito (escriben o borran datos reales):** guardar un saldo nuevo, activar/desmarcar
  la cuenta principal y confirmar la eliminación.
- Diferencia: al eliminar la cuenta principal, la app nativa la desmarca; la web la deja apuntando a una
  cuenta que ya no existe.

### Tarjetas y deudas (v10.14.10)

- Probado en emulador con la cuenta real: «Ver todas» abre la vista; NuBank muestra $320.459 usados,
  «Para pagar este mes $50.000», cupo disponible $1.679.541 · corte 10 · pago 18, y sus compras (incluida
  «Curso de inglés, 5 cuotas de $50.000»). El formulario de compra se ve completo y no deja guardar sin monto.
- 3 pruebas JUnit nuevas (12 en OperacionesLibro): abonar mueve la deuda y la cuenta sin crear un gasto;
  una compra con tarjeta guarda el movimiento y el gasto con el mismo id y cuenta una sola vez en el saldo;
  una sola cuota no es compra financiada.
- **No probado a propósito (escriben datos reales):** guardar una compra, un abono o un saldo, y eliminar.
- En la web el botón «Tarjetas de crédito» va junto a «Agregar cuenta» en una cuadrícula de dos; aquí va solo,
  a todo el ancho, hasta que exista crear cuenta.

### Más (v10.14.11)

- Probado en emulador con la cuenta de demo: «Ajustes» con Contar los ahorros (marcado), Desbloquear con
  huella (deshabilitado: el emulador no tiene huella, y lo dice), Apariencia, Cuenta y Premium con el correo
  y Cerrar sesión. No se tocó ningún interruptor, para no escribir en la cuenta.
- **Causa del «no tengo internet»:** el emulador había perdido el DNS (`unknown host google.com`) tras un
  cambio de red del Mac; la app no podía renovar la sesión y mostraba el acceso. No era una sesión caducada.
  Se arregló reiniciando el emulador con `-dns-server 8.8.8.8,1.1.1.1`.
- **Arranque sin red con token vencido (v10.14.14):** `RefreshFailure` llega sin usuario, así que la app
  guarda el último uid cifrado (`Contenedor.ultimoUsuario`, se borra al cerrar sesión) y, si no puede renovar,
  abre con la copia local del libro y el aviso «Sin conexión». Compila y pasa las pruebas, pero **no se
  verificó en emulador**: el token de la sesión de prueba fue revocado por el servidor
  (`refresh_token_not_found`, un 400 real, no un fallo de red) y el emulador mostró el acceso, que es lo
  correcto en ese caso. Falta probarlo entrando de nuevo, apagando la red y adelantando el reloj.

- **Calendario (v10.15.0):** capa `PantallaCalendario` desde el botón junto al período en Mes. Misma lista que la web
  (`eventosDelContexto` portado a `dominio/CalendarioFinanciero.kt`): Día/Semana/Mes, «Sin fecha exacta» y vacío.
  Compila; **no se vio en emulador ni tiene prueba unitaria** (la sesión de prueba fue revocada y no tengo la
  contraseña). Falta el botón «Añadir» (abre Pagos fijos, aún sin migrar).

- **Asesor, primer corte (v10.16.0):** pestaña Asesor con Luki (decisión: el avatar vigente en la web es Luki, no la
  Estrella), pose al azar con los pesos de la web, 6 chips, burbujas, «Analizando tus finanzas...», píldora de
  disponibilidad (`GET /api/asesor-ia/disponibilidad`), chat contra `POST /api/asesor-ia` (historial de 5, 60 s,
  mensajes de error de la web), «Reintentar con IA», Nueva conversación y el aviso de IA. Compila y pasa 2 pruebas
  nuevas (pose y limpieza de `<think>`); **no se vio en emulador ni se probó contra el servidor** (sin sesión).
  **Falta:** copiar/compartir/regenerar/leer en voz alta, insignia Premium, dictado y `promptInicial` desde
  Inicio.

- **Asesor, motor local (v10.17.0):** `dominio/AsesorBot.kt`, `AlcanceAsesor`, `ContextoProductoIA`, `ConversacionDeuda`,
  `SimulacionConversacional`, `SimuladorFinanciero` y `TributarioColombia` (solo `analizarTopesRenta`), portados de la web
  con 35 casos de `asesorBot.test.ts` uno a uno y el resto de sus pruebas (371 JUnit en total, todas verdes; sin Node no se
  pudieron correr las de TS). El chat resuelve como `handleSend`: guía → simulación → motor local si sabe → IA → respaldo
  local con «Reintentar con IA». Se replicaron a propósito dos rarezas de la web: el mes pasado desbordado
  (`setMonth(-1)` el día 31) y el mes UTC en la alerta de promedio. **No se vio en emulador** (sin sesión). Falta: telemetría
  `/respaldo-local`, `detectarPropuestaAsesor`, y que «Revisar y editar movimiento» abra Captura.

- **Asesor, historial (v10.18.0):** cada mensaje se guarda en la conversación del servidor (`/api/asesor/conversaciones` y
  `/mensajes`, con el primer mensaje como título de 70 caracteres y el mismo proveedor que la web: «Guía de LukApp», «Luki»
  o el de la IA), hoja lateral «Conversaciones» con abrir y «Nueva conversación», y la memoria autorizada
  (`/api/asesor/memoria`) viaja a la IA. Compila; **no se vio en emulador ni se probó contra el servidor** (sin sesión). La fecha
  de cada chat usa `d MMM yyyy, h:mm a` de Java, no `Intl`, así que el formato puede diferir en detalle. Falta: telemetría
  del respaldo local, olvidar datos de memoria desde la UI y el interruptor `recordar` por conversación.

- **Asesor, propuestas (v10.19.0):** `detectarPropuestaAsesor` portado con los 3 casos de `propuestasAsesor.test.ts`; tarjeta
  «💡 Propuesta para revisar» editable (categoría, tope, nombre, objetivo, fecha) que solo guarda al pulsar Confirmar,
  por `OperacionesLibro.fijarPresupuesto` (conserva la fecha original; ≤ 0 se rechaza) y `crearMeta`, con 2 pruebas nuevas.
  Compila; **no se vio en emulador** (sin sesión). Diferencia: la fecha objetivo se escribe como `AAAA-MM-DD` (la web usa un
  selector de fecha). Se muestra en respuestas de la IA y del respaldo local, no en guía ni simulación, como la web.

- **Asesor, movimiento detectado (v10.20.0):** las respuestas del motor local, del respaldo y de la IA (esta última pasando
  por `detectarMovimiento`, que corre el parser: si el modelo inventa un monto no hay botón) muestran «🧾 …», el saldo antes y
  después y el tope del período, y «Revisar y editar movimiento» lleva a Inicio con Captura abierta y el movimiento cargado
  (`ModeloAnotar.abrirMovimiento`); nunca guarda directo. Compila; **no se vio en emulador** (sin sesión) y no hay prueba
  propia de la tarjeta (la lógica de detección ya la cubren las 37 de `AsesorBotTest`).

## Sin verificar todavía

- Que las cifras de Inicio coincidan con la web para la misma cuenta (falta compararlas lado a lado).
- El candado biométrico (el emulador no tiene huella registrada), los hápticos y la cola sin conexión.

## Avance por área

| Área | Estado |
|---|---|
| Reglas financieras (saldos, 4x1000, períodos, festivos, presupuestos, recurrentes, tarjetas, cuotas, metas, motor financiero, racha) | Hecho y probado |
| Intérprete de voz/texto → movimientos | Hecho y probado (texto). Falta la grabación y `/api/transcribir` |
| Acceso: entrar, crear cuenta, recuperar, nueva contraseña, checklist, apodo | Hecho en código |
| Google nativo | Hecho en código. Bloqueado por configuración externa (ver abajo) |
| Desbloqueo biométrico | Hecho en código (provisional en Más) |
| Shell: barra inferior, fundido, Atrás, pull to refresh en Inicio | Hecho en código |
| Inicio | Parcial, probado con datos reales: falta BotonAnotar/Captura, próximos pagos, análisis/categorías, Pulso Premium, insights, novedades y modal de racha |
| Dinero | Parcial, probado con datos reales: cabecera, Disponible, cuentas con marca y logo real (public/bancos), efectivo, ahorros con meta, inversiones, tarjetas con pago mensual y deudas. Detalle de cuenta/ahorro al tocar una fila (saldo editable, meta, cuenta principal, historial, eliminar). Tarjetas y deudas (tocar una fila, «Ver todas» o el botón «Tarjetas de crédito»): total, saldo, «Para pagar este mes», cupo, registrar compra con cuotas, abonar, actualizar saldo, historial, compras y eliminar. Falta: crear tarjeta o deuda y editar su cupo/corte/pago, crear cuenta o ahorro, metas, extractos, herramientas compartidas y, dentro del detalle, editar la cuenta, enviar dinero a otra cuenta e importar extracto |
| Mes | Parcial, probado con datos reales: período ‹ ›, balance, «En qué se te va» / «De dónde entra», días, gastos más grandes, contrapartes y entradas. «Cómo vienes» (gráfica 3M/6M/12M, promedio y comparativo con el mes pasado) y los topes de gasto (lectura). Falta: resumen tipo Wrapped, crear/editar/quitar topes y sus alertas, botón de calendario, Pagos fijos, Proyección y exportar a Excel |
| Barra de anotar, Captura y dictado | Parcial. Hecho: barra flotante (teclado + micrófono), Captura completa (tipo, cuenta, monto con teclado propio, descripción que detecta categoría, «Como la última vez», pregunta de cuenta, guardado por la RPC) y dictado (permiso al tocar, grabación AAC, `/api/transcribir`, intérprete). Además: detalle de un movimiento (tocar la fila), Editar, Borrar y aviso de guardado con Deshacer. Falta: escanear con cámara (OCR), Buscar, Analizar con IA, selector de fecha al editar, deslizar para repetir/editar, varios movimientos en un dictado y comandos de voz (transferir, abonar, saldo, rendimiento) |
| Más | Parcial, probado en emulador: título «Ajustes» y el bloque «La app» con Contar los ahorros (lo guarda en `user_metadata` y cambia el total de Dinero), Desbloquear con huella o rostro (propio de Android), Apariencia, Cuenta (correo) y Cerrar sesión. Falta: Preferencias, Tus datos y Comunidad (abren paneles sin migrar), Próximos pagos, decisiones, efectivo por separado, recordatorio de racha, guía y Premium |
| Captura/BotonAnotar, dictado, paneles (18), onboarding, buscar, modales | **Pendiente** |
| Notificaciones, archivos/respaldo/Excel, compartir, OCR | **Pendiente** |
| Firma de publicación | **Bloqueado** (ver abajo) |

Las secciones que faltan se ven en la compilación de debug con un aviso que dice que todavía no
están migradas. No hay datos simulados ni botones que finjan funcionar: los que llevan a pantallas
sin migrar (Buscar, BotonAnotar, abrir un movimiento) no se muestran.

> **Nota (v10.47.1):** la tabla de estado de arriba quedó de versiones anteriores y está desactualizada. El estado vigente, lo que falta y cómo publicar están en [`PUBLICACION.md`](PUBLICACION.md).

## Bloqueos externos (los resuelve el dueño)

1. **Google Sign-In:** falta `GOOGLE_WEB_CLIENT_ID`, el client id **web** que ya usa el proveedor
   Google de Supabase, en `apps/android/lukapp.properties` (no versionado). En Google Cloud hay que
   crear también un client id **Android** para `lukApp.App` con el SHA-1 de la llave de subida y
   el de la firma de Play (y otro para `lukApp.App.nativa.debug` con el SHA-1 de debug). Sin esto,
   el botón dice que Google no está disponible en esta versión.
2. **Firma:** la llave de subida de Play la administra EAS. Para firmar el AAB nativo hay que
   descargarla (`eas credentials`) y poner `UPLOAD_STORE_FILE`, `UPLOAD_STORE_PASSWORD`,
   `UPLOAD_KEY_ALIAS` y `UPLOAD_KEY_PASSWORD` en `lukapp.properties`.
3. **Probar con sesión:** hace falta una cuenta para entrar (ver «Sin verificar todavía»).
4. **Supabase → Auth → URL Configuration:** `lukapp://auth/callback` ya está permitido para Google.
   Los correos de confirmación y de recuperación ahora vuelven ahí: hay que confirmar que
   funcione con las plantillas de correo.

## Diferencias conocidas frente a la web

- La web dice «Integración con iOS» en el pie del acceso, también dentro de Android. Se conservó
  porque cambiar textos no está autorizado.
- Bugs de la web copiados a propósito para tener los mismos resultados (hay que decidir si se
  corrigen en las dos plataformas): el fin de período `NaN-NaN-NaN` en el motor con mensual puro
  (cuenta todas las obligaciones de los 90 días), «meta atrasada» que nunca salta, y el
  `/\\s+/` de `parteNormalizada` en recurrentes.
- Voz: «ayer», «hoy» y «hace N días» después de las 19:00 en Bogotá. La web usa UTC y corre un
  día; Kotlin usa la fecha local, que es la intención.
- Al borrar una cajita, la copia local no borra en cascada sus movimientos hasta la siguiente
  sincronización (en la base sí se borran).
- El candado biométrico es nuevo (la PWA no lo tenía). Se pide al abrir y al volver después de
  más de 30 s fuera.

## Cómo compilar

**Importante:** el repo está en `~/Documents`, que iCloud sincroniza, y eso duplicaba archivos
dentro de `build/` (`Clase$1 2.class`, que hacía fallar D8). Por eso la salida de compilación va
a `~/Library/Caches/lukapp-android/` (configurable con `-Plukapp.dirCompilacion=…`). El APK queda
en `~/Library/Caches/lukapp-android/app/outputs/apk/debug/app-debug.apk`. Los archivos « 2»
sueltos que ya hay en el repo (`apps/mobile/* 2.*`, `netlify 2.toml`…) tienen el mismo origen.

```bash
cd apps/android
./gradlew :app:testDebugUnitTest   # reglas + voz
./gradlew :app:assembleDebug       # APK de prueba
./gradlew :app:bundleRelease       # AAB (se firma si lukapp.properties tiene la llave)
python3 herramientas/generar-iconos-lucide.py   # desde la raíz del repo, si la web agrega íconos
```

La URL y la clave publishable de Supabase se leen de `apps/mobile/.env`, o de
`apps/android/lukapp.properties` si existe. La API sale de `API_URL`, que por defecto es
`https://focus-62nt.onrender.com`, la misma de la web en producción.

## Siguiente paso sugerido

Entrar con una cuenta en el emulador y comparar Inicio contra la WebView. Después, Captura
y BotonAnotar (con el intérprete ya portado), Dinero y Mes, en ese orden de prioridad.


### v10.21.0 — Copiar y compartir en el Asesor

Debajo de cada respuesta de Luki hay dos botones: copiar al portapapeles (con confirmación «Copiado») y compartir por la hoja del sistema (solo el texto). Sin prueba propia ni verificación en emulador (sin sesión). Siguen pendientes 👍👎, leer en voz alta y regenerar.


### v10.22.0 — Regenerar y 👍👎 en el Asesor

Cada respuesta de Luki suma 👍, 👎 y regenerar. Igual que en la web, la valoración solo vive en pantalla (no se guarda ni se envía) y regenerar vuelve a mandar la pregunta anterior como un mensaje nuevo (no reemplaza la respuesta). Sin prueba propia ni verificación en emulador. Pendiente: leer en voz alta.


### v10.23.0 — Leer en voz alta en el Asesor

Botón de parlante en cada respuesta de Luki con `TextToSpeech` de Android (voz es-ES), una lectura a la vez; tocar la que suena la detiene. Lee, copia y comparte el texto limpio (`limpiarTextoChat`), como la web (antes copiar/compartir mandaban el texto crudo). Sin prueba propia ni verificación en emulador/teléfono: depende de que el equipo tenga voz en español instalada, y si no, avisa. Diferencia: la web comparte con formato de LukApp; aquí va solo el texto.


### v10.24.0 — Insignia Premium en el Asesor

El encabezado del Asesor muestra «✦ Premium» cuando `GET /api/mi-plan` (con la sesión) devuelve `codigo == "premium"` y el beneficio `asesor_ia` activo, igual que `esPremium && tieneAsesorIa` en la web. Se consulta al abrir la pestaña y al tocar el indicador de conexión; la web además sondea cada 30 s y al volver a enfocar, aquí no. Cualquier fallo oculta la insignia. Sin prueba propia ni verificación con una cuenta Premium real.


### v10.25.0 — Insights «Para ti», Pulso Premium y paso al Asesor

- `dominio/Insights.kt` porta `lib/insights.ts` (los seis detectores, umbrales y redacción de la web; máximo tres, lo «atento» primero) con 8 pruebas JUnit de cifras calculadas a mano.
- Inicio estrena el desplegable «Análisis y categorías del período» (cerrado por defecto, solo si ya hay un movimiento). Dentro, por ahora, solo el Pulso Premium y la franja de insights; faltan la decisión financiera y el carrusel de categorías.
- Con plan que incluye `insights_ia` se piden los de IA (`POST /api/finanzas-insights-ia`, cuerpo vacío, una vez por mes + cantidad de movimientos); si fallan quedan los locales. El Pulso sale con `pulso_premium`. Todo se lee de `GET /api/mi-plan`.
- Descartar oculta un insight 24 h (misma clave y formato que la web, en DataStore). Rota cada 45 s si hay varios.
- Tocar un insight o el Pulso abre el Asesor y envía la pregunta de la web (`handleConsultarTipEnAsesor`).
- Sin verificar en emulador ni con cuenta Premium. Diferencias: el plan se lee al abrir Inicio (la web además cada 30 s y al enfocar); la banda de «novedad» de la web, que cede su lugar al insight, aún no existe.


### v10.25.1 — Cierre al abrir sin sesión

Al probar en emulador, la app se cerraba al abrir sin sesión (NPE en `ModeloAsesor`): `premium`, añadida en v10.24.0, estaba declarada después del `init`, y sin sesión la consulta de plan termina sin suspender y la escribe antes de existir. Se movió antes del `init`. Estuvo así de v10.24.0 a v10.25.0; con sesión no se notaba. Verificado: abre y muestra el acceso, 0 `FATAL EXCEPTION`. Lección: en los ViewModels, todo `StateFlow` va antes del `init`.


### v10.26.0 — Topes: crear, editar, quitar y alertas

En Mes, el bloque de topes ya escribe: interruptor de alertas y umbral (10–100 de 5 en 5, se guarda al soltar, en `user_metadata` con las mismas claves de la web), crear un tope tocando una categoría sin tope («Sueles gastar…»), editar y quitar desde el menú de cada fila. Quitar usa `borrar: {presupuestos: [categoria]}` (la tabla se clava por categoría en la RPC). Una prueba nueva de `quitarPresupuesto`. Sin ver en emulador. Falta el atajo «Nueva transacción» del menú.


### v10.27.0 — Pagos fijos y botón «Añadir» del Calendario

`PantallaPagosFijos` porta `RecurrentesView`: total «Cada mes» y proyección anual, próximos cobros a 60 días, patrones detectados (añadir o actualizar precio), «Ya pasó la fecha de…» con «Sí pasó» (crea el movimiento con la fecha que le tocaba), formulario de nuevo recurrente (día acotado a 1..31) y lista con eliminar. Se abre desde «Añadir» del Calendario (que ya no falta). Escritura por la RPC: crear/actualizar guardan en `recurrentes`, borrar usa `borrar.recurrentes`, confirmar guarda una transacción. Pruebas nuevas en `OperacionesLibroTest`. Sin ver en emulador. Falta: editar un recurrente (la web tampoco lo permite aparte de «Actualizar precio») y un acceso desde Más/Mes (la web lo abre desde Preferencias).


### v10.28.0 — Crear cuenta y ahorro, y transferir entre cuentas

- Dinero: «Agregar cuenta» (también en el estado vacío) y «🐷 Crear ahorro». El formulario sigue a `CajitasView`: la clase de cuenta se ajusta sola al reconocer el banco, ahorro o inversión (con moneda), saldo inicial, ícono, meta y tasa de rendimientos (la coma vale como decimal). El nombre se vuelve único sin importar mayúsculas («Nequi (2)»); el saldo inicial es un movimiento de apertura (una cuenta con saldo en blanco queda pendiente de confirmar; un ahorro en 0 no abre movimiento).
- Detalle de cuenta: «Enviar dinero a otra cuenta» → par de movimientos (retiro/depósito) y una fila de transferencia neutral (ni gasto ni ingreso). Con menos de dos cuentas muestra el aviso de la web.
- 5 pruebas nuevas (22 en `OperacionesLibroTest`). Sin ver en emulador. Falta: editar nombre/tipo de una cuenta, tarjetas de crédito (cupo, corte, pago) y deudas, cuyo formulario es el de «Tarjetas y deudas».


### v10.29.0 — Crear y editar tarjetas y deudas

En el panel de tarjetas y deudas: «Agregar tarjeta de crédito» / «Agregar deuda» (nombre, «¿Cuánto debes ahora?» e ícono; la deuda actual entra como movimiento de apertura, como en la web) y un lápiz en cada tarjeta para editar nombre y, en tarjetas, cupo, pago mínimo y días de corte y pago (fuera de 1..31 queda «no configurado»). Misma `crearCajita`/`actualizarCajita` de las cuentas. 2 pruebas nuevas. Sin ver en emulador. Con esto queda cerrado el bloque «Tarjetas y deudas»; falta solo editar nombre/tipo de una cuenta normal.


### v10.30.0 — Inicio completo: próximos pagos, decisión financiera y categorías

- **Próximos pagos** (tras la pastilla de gastos/ingresos, se apaga con el ajuste «Próximos pagos»): obligaciones de 90 días sin las confirmadas, hasta tres con fecha, aviso de las sin fecha y la nota de que no registra nada. «Ver calendario» abre el Calendario.
- **Desplegable «Análisis y categorías del período»** (ahora **debajo de la lista**, como en la web; en v10.25.0 lo había puesto arriba): `DecisionFinanciera` («Puedes gastar hoy», «¿Qué pasa si compro?» con la simulación de gasto extraordinario, aviso de gasto fuera de lo habitual con `detectarAnomalias` portado), el carrusel de categorías (tarjetas de 112 a 196 de alto; tocar filtra la lista y otra vez quita el filtro), Pulso Premium y «Para ti».
- 4 pruebas de `detectarAnomalias` (incluye el caso 0/0 que en la web da NaN). Sin ver en emulador. Diferencias: el carrusel no trae la barrita indicadora de scroll; la banda de «novedad» sigue sin existir.


### v10.31.0 — Buscar

La lupa de Inicio abre `PantallaBuscar`: busca en TODO el historial (no solo el mes visible) por descripción, contraparte, categoría o monto (por dígitos: «45.000» = «$45,000»), y entiende frases con el intérprete de movimientos («ingresos», «de ayer», una categoría clara). Filtros de tipo, categoría y cuenta; con algo filtrado dice cuántos movimientos son y cuánto sale y entra, con «Limpiar». Si lo escrito coincide con una función (Topes, Pagos fijos, Calendario, Cuentas, Asesor) la propone y salta a ella. `dominio/Filtros.kt` porta `lib/filtros.ts` y `buscarFunciones`; 6 pruebas nuevas. Sin ver en emulador. Diferencia: la web también busca entre los paneles de Más y Preferencias, que aún no existen en nativo, así que aquí solo aparecen las funciones que sí se pueden abrir; los filtros por fecha existen en el dominio pero la pantalla no los pide (la web tampoco).


### v10.32.0 — Resumen tipo historia y Proyección en Mes

- **Tu resumen** (`PantallaResumen`, `dominio/ResumenMes.kt` portan `ResumenWrapped.tsx` y `resumenMes.ts`): hasta nueve tarjetas a pantalla completa con fondo oscuro fijo, un toque avanza y el 30 % izquierdo retrocede; en la última, Compartir (hoja del sistema) y Cerrar. Las tarjetas sin datos se omiten. Antes de tiempo aparece bloqueado con «Próximamente» y el día de desbloqueo (2 días antes de fin de mes). 9 pruebas nuevas.
- **Proyección financiera** (`PantallaProyeccion`, porta `ForecastResumen.tsx`): liquidez, disponible diario y flujo neto a 7/30/90 días del escenario base; conservador y favorable dicen «no disponible» como en la web.
- Mes trae los dos accesos de `AccesosFunciones` (Pagos fijos y Proyección). Sin ver en emulador. Diferencias: compartir usa la hoja de Android (la web cae al portapapeles); sin animación de deslizamiento entre tarjetas, solo fundido. Sigue faltando exportar a Excel.


### v10.33.0 — Más: Período y interruptores de Inicio

- **Período** (`PantallaPeriodo`, porta `PanelPeriodo.tsx`): las seis frecuencias, día de inicio del mes (1..28, se guarda día-1), y en personalizado vista previa del ciclo, duración 1..90 (se guarda al soltar) y fecha de inicio con selector (no admite fechas futuras). Se guarda como objeto en `finanzas:periodo` de `user_metadata`, el mismo formato que lee la web; al cambiar se vuelve al período de hoy.
- Filas nuevas en Más: «Próximos pagos en Inicio» y «Mostrar decisiones financieras», que ya leía Inicio pero no se podían cambiar.
- Sin ver en emulador ni probar el guardado contra Supabase (`PreferenciasCuenta` no tiene pruebas unitarias: depende del cliente). Sigue fuera «Mostrar efectivo por separado» porque Dinero aún no desglosa el efectivo, y el resto de paneles de Más.


### v10.34.0 — Más: Categorías propias

`PantallaCategorias` porta `CategoriasEditor.tsx`: crear (nombre de hasta 28 letras; el emoji y el ícono siguen al nombre mientras no los toques), editar, archivar y reactivar, y eliminar solo si ninguna transacción la usa (con movimientos el botón archiva, como en la web). Selector de emoji con campo propio, íconos y doce colores; lista de las categorías del sistema, sin editar. Escribe por la RPC en `categorias` (clave nueva `p-…`, `nuevaClaveCategoria`). 2 pruebas nuevas. Sin ver en emulador.


### v10.35.0 — Más: Revisar movimientos

`PantallaRevisiones` porta `BandejaRevision.tsx` y `dominio/BandejaRevision.kt` porta `bandejaRevision.ts`. De `senales.ts` solo se llevaron las dos señales que la bandeja usa, «duplicado» (mismo día, monto y contraparte) e «inusual» (3 veces la mediana de la categoría, con 5 muestras mínimo); las otras cuatro solo se leen en el detalle de un movimiento y siguen sin portarse. Avisos pendientes de a 5 con «Mostrar más», «Ver movimiento» (abre el detalle), «Marcar revisado» y «Descartar aviso» (guardan la decisión en `revisiones_dudosas`, sin tocar saldos) y la lista plegable de decisiones. 5 pruebas nuevas. Sin ver en emulador. Diferencia: la fecha de cada decisión usa la parte de fecha en UTC del instante guardado, no la hora local.


### v10.36.0 — Más: Nombres repetidos

`PantallaNombres` porta `ContactosView`, `DudaContacto` y `DetalleContacto`; el dominio (`parecido`, `partesDelLibro`, `dudasDeUnion`, `movimientosDeAlias`, `balanceConAlias`, filas) completa `Contactos.kt` desde `lib/contactos.ts`. Cuenta de contrapartes, «Agregar persona» (con cómo aparece en el extracto), UNA pregunta a la vez («¿Son la misma persona?» → «Sí, únelos» absorbe contactos previos y conserva sus apodos; «No, son distintos» se guarda para no volver a preguntar), renombrar, deshacer unión y la hoja de detalle con «Le mandaste / Te mandó», el neto y los apodos (los que usa el dictado). Escribe `contactos` por la RPC. 14 pruebas nuevas (parecido, dudas, partes, balance, filas y las tres operaciones). Sin ver en emulador. Diferencia: la hoja de detalle ocupa toda la pantalla en vez de subir desde abajo.


### v10.37.0 — Más: Copia de seguridad

`PantallaRespaldo` porta `PanelRespaldo.tsx` y `dominio/Respaldo.kt` porta `lib/respaldo.ts`. «Descargar respaldo completo» escribe `{version, generado, datos}` con el formato de la web (los modelos pasan a `@Serializable`; `movimientos` se llama `cajitaMovimientos` en el archivo): al escribir van todos los campos, también los nulos, porque la web distingue `null` de ausente; al leer se acepta lo que la web omita. «Movimientos en CSV» separa con punto y coma. «Restaurar» valida el archivo, dice qué trae y cuánto reemplaza, pide una confirmación aparte y envía el libro con `reemplazar` por la RPC. Los archivos se eligen y guardan con el selector del sistema (sin permisos de almacenamiento). 7 pruebas nuevas. Sin ver en emulador ni restaurar contra Supabase. Fuera, por no existir aún: «Generar informe / PDF» y «Exportar a Excel (.xls)». Pendiente probar con un respaldo real hecho en la web.


### v10.38.0 — Más: Funciones solicitadas

`PantallaFunciones` + `ModeloFunciones` + `ClienteFunciones` portan `FuncionesSolicitadasView.tsx`: lista por votos (y a igual voto la más reciente), votar y quitar voto con cambio optimista que se revierte si falla, y «¿Otras ideas?» para proponer (título obligatorio, descripción opcional). Lee y escribe directo en `funciones_solicitadas` y `funciones_solicitadas_votos` con las mismas columnas que la web; el conteo es del trigger de la base. 3 pruebas nuevas del voto optimista. Sin ver en emulador ni probar contra la base (las políticas de la tabla deciden qué puede cada quien). Con esto el bloque Comunidad de la web queda completo.


### v10.39.0 — Más: Cuenta

`PantallaCuenta` + `ModeloCuenta` + `ClienteCuenta` portan `CuentaView.tsx`: perfil (apodo de `perfiles`, o el correo), ID de cuenta (sha256 del id de usuario, 20 caracteres, con «Copiar»), plan (`GET /api/mi-plan`: Premium hasta la fecha, o Normal, con las prestaciones activas y «Reintentar»), sincronización (Todo bien / N cambios por subir / problema, con «Sincronizar» que gira hasta terminar), cerrar sesión, restablecer contraseña (misma validación de contraseña segura; al guardar avisa a `/api/mi-cuenta/contrasena-cambiada` como la web) y la zona de riesgo (eliminar cuenta con confirmación aparte vía `POST /api/mi-cuenta/eliminar`, después cierra la sesión). La versión va al pie. 3 pruebas nuevas (id, fecha en hora de Bogotá, estado de sincronización).

Decisiones y diferencias: **sin botones de compra de Premium** (la web paga con Wompi; en Android la compra de funciones digitales tiene sus propias reglas de la tienda y no se decide aquí), y en su lugar un aviso de que se hace desde la web. El plan se lee al abrir y con «Reintentar», no cada 30 s ni al volver a la ventana. **«Eliminar cuenta» no se ejecutó** (borra de verdad): solo está comprobado que compila y que pide la doble confirmación. Sin ver en emulador.


### v10.40.0 — Bienvenida

`PantallaBienvenida` porta `Onboarding.tsx`: cuatro pasos de una pregunta (nombre, dónde tienes la plata, cuánto tienes con el teclado de la app, resumen), «Otro» pide el banco y rechaza «Efectivo» (ya existe), y al terminar crea la cuenta elegida con su saldo inicial, guarda el nombre (`finanzas:onboarding:nombre`) y marca la bienvenida como terminada (`finanzas:onboarding:terminado`), ambas en `user_metadata` con las claves de la web. Si la cuenta no se crea, no se marca y se puede reintentar. `dominio/Bienvenida.kt` + 6 pruebas (efectivo, elección de fuente, teclado). `TecladoNumerico` de Captura pasó a ser reutilizable (alto 48 o 56 dp).

Diferencias: sin la animación de tecleo del título; **se salta si el libro ya tiene movimientos** aunque la bandera no haya llegado, para no tratar como nuevo a quien ya usa la app (la web se guía solo por la bandera); no sale mientras el libro carga. «Atrás» no cierra la bienvenida. Sin ver en emulador: es el primer contacto de un usuario nuevo, conviene probarlo con una cuenta recién creada. Pendiente: la guía de globos que sigue a la bienvenida y el saludo con el nombre.


### v10.41.0 — Guía de globos

`ui/guia` porta `GuiaApp.tsx` y `guia/pasos.ts`: velo oscuro con el recorte animado sobre el elemento señalado, anillo blanco translúcido y una tarjeta que va debajo o, si no cabe (menos de 210 dp), encima; con el ancla ausente sale centrada y sin recorte. Las pantallas se marcan con `Modifier.anclaGuia(...)` (equivale a `data-guia`): `saldo`, `anotar`, `nav` y `nav-<sección>`. Recorrido básico de cuatro pasos una sola vez tras la bienvenida, y un globo por sitio (Dinero, Mes, Asesor, Más) la primera vez que se entra y solo cuando el básico ya pasó (`dominio/Guia.kt`, 3 pruebas). Se guarda en `user_metadata` con las claves de la web (`finanzas:guia:basica`, `finanzas:guia:secciones`) y «Volver a ver la guía» en Más borra las dos marcas y vuelve a Inicio.

Diferencias: lo señalado **no se puede tocar** mientras dura el globo (la web lo deja pasar con cuatro tiras alrededor del hueco); el paso «Lo que tienes» sí tiene recorte (en la web su ancla `saldo` no existe y sale centrado); el globo del Calendario no existe porque aquí es una pantalla encima; textos ajustados a lo que Android ya tiene (Dinero no menciona metas ni importaciones, Más no manda a Dinero por ellas). No sale con un panel abierto. La web **no** usa el nombre de la bienvenida para saludar en Inicio, así que tampoco aquí. Sin ver en emulador: la colocación del globo y el recorte dependen de medidas reales de pantalla y es lo que más conviene mirar.


### v10.41.1 — Primera revisión en emulador

Primera vez que se recorren las pantallas nuevas (v10.32–v10.41) en el emulador, con la cuenta demo y datos reales: Más, Mes, Proyección, Categorías, Período, Revisar movimientos (36 avisos), Nombres repetidos, Copia de seguridad (496 movimientos, 248 KB), Funciones solicitadas y Cuenta (plan Premium, ID, versión) cargaron sin errores en el registro. Hallazgo: el espaciado de letras de las etiquetas en mayúscula estaba en la unidad equivocada (0.4 em en lugar de 0.025 em en «PRÓXIMAMENTE» y el resumen; 0.8 en lugar de 0.05 en Nombres; 1.2 en lugar de 0.12 en Período). Corregido. **Sin ejercitar**, para no escribir en la cuenta: marcar/descartar avisos, unir nombres, votar, crear categorías, cambiar el período, restaurar, eliminar cuenta. Tampoco se vieron el resumen tipo Wrapped (queda bloqueado hasta el 28 de noviembre), la bienvenida ni la guía (esta cuenta tiene movimientos y no pasa por ellas).


### v10.42.0 — Órdenes por voz

`ConfirmarComandoVoz` porta `ConfirmarComandoVoz.tsx` y cierra el hueco que `interpretar` avisaba antes («transferencias, abonos, saldos y rendimientos por voz todavía no están»). El intérprete (`parseComandoVoz`) ya estaba portado: ahora la orden abre «Orden por voz» con lo que se entendió y los campos que falten (origen/destino, tarjeta o deuda y cuenta de pago, cajita), monto con puntos, fecha opcional («vacía significa hoy», sin fechas futuras) y «Repetir». Reglas: nunca se aplica con un campo sin elegir, origen = destino se bloquea, un abono no puede pasar de la deuda registrada, y un saldo de origen corto solo avisa (puede estar desactualizado). Al confirmar escribe por la RPC con las mismas operaciones que las pantallas: `transferir`, `abonarDeuda`, `fijarSaldo` («Saldo actualizado por voz») y la nueva `registrarRendimiento`; el aviso dice «Transferiste…», «Abonaste…», «… quedó en …» o «Rendimiento de …» y no ofrece Deshacer, como en la web. `dominio/ConfirmarComando.kt` + 5 pruebas. Sin ver en emulador ni probar con el micrófono. Pendiente: varios movimientos en un solo dictado.


### v10.43.0 — Varios movimientos en un dictado

`MultiCapturaModal` porta `MultiCapturaModal.tsx` y cierra el otro aviso de `interpretar` («Dictaste varios movimientos a la vez; eso todavía no está»). El intérprete múltiple ya estaba portado: con más de un movimiento se abre «N movimientos detectados» con cada uno (ícono, descripción, categoría y cuenta, monto con signo), un tacho para quitar cada uno (sin ninguno se cancela) y el «Total a registrar» de lo que sale y lo que entra. «Guardar los N movimientos» los escribe todos en UNA operación (o ninguno), con la cuenta favorita si no se nombró una y el texto dicho si no hay descripción, y salta al período de hoy; el aviso «Se guardaron N movimientos» no ofrece Deshacer. Se guardan como movimientos sueltos, igual que `importarTransacciones` en la web. `dominio/Multiples.kt` + 3 pruebas. Sin ver en emulador ni probar con el micrófono.


### v10.44.0 — Recordatorio diario de racha

Fila «Recordatorio diario de racha» en Más (interruptor y «Hora de aviso» con selector de hora; 20:30 por defecto), con las mismas claves de la web (`finanzas:recordatorio-racha:activo` y `:hora`). **Hecho distinto a la web a propósito:** la web usa notificaciones push (VAPID) y aquí es una alarma LOCAL (`AlarmManager.setAndAllowWhileIdle`, inexacta, sin permiso de alarmas exactas) que funciona sin red ni servidor, con `ReceptorRecordatorio` y `ReceptorArranque` (reprograma tras reiniciar). A la hora avisa solo si el recordatorio está activo y hoy aún no se anotó nada; la app deja guardado en `SharedPreferences` el último día anotado para que el receptor lo sepa con la app cerrada. Se enciende solo con permiso `POST_NOTIFICATIONS` (Android 13+ se pide al tocar el interruptor, nunca al abrir; si se niega, la fila lo dice); cerrar sesión borra la alarma y el estado. `dominio/Recordatorio.kt` + 3 pruebas (hora válida, próximo aviso, cuándo avisar).

Cosas a tener presentes: las dos claves se comparten con la web, así que activar el recordatorio en la web lo deja «activo» aquí (y viceversa); el aviso solo suena si además hay permiso. La alarma inexacta puede retrasarse unos minutos en Doze, y algunos fabricantes recortan alarmas de apps cerradas. Probado en el emulador (cuenta demo): el permiso se pide al tocar, queda una alarma `RTC_WAKEUP` para mañana a las 20:30 (hora de Bogotá; pasada la hora de hoy) y al dispararse el receptor llegó la notificación «Aún no has anotado gastos hoy…» con su ícono de llama. No se esperó a una alarma real.


### v10.44.1 — Inicio por tandas (hallazgo del emulador)

Al revisar v10.44.0 en el emulador apareció un «LukApp no responde»: en cada arranque en frío, la primera pantalla se congelaba unos 5 s (`Choreographer: Skipped ~330 frames`, un fotograma de 5.5 s). Volcados de pila del hilo principal durante el bloqueo: estaba componiendo `ListaMovimientos` con el HISTORIAL ENTERO (496 filas en la cuenta demo) dentro de un `Column` con scroll, sin carga perezosa. **No es de las versiones de hoy: viene de la base (v10.14.1).** Arreglo: Inicio dibuja por tandas de 60 movimientos (`primerasTandas`, que nunca parte un día por la mitad para que el total del día sea el real) y «Mostrar más movimientos (N más)» agrega otras 60; al cambiar el filtro de categoría vuelve a la primera tanda. Es una **diferencia deliberada con la web** (que lista todo). 3 pruebas. Medido en el emulador (depuración, poca memoria): fotogramas perdidos en el arranque en frío, de ~305–336 a ~82–101 (de unos 5.5 s de bloqueo a ~1.5 s) y sin más «no responde». Lo que queda de esos ~1.5 s es el resto de Inicio (próximos pagos, análisis, etc.), también compuesto de golpe: pendiente de medir en un teléfono real con la versión de lanzamiento, que será bastante más rápida que esta de depuración.


### v10.45.0 — Escanear comprobante (OCR)

Botón de cámara en la barra de anotar («Escanear comprobante o foto», como en la web) que abre un cuadro con «Tomar foto» (cámara del sistema, por `FileProvider`, sin pedir permiso de cámara) y «Elegir de la galería» (selector de fotos del sistema, sin permiso de almacenamiento). `nativo/LectorImagen.kt` porta `useImageOCR.ts`: reduce a 2.000 px de lado mayor, sube el contraste (gris, contraste 1,55 y brillo 1,1 como el canvas de la web), lee con **ML Kit (reconocedor latino, en el teléfono: la foto no sale del aparato)** y, si esa versión no da texto útil, reintenta con la imagen original antes de culpar a la foto. `limpiarTextoOcr` replica `limpiarTextoOCR` (la barra `|` pasa a `I`, comillas rectas, una sola línea). El texto entra como `[OCR] …` al mismo intérprete que el dictado: un comprobante abre Captura, uno con varios movimientos abre «N movimientos detectados» y una orden se confirma como las de voz. Mensajes de error iguales a los de la web. 2 pruebas de limpieza.

**Probado en el emulador:** el botón sale en la barra; «Elegir de la galería» abre el selector del sistema; con un comprobante de prueba (imagen generada con texto «Pago a Restaurante El Sazon · Valor: $45.000 · Fecha: 17/11/2026 · Transferencia exitosa») Captura abrió con Gasto −$45.000, descripción «Restaurante Sazon Valor: $45.000 Fe…», fecha Hoy y categoría sugerida Transferencia; «Tomar foto» abrió la cámara virtual y, sin texto en la escena, salió «No encontramos texto en la imagen…». No se guardó nada. **Sin probar:** fotos reales de facturas (letra pequeña, arrugas, brillos) y teléfonos físicos; el emulador lee texto limpio sobre blanco, que es el caso fácil.

Diferencias: falta el botón de escanear DENTRO de Captura (rellena el formulario) y la importación de filas de un extracto desde foto (`analizarTextoOCR` + Analista). El APK crece por el modelo de ML Kit (unos MB). El APK de depuración pesa ahora 63,8 MB (incluye ML Kit); el de lanzamiento, que reduce y comprime, se medirá al publicar.


### v10.46.0 — Asesor: preguntar hablando y telemetría del respaldo local

- **Dictado en el Asesor** (`useDictation` de `AsesorView.tsx`): botón de micrófono junto a «Enviar». Toca para escuchar («Te escucho… toca el botón para terminar», placeholder «Te escucho…», botón rojo con cuadrado y la caja bloqueada), toca otra vez para terminar («Transcribiendo tu pregunta…») y el texto se SUMA a lo que ya había en la caja sin enviarse solo; Enviar queda bloqueado mientras graba o transcribe. Misma grabadora y mismo `/api/transcribir` que anotar por voz (sin vocabulario de la cuenta, como la web); el permiso del micrófono se pide al tocar. `ModeloAsesor` pasa a `AndroidViewModel` para tener la grabadora y se libera en `onCleared`.
- **Telemetría del respaldo local:** cuando la IA falla y contesta el motor local, se envía a `POST /api/asesor-ia/respaldo-local` `{idConsulta, prompt, respuestaTexto, motivo}` con el MISMO `idConsulta` de la petición principal (idempotente) para que Superadmin vea qué recibió la persona. Mejor esfuerzo: si falla, no pasa nada.
- Lo que la lista decía «olvidar memoria» e «interruptor recordar» **no existe en la web**: allí `recordar` solo se lee de la conversación y la memoria solo se lee (el endpoint `DELETE /api/asesor/memoria/:id` existe pero ninguna pantalla lo usa). Android ya lee ambos igual que la web, así que no hay nada que portar.

Probado en el emulador (cuenta demo): el micrófono sale en la caja, al tocarlo pasa a «Te escucho…», al terminar transcribe y deja el texto en la caja con Enviar activo. Con silencio el servidor devolvió «Subtitulado por Jnkoil», la alucinación típica de Whisper ante audio vacío; es del servidor y la web tiene el mismo comportamiento (posible mejora: descartar transcripciones conocidas de silencio). **La telemetría solo está comprobada hasta compilar**: no se forzó una caída de la IA.


### v10.47.0 — Fecha al editar un movimiento

`HojaEditar` suma el campo «Fecha» (ConfirmSheet.tsx: `fechaInicial` / `fechaMax`): muestra el día del movimiento («9 nov 2026», `fechaLarga`), abre el selector de fechas del sistema ya posicionado en ese día y no admite fechas futuras. Al guardar viaja en el borrador y `actualizar` ya sabía usarla (si el día cambia de período, Inicio salta a donde quedó el movimiento). La web solo muestra el selector al editar o cuando el intérprete sacó una fecha («ayer»); aquí solo al editar, que es el caso que faltaba. 1 prueba (`fechaLarga`).

Probado en el emulador: el campo sale con la fecha real, el selector abre en el 9 con hoy marcado. **No se guardó ningún cambio de fecha** (habría tocado datos de la cuenta); el viaje de la fecha por `actualizar` se comprobó solo leyendo el código. El selector sale en el idioma del sistema (en el emulador, inglés).


### v10.47.1 — Compilación de lanzamiento

`assembleRelease` fallaba desde antes: `lintVitalAnalyzeRelease` y `generateReleaseLintVitalReportModel` leen la carpeta de recursos de marca (`assetsMarca`) sin declarar que dependen de `copiarLogosBancos` y `copiarMascota`. Ahora todas las tareas de lint declaran esa dependencia. Resultado: APK de lanzamiento sin firmar de 47,9 MB y AAB de 28,2 MB; la de lanzamiento (R8 + reducción de recursos) arranca y muestra el acceso. Ver `PUBLICACION.md`.


### v10.47.2 — Guía de pruebas internas

`docs/android/PRUEBAS_INTERNAS.md`: cómo llevar la nativa a la pista de pruebas internas de Play sin tocar la app pública (firma con la llave de EAS, aviso del `versionCode`, pasos en Play Console, notas de la versión, borrador de «Seguridad de los datos», avisos para probadores y lista de pruebas). Se verificó el manifiesto final de lanzamiento: sin `CAMERA` ni almacenamiento. Solo documentación; el código no cambió.


### v10.48.0 — Metas de ahorro

`PantallaMetas` porta `MetasView.tsx` y se abre desde la tarjeta «Metas de ahorro» de Dinero (los `AccesosFunciones` de `DineroView`; `AccesoFuncion` de Mes pasó a ser compartido). Crear (nombre, ícono de los once de `CAJITA_ICONS`, objetivo con puntos, fecha límite opcional con selector sin fechas pasadas, cajita que sigue o «Llevarla a mano»), tarjetas con barra y porcentaje, «Te falta…», «¡Meta lograda!», «Estado: en camino / requiere atención / sin datos suficientes · Fecha estimada: no estimable», el recuadro «💡 Aparta por quincena» con el ritmo mensual y los días restantes, «La fecha ya pasó», «Ahorrado» editable en las metas a mano y eliminar (sin confirmar, como la web). Todo sale de `metasInteligentes` del motor; nada se recalcula en la pantalla. Escribe por la RPC: crear (`crearMeta` ahora recibe la cajita), actualizar y borrar `metas`. 2 pruebas nuevas.

Probado en el emulador con las 3 metas reales de la cuenta demo («Viaje a Cartagena demo» 26,7 %, «Comprar portátil demo»…): tarjetas, ritmos y formulario de nueva meta. **No se creó, editó ni borró ninguna meta** (habría tocado la cuenta). Corregido un doble borde en el campo de monto. Notas: ícono desconocido cae en la alcancía (como `iconoDeCajita`); el arranque en frío del emulador de depuración sigue tardando ~6 s.

### v10.49.0 — Impuesto 4x1000

`PantallaGmf` porta `PanelGmf.tsx` y se abre desde la tarjeta «Impuesto 4x1000» de Dinero (la web lo ofrece en sus accesos a funciones). Advertencia arriba («quien liquida es tu banco»), régimen («Repartido entre mis cuentas» / «Solo una cuenta marcada», con selector de la cuenta marcada), cupo exento del mes con barra (roja al llegar al 100 %) y el texto de salidas / sin cupo / bajo monto / total estimado, cuentas que están en una entidad financiera (el efectivo no consume cupo), valor de la UVT editable con aviso si es de un año anterior y las cuatro notas normativas con su fundamento y fecha de verificación. Los cálculos salen de `consumoDelMes` (`Gmf.kt`, ya portado); el panel no recalcula nada. El mes es el calendario activo (`mesCalendarioActivo`: el del período con frecuencia mensual, el de hoy con otra).

Los cuatro ajustes viven en `user_metadata` con las claves de la web (`finanzas:gmf:uvt` objeto `{anio, pesos, fuente}`, `finanzas:gmf:cuentas` lista o ausente = selección automática, `finanzas:gmf:regimen`, `finanzas:gmf:cuenta-exenta`) y se leen con las mismas validaciones que `usePreferencias.ts` (una UVT rota vuelve a la de por defecto). `cuentasParaGmf` es `cuentasParaElegir` de LukAppApp. 6 pruebas nuevas (481 en total).

Probado en el emulador con la cuenta demo, solo lectura: cupo $18.318.900 libres de $18.330.900 (350 UVT × $52.374), $1.693.891 salidos en noviembre, las seis cuentas con efectivo sin marcar, UVT 2026 y una nota desplegada. **No se cambió el régimen, las cuentas ni la UVT** (habría tocado la cuenta); sus escrituras tienen pruebas de lectura pero no se ejercitaron contra Supabase. Sin icono de advertencia en el aviso de UVT vieja (la web lo trae): pendiente menor.

### v10.50.0 — Dividir cuenta y propina

`PantallaDivision` porta `DivisionCuentasModal.tsx` y se abre desde la tarjeta «Dividir cuenta y propina» de Dinero. Monto con puntos, lugar opcional, propina (sin propina / 10 % (CO) / 15 % / 20 %), de 1 a 50 personas con nombres editables y «Marcar pagado», cuota por persona, «Enviar cobro» (hoja de compartir de Android con el mismo texto de la web) y «Anotar mi parte», que abre la captura ya llena (gasto, comida, «Mi parte en …» o «Mi parte de cuenta (N personas)»). El cálculo vive en `DivisionCuenta.kt` (propina con `Math.round`, cuota con `Math.ceil`: nadie queda debiendo). 6 pruebas nuevas (487 en total).

Probado en el emulador: $120.000 + $12.000 de propina entre 3 = $44.000 y entre 2 = $66.000; marcar pagado, sumar persona y la captura prellenada, cerrada **sin guardar**. Diferencia a propósito: la web pasa `raw = "<monto> de <descripción>"` a la captura; aquí se deja vacío porque la captura lo muestra como «Tu dictado» con un aviso falso («No escuché un monto…») aunque nada se dictó. «Enviar cobro» abre el selector de compartir pero no lo envié a ninguna app.

### v10.51.0 — Vaquitas y Gastos Compartidos

`PantallaVaquitas` porta `VaquitasModal.tsx` y se abre desde la tarjeta «Vaquitas y Gastos Compartidos» de Dinero. Armar una vaca (para qué, meta, amigos separados por coma; «Yo» va siempre primero y la meta se reparte con `repartirCuota`, que no pierde pesos), selector si hay varias, barra y cifras (presupuesto, recolectado, gastado, disponible), gastos del proyecto (anotar con quién pagó y eliminar con confirmación), participantes con «Marcar pagado» / «Al día», «Para quedar a mano» (quién le transfiere a quién) y eliminar la vaquita con confirmación. El cálculo vive en `Vaquitas.kt`, copia del algoritmo de `vaquitasColombia.ts` (balance por nombre, deudores y acreedores emparejados en orden). 8 pruebas nuevas (495 en total).

**Como la web, todo vive solo en el teléfono**: SharedPreferences `vaquitas`, clave `lukapp_vaquitas_v1:<usuario>` con el mismo JSON. No pasa por la cuenta, ni por la copia de seguridad, ni se sincroniza con la web ni con otro teléfono; desinstalar la app las borra. Diferencias menores: la fecha de un gasto usa el día de Bogotá (la web usa el día UTC) y el monto se escribe con puntos de miles. Se conservan dos rarezas de la web: «1 gastos registrados» y que dos participantes con el mismo nombre se funden en uno al liquidar.

Probado en el emulador: crear «Asado» ($300.000 con Ana y Beto → tres cuotas de $100.000), marcar pagados, anotar un gasto de $150.000 pagado por Yo («Beto le debe transferir $100.000 a Yo») y eliminar la vaquita con su diálogo. Los datos de prueba se borraron; no se tocó la cuenta.

### v10.52.0 — Finanzas en Pareja y Compartidas

`PantallaEspacios` + `ModeloEspacios` + `ClienteEspacios` portan `EspaciosCompartidosView.tsx` y `useEspaciosCompartidos.ts`. Se abre desde la tarjeta «Finanzas en Pareja / Compartidas» de Dinero. A diferencia de las Vaquitas, **esto es real y compartido**: usa las tablas y funciones de la migración `0020_espacios_compartidos_reales.sql` (`espacios_compartidos`, `espacios_integrantes`, `gastos_compartidos`, `invitaciones_compartidas`; RPC `crear_espacio_compartido`, `crear_invitacion_compartida`, `aceptar_invitacion_compartida`), así que lo que se anota aquí lo ve la otra persona en la web o en su teléfono. Crear espacio (nombre + 8 íconos), selector de espacios, tarjeta con el estado de cuentas (te deben / debes / a mano, mitad redondeada hacia afuera), anotar gasto compartido (quién pagó y «anotar mi mitad en mis gastos personales», que abre la captura con «Mi mitad: … (espacio)»), lista de gastos, «Vincular pareja» (crea la invitación y abre la hoja de compartir), «WhatsApp» (hoja de compartir con el resumen) y «Saldar a $0». 11 pruebas nuevas (506 en total).

Decisiones y diferencias con la web, a propósito:
- **Aceptar una invitación**: la web lo hace sola al abrir `?invitacion=<token>` con el panel abierto; la nativa no tiene enlaces de aplicación verificados, así que hay un botón «Tengo un enlace de invitación» donde se pega el enlace (o el token) y se acepta con la cuenta de quien lo pega. El enlace que se genera apunta a `https://mi.lukapp.app/?invitacion=<token>` (la web). **No se comprobó que la web lo acepte cuando el panel no está abierto.**
- **Borrar un gasto** pide confirmación (la web borra al instante, y borra para los dos); «Saldar a $0» conserva su confirmación y ahora dice que borra los gastos para ambos.
- **El mensaje de WhatsApp** va en primera persona («Pagué yo», «Ana me debe», «Le debo a Ana») porque lo manda quien lo escribe; la web dice «Pagó Tú» y «le debe a Tú».
- **Sin tiempo real ni caché**: la web escucha cambios de `gastos_compartidos` y guarda una copia local; aquí se recarga al abrir y tras cada acción, y sin conexión no se ve nada (se muestra el error). Pendiente.

Primera pasada en el emulador, solo lectura (cuenta demo): el panel carga contra Supabase sin error y muestra los estados vacíos y los formularios. La prueba contra el servidor está en v10.52.1.

### v10.52.1 — Compartidas probadas contra el servidor, y avisos de error sin texto técnico

Prueba con la cuenta demo (una sola cuenta) en el emulador, contra el Supabase real: **crear espacio** («Prueba Android», RPC `crear_espacio_compartido`; el espacio sale de la base al recargar), **anotar gasto** ($90.000 pagado por mí; se ve igual tras cerrar y reabrir la app, o sea que viene del servidor), **«anotar mi mitad»** (abre la captura con $45.000 = la mitad; se cerró sin guardar y los saldos de las cuentas no cambiaron), **Vincular pareja** (RPC `crear_invitacion_compartida` devuelve el token; el enlace sale como `https://mi.lukapp.app/?invitacion=<token>` y abre la hoja de compartir, que se cerró sin enviar), **aceptar mi propia invitación** (la base la rechaza con «No puedes aceptar tu propia invitación», y la pantalla lo muestra), **borrar un gasto** (con confirmación) y **Saldar a $0** (con confirmación; la lista queda en cero).

Defectos encontrados y corregidos en esa prueba: (1) los errores del servidor se mostraban con el texto crudo de la excepción (código, URL y cabeceras de la petición, con el token recortado); `traducirError` ahora deja solo el mensaje del servidor, lo que mejora también Funciones solicitadas, Cuenta y los demás paneles que lo usan (2 pruebas nuevas, 508 en total); (2) tras «Saldar» seguía el aviso «Gasto compartido guardado».

**Lo que sigue sin probarse: todo lo que exige dos cuentas.** Que la otra persona acepte la invitación (con el botón de pegar el enlace o abriéndolo en la web), que vea mis gastos, que el balance «te debe / le debes» salga con dos integrantes y que borrar o saldar se refleje en su pantalla. El balance con dos integrantes solo está probado en su lógica pura. **Quedó en la cuenta demo el espacio «Prueba Android»** (vacío) y una invitación pendiente sin aceptar (vence a los 14 días): la app no puede borrar espacios, se quita desde la base.

### v10.53.0 — Importar extractos (PDF)

`PantallaExtractos` + `ModeloExtractos` + `ClienteExtractos` + `Extractos.kt` portan `AnalistaView.tsx`, `AnalistaReporte.tsx` y `analista/` (`aMovimientos`, `totales`, `revisionesImportacion`). Se abre desde la tarjeta «Importar extractos» de Dinero. Se eligen uno o varios PDF (selector del sistema, sin permisos de almacenamiento; hasta 4 MB cada uno), cada uno es un trabajo independiente, y el **servidor** (`POST /api/analizar-extracto`, el mismo de la web, con la sesión como `Bearer`) lo lee y descuenta del plan; una contraseña de PDF se pide en la pantalla, viaja solo en esa petición y no se guarda. Con el resultado: cuenta de destino, «importar como historial antiguo» (`afectaSaldo = false`), los cuatro conteos (nuevos / quizá repetidos / ya estaban / no cuentan), revisión una por una de los «quizá repetidos» (importarlos también, o «Completar este movimiento» sobre el que ya tenías), confirmación obligatoria si el lector marcó filas con confianza media o baja, y el reporte (veredicto, totales recalculados desde las filas, lo no sumado y por qué, en qué se fue, movimientos, alertas, recomendaciones, advertencias). Importar escribe movimientos y avisos de «Revisar movimientos» **en una sola operación** (`aplicar_cambios_financieros`). 13 pruebas nuevas (519 en total).

Diferencias con la web, a propósito: **solo PDF** (fotos con OCR, Excel .xlsx y CSV de la web no están; la pantalla lo dice y rechaza otros archivos con un mensaje); no está el buzón de correo de comprobantes; el aviso de filas dudosas dice «el lector marcó N filas con confianza media o baja» (la web habla de «la foto» también para PDF); y el pie dice «análisis informativo, no asesoría» sin la frase «generado con plantillas locales, sin inteligencia artificial» de la web, porque el servidor también usa IA para auditar o leer formatos no soportados.

Probado en el emulador contra el servidor real con un PDF **sintético** con formato Nequi (datos inventados, creado para la prueba): reconoció «Nequi», 5 movimientos, veredicto y totales correctos ($61.500 de gastos, $3.028 de ingresos), importó los 5 como historial antiguo («Importaste 5 movimientos y guardaste lo pendiente…»), el saldo disponible no cambió ($5.179.294), y al recalcular dio **0 nuevos y 5 «ya estaban»** (reimportar no duplica). Los 5 movimientos se borraron después con la propia app. **La primera vez que se pulsó el archivo salió «No se pudo contactar al servidor»; el servidor estaba vivo (respondió 401 sin sesión con el JSON esperado) y el reintento funcionó; no quedó registrada la causa** (probablemente arranque en frío del servidor, sin comprobar); desde esta versión el error deja una línea en logcat con el tipo de excepción (nunca el cuerpo). **No se probó:** un PDF con contraseña, un banco no soportado (IA), el cupo agotado, «Completar este movimiento», la revisión de «quizá repetidos» ni el botón «Reintentar».

Residuos en la cuenta demo de la prueba: dos avisos «Confirma esta transferencia» que la importación creó (los dos quedaron **descartados**, no borrados) y el ajuste de privacidad, que se activó sin querer y se volvió a desactivar (queda guardado como `false`).

### v10.54.0 — Importar extractos desde foto, Excel y CSV

`LecturaImportacion.kt` porta `analista/leerImportacion.ts` y `ModeloExtractos` ahora despacha por tipo de archivo: **PDF → servidor** (como en v10.53.0); **foto, Excel (.xlsx) y CSV → se leen en el teléfono y no se envían a ningún lado**. El selector acepta cualquier archivo y valida por tipo y extensión; todo lo demás se rechaza con «no es compatible». Qué hace cada lector: **CSV** con delimitador `;`, `,` o tabulador detectado fuera de comillas, comillas dobles, BOM y saltos de Windows; **Excel** con primera hoja, cadenas compartidas, fechas de Excel (número de serie) y topes de tamaño al descomprimir (8 MB por parte, 24 MB en total, 1.000 entradas) y XML sin DTD; **foto** con ML Kit (el que ya usaba el OCR de comprobantes) y `analizarTextoOCR`. Los tres buscan la fila de encabezados (fecha + descripción + algún monto), entienden débito/crédito separados o un solo monto con signo, paréntesis o columna de tipo, marcan traslados propios, pagos de tarjeta y reversos como «no cuentan», infieren categoría por palabras y respetan la columna «Afecta saldo» de un CSV exportado de LukApp. Sin encabezados seguros, el archivo se rechaza en vez de adivinar columnas. 12 pruebas nuevas (531 en total), entre ellas las de la web y el **mismo `extracto-prueba.xlsx`** de la web.

**Defecto encontrado y corregido en la prueba con foto:** `LectorImagen` está hecho para comprobantes y junta todo el texto en UNA línea (es lo que espera el intérprete de voz); con eso un extracto nunca separaba sus filas. Se añadió `conLineas`, que conserva los saltos de línea; el modo de comprobantes no cambió.

Probado en el emulador (cuenta demo, solo lectura de resultados): **CSV** con `;` → 3 nuevos y 1 traslado propio que no cuenta, gastos $97.700 (= $85.400 + $12.300), ingresos $2.500.000; **Excel** de prueba → 2 movimientos (20 y 21 de octubre de 2026); **foto** → el flujo funciona de punta a punta (reconoce una fila con detalle, monto, categoría y las advertencias de lectura, y exige la confirmación de filas dudosas antes de importar). **Límites de esa prueba:** la imagen es sintética (letra de puntos que generé), y de 3 filas ML Kit leyó bien 1: las otras salieron con cifras confundidas, así que **no hay medida de qué tan bien lee una foto real de un extracto**. No se importó nada en esta pasada (la escritura es la misma operación ya probada con el PDF en v10.53.0), no se probó un Excel o CSV con otro formato de banco ni un `.xlsx` con contraseña, ni «Reintentar» de una foto.

Sigue sin existir el buzón de correo de comprobantes (`BandejaCorreo`) de la pantalla web.

### v10.55.0 — Exportar a Excel (.xls) e informe PDF

`Exportar.kt` porta `lib/exportarExcel.ts` y los cálculos de `ReporteFinancieroModal.tsx`; `InformePdf` dibuja el informe con `PdfDocument` de Android y `PantallaReporte` es el «Reporte mensual». Tres sitios: **Ajustes → Copia de seguridad** («Generar informe / PDF» y «Exportar a Excel (.xls)», que ya existían en la web), **Mes** («Exportar {período} a Excel (.xls)», con lo que se ve del período activo, sea o no un mes calendario) y el propio **Reporte mensual** (botones «Excel» y «PDF»). Los archivos se guardan con el selector del sistema (sin permisos de almacenamiento) y **no pasan por ningún servidor**. El Excel es el mismo «XML Spreadsheet 2003» de la web: hojas «Movimientos» (de lo más nuevo a lo más viejo) y «Cuentas y Saldos»; abre en Excel, LibreOffice y Google Sheets. El informe es el de la web («Así cerraste noviembre de 2026.», balance, ingresos, gastos, en qué se fue —las 6 mayores—, tu dinero hoy y el pie), sobre A4, con las cuentas largas pasando a otra hoja. 8 pruebas nuevas (539 en total).

Diferencias con la web, a propósito: un **traslado** se escribe «Transferencia» en el Excel (la web lo escribe «Gasto»); el informe usa el nombre real de las categorías propias y una categoría que el catálogo no conoce se muestra con su propio nombre y color neutro (como la web); y «Guardar PDF» genera el archivo en el teléfono en vez de abrir el diálogo de impresión del navegador.

Probado en el emulador con la cuenta demo: **Excel** guardado como `finanzas-completo.xls` (253 KB), que se leyó como XML válido con las dos hojas, 496 movimientos más el encabezado y el saldo de Bancolombia ($3.670.600) igual al de la app; **informe** de noviembre de 2026 con balance $2.506.109 = ingresos $4.200.000 − gastos $1.693.891 (los mismos gastos que muestra el panel del 4x1000), guardado como `informe-2026-11.pdf` (2 hojas), y la primera hoja se renderizó y se ve bien. **Sin probar:** la **segunda hoja del PDF** (con el resto de las cuentas y el pie; se comprobó que existe, no se vio), abrir el `.xls` en Excel de verdad (solo se validó como XML), el botón de Excel de **Mes** (comparte el código del de Copia de seguridad, pero no se pulsó), el botón «Excel» del Reporte mensual y un informe de un mes sin movimientos.

### v10.56.0 — Buzón de comprobantes por correo

`CorreoComprobantes.kt` (dominio), `ClienteCorreo` y la tarjeta «📩 Recibe comprobantes por correo» en Importar extractos, entre la elección de cuenta y la lista de extractos portan `BandejaCorreo` de `AnalistaView.tsx`: pide tu dirección personal (`GET /api/comprobantes-correo/destino`), lista los últimos 20 correos recibidos desde `comprobantes_correo` (RLS: solo los tuyos) con remitente, asunto y fecha, y por cada adjunto «Descargar para revisar» pide la URL firmada (`GET …/adjunto/:id`). Igual que la web, **no crea movimientos**: el archivo se descarga y se importa después con «Elegir archivos». La URL se abre en el navegador del teléfono (la web hace `location.assign`) y **solo si es `https` hacia `inbound-cdn.resend.com`**, aunque el servidor ya lo exige. «Copiar» deja la dirección en el portapapeles. 8 pruebas nuevas.

Diferencias con la web, a propósito: la fecha usa `d/M/yyyy` en la zona del dispositivo (lo que da `es-CO`); los errores de red dicen «No se pudo contactar al servidor.» en vez del texto técnico del fetch.

Probado en el emulador contra el servidor real (cuenta demo): la tarjeta sale y **el servidor contesta «La recepción por correo todavía no está configurada.»** (falta `COMPROBANTES_EMAIL_DOMINIO` en producción). **Nunca se vio una dirección, una lista con correos ni una descarga**: esas rutas solo están cubiertas por pruebas de lectura de respuestas. El botón «Copiar», «Actualizar bandeja» con datos y abrir un adjunto quedan sin probar hasta que el servidor reciba correo.

### v11.18.0 — La racha de la web (v11.7–v11.10.4)

`dominio/Racha.kt` suma los días protegidos 🛡️ y `EstadoRacha` (encendida / pendiente / apagada); `dominio/RankingRacha.kt` porta `lib/rankingRacha.ts` (ligas, `mensajeRival`, últimos 28 días, `hitoPorCelebrar`, premios) y lee las RPC. `ClienteRacha` llama a las mismas funciones de Supabase que la web: `sincronizar_racha`, `estado_premios_racha`, `reclamar_premio_racha(p_hito)`, `ranking_racha`, `ranking_semanal`, `fijar_visibilidad_ranking` y `ranking_racha_espacio`. Hay **una sola racha** (`ModeloApp.vista.racha`, como `useRacha`): Inicio, Dinero y el recordatorio la leen, con días regalados y protegidos. Se vuelve a sincronizar al abrir otra cuenta, al cambiar el día o al anotar el primero del día.

- **Hoja de racha** (`ui/racha/HojaRacha.kt`, RachaModal v11.10): número grande, liga, récord, días del mes, pestañas «🔥 Mi racha» y «🏆 Ranking» (Racha / Semana / Amigos, ocultarse del ranking), premios que se reclaman con botón, 28 días, medallas, protectores, recordatorio con hora y «Probar notificación ahora», y pie fijo con «Presumir» y «¡A seguir la racha!». Se abre desde la pastilla de Inicio y la de Dinero.
- **Celebración de hitos** (`CelebracionHito.kt`): una vez por hito y por teléfono (SharedPreferences, misma clave que el localStorage de la web), con «Reclamar mi Premium» si el hito dejó premio. Espera a que no haya guía, bienvenida, otro panel ni el regalo de Premium encima.
- **Pastillas**: «Activa» solo si hoy ya anotó (v11.10.1); con días pero sin anotar dice «¡Anota hoy!» y late desde las 6 p. m. si hay racha de 2 o más.
- **Recordatorio local**: el aviso nombra la misma racha («🔥 ¡No pierdas tu racha de N días!»). Si la última racha guardada es de antes de ayer, o de un ayer sin anotar, usa el texto general en vez de prometer una racha que quizá se perdió. El push de la web (v11.10.4, `POST /api/racha/avisos`) no aplica: en Android el aviso es local.

**No probado en emulador ni contra el servidor**: compila y pasa 47 pruebas de racha (16 de `RachaTest`, 31 de `RankingRachaTest`), pero no se vio la hoja, el ranking, el reclamo de un premio ni la celebración en pantalla.

### v11.18.0 — El Asesor de la web (v11.13–v11.17.1)

El servidor arma los bloques (`resolverBloquesAsesor`, `hallazgoAsesor`): Android manda los mismos campos que la web (`hallazgosVistos`, historial con `role`/`text`) y dibuja lo que vuelve. `dominio/BloquesAsesor.kt` valida bloques, seguimientos, hallazgos y propuestas, y guarda/relee el formato `luki-bloques-v1`. `ui/asesor/RespuestaAsesor.kt`: tarjetas de cifras, barras por categoría, tendencia, alertas, botón de sección, hallazgo, panel compacto «Esto noté en tus finanzas» (resumen proactivo, `GET /api/asesor/resumen-proactivo`), propuestas de tope o meta con botón, «Sigue explorando» y texto que se va escribiendo. 25 pruebas en `BloquesAsesorTest`.

### v11.18.0 — Barra, cambiar nombre y beneficios (v11.8.0, v11.11–v11.12, v11.14)

- **Barra** (`ui/shell/BarraNavegacion.kt`): nombre de cada sección, pastilla que envuelve icono y nombre, vidrio con desenfoque y saturación en Android 12+ y cápsula casi opaca en 8–11. Sin refracción en los bordes (el lente de Chromium). `Medidas.navAlto` = 66dp.
- **Cambiar nombre** (`dominio/Apodo.kt`, `POST /api/mi-cuenta/apodo`) en Más → Cuenta, con las reglas de `apodo.ts`.
- **Beneficios Premium** renovada: tarjeta de socio, «Tu mes en Premium» con medidores de cupo (`consumo` de `/api/mi-plan`). Sigue sin vender Premium.

**No probado en emulador ni contra el servidor** (ninguna de las tres partes de v11.18.0): 643 pruebas JUnit pasan con todo unido.

### v11.18.1 — Arreglos de la prueba con la versión firmada

Prueba de humo de la versión de lanzamiento (R8, firmada con la llave de subida) en el emulador con la cuenta demo contra producción: Inicio, racha y ranking, Asesor (bloques, hallazgo, seguimientos, resumen proactivo), anotar y borrar, sin conexión y vuelta, Cuenta, beneficios Premium y exportar a Excel/CSV.

- **Asesor**: memoria, conversaciones y resumen proactivo se pedían en el `init` de `ModeloAsesor`, que nace con la actividad, a veces antes de entrar. Ahora `abrirCuenta(uid)` los pide al abrir cada cuenta (y limpia lo de la anterior).
- **Barra**: la capa grabada es transparente donde no hay contenido y dejaba ver la pantalla real nítida a través del tinte (se notaba en Más). Se pinta `c.bg` debajo del desenfoque.
- **Cuenta → Tu plan**: sin red salía el texto crudo de la excepción. `mensajeErrorPlan` lo traduce («Sin conexión…»).
- Visto y **no** cambiado: «Cerrar sesión» no pide confirmación; la pantalla de acceso dice «Integración con iOS» en Android. Exportar a Excel/CSV dejó tres archivos vacíos justo después de un corte de red del emulador (el selector no devolvió el resultado); después funcionó cinco veces seguidas: confirmar en un teléfono real.

### v11.18.2 — Confirmar antes de cerrar sesión

En Android, salir borra la copia local y la cola de cambios (`olvidarLocal`): un toque sin querer en Más o en Cuenta podía perder lo que no se había subido. Ahora «Cerrar sesión» abre un diálogo (`textoConfirmarSalida`), que avisa cuántos cambios se perderían. Eliminar la cuenta sigue saliendo sin este diálogo (ya tiene su propia confirmación). La pantalla de acceso dice «Hecha para Android» en vez de «Integración con iOS». La web sigue igual en los dos puntos.

### v11.19.0 — Luki en 3D: 15 gestos nuevos (web y Android)

Arte nuevo de Luki entregado por el dueño (originales en `arte/luki/poses-3d/`). Se recortó el fondo con Vision de macOS (recorte de sujeto), se quitó el halo blanco de los bordes (descontaminación del alfa) y se exportó a WebP de hasta 720 px de alto; los PNG que usa la portada (saludo, pensando, sorprendida) van en 256 colores. Se conservan los nombres de archivo de las 11 poses que ya existían; la lengua pasa a `luki-bailando.webp` y entran `luki-alcancia`, `luki-idea`, `luki-preocupada` y `luki-relajada`. Después del saludo (40 %), las 12 poses comunes se reparten parejo; el gesto chistoso (4) y el baile (10) siguen siendo secretos. Los PNG grandes del arte anterior, que ya no usaba nada, pasan a `arte/luki/anteriores/` para no publicarlos con la web.

### v11.20.0 — Comprar Premium con Google Play

Play exige su propia facturación para vender bienes digitales dentro de la app y prohíbe mandar a pagar a otro lado: la nativa vende Premium con **Play Billing Library 8.3.0** (`billing-ktx`, la última 8.x; la 9.x cambia la API y queda para después) y nunca menciona Wompi ni la web. La web sigue cobrando con Wompi.

- **Contrato con el servidor** (no cambiarlo): suscripción `lukapp_premium` con planes base `mensual` y `anual`. La compra se lanza con `setObfuscatedAccountId(sha256hex(userId))` (hex en minúsculas). Tras una compra `PURCHASED`, y al entrar a la app para las que quedaron sin reconocer (`queryPurchasesAsync`), se llama `POST /api/pagos/google/verificar` con `{purchaseToken, productId}`; es idempotente. **La app no reconoce (acknowledge) la compra**: lo hace el servidor tras verificarla, así una compra que no llega al servidor Play la reembolsa sola a los 3 días. Con `estado: 'activa'` se recarga el plan (`/api/mi-plan`).
- `dominio/CompraPremium.kt` (puro, con pruebas en `CompraPremiumTest`): elegir la oferta de cada plan base (si hay varias, la base sin oferta; si hay una sola, esa), el precio que se muestra (la fase que se repite sin fin, con el `formattedPrice` de Google), los textos de cada código de respuesta de Play, `sha256Hex`, leer la respuesta de verificación y decidir si se ofrece «Administrar suscripción».
- `datos/ClienteFacturacion.kt` vive en el `Contenedor` (no en una pantalla) porque Play avisa de compras en cualquier momento: conexión con reconexión automática más tres intentos, precios, hoja de pago, `PurchasesUpdatedListener`, PENDING («Tu pago quedó pendiente…»), USER_CANCELED sin error, ITEM_ALREADY_OWNED vuelve a verificar, errores de red y de servicio con textos en español.
- `ClienteCuenta.verificarCompraGoogle`. `EstadoPlan` y `SuscripcionPlan` leen `suscripcion.origen` si el servidor lo manda (`google`/`google_play`/`play` → se administra en Play; otro origen → no); sin ese campo decide lo que Play ve en el teléfono.
- **UI** (`ui/mas/CompraPremium.kt`): en «Tu plan» de Cuenta y en el bloque fijo de abajo de Beneficios (reemplaza el «Entendido» del plan Normal), «Premium mensual» y «Premium anual» con el precio de Google y «/mes» o «/año»; mientras carga, «Consultando precios en Google Play…»; sin Play o sin producto, «La compra de Premium no está disponible en este momento.» sin botones; debajo, «Se renueva automáticamente. Cancélalo cuando quieras desde Google Play.». Para quien paga por Google, «Administrar suscripción» (abre las suscripciones de Play). Al activarse, «¡Ya eres Premium! 💜» (la celebración del regalo habla de un regalo del equipo y no encaja con una compra). Beneficios suma «¿Cómo me paso a Premium?» y, para quien paga por Play, «¿Cómo cancelo o cambio mi plan?».

**No probado en un teléfono ni contra el servidor:** la compra real necesita la app instalada desde Play (pista interna) con el producto creado en Play Console y un probador de licencias; la compilación de debug (`lukApp.App.nativa.debug`) no tiene producto y enseña el texto de «no disponible». Las pruebas JUnit cubren solo la parte pura.
