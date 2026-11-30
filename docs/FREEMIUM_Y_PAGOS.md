# Freemium y pagos de LukApp

## Alcance de esta versión

LukApp tiene exactamente dos planes:

| Incluye | Normal | Premium |
| --- | --- | --- |
| Precio | Gratis para siempre | $9.900 COP/mes o $79.900 COP/año |
| Registro manual, texto, foto/OCR, finanzas, historial, exportación y modo offline | Ilimitado | Ilimitado |
| Finanzas compartidas | 1 espacio, hasta 4 personas | Espacios e integrantes ilimitados |
| Registro por voz | 60 al mes | 300 al mes |
| Asesor IA | 5 consultas al mes | 60 consultas al mes |
| Importar extractos PDF | 1 al mes | 12 al mes |
| Recomendaciones mensuales con IA | No incluido | Incluido |
| Pulso Premium | No incluido | Incluido |

La tabla muestra la configuración inicial. El superadmin puede seleccionar cada prestación de Normal y Premium desde el panel; una selección cambia automáticamente la lista en Cuenta, la invitación, la confirmación de pago y los accesos reales. Los cupos se validan en PostgreSQL, de forma atómica y con el mes de Bogotá. No dependen de lo que el navegador muestre. Si IA, voz o el análisis de un PDF fallan antes de devolver un resultado, el cupo se devuelve.

Los pagos usan **Wompi Web Checkout**. La persona elige mensual o anual en
**Ajustes → Cuenta**, completa el pago en Wompi y el plan cambia a Premium solo
cuando llega un webhook firmado con estado `APPROVED`. Volver a LukApp desde la
pantalla de Wompi es informativo; no activa beneficios por sí mismo.

Esta primera integración cobra cada ciclo de forma individual. Premium se
activa automáticamente después de cada pago aprobado y vence al mes o al año;
no tokeniza tarjetas ni programa cargos recurrentes sin una autorización
adicional de la persona.

## Roles del panel

- **Superadmin fijo (`admin`)**: ve el panel de Planes, cambia precios y límites, otorga Premium de cortesía, ajusta la vigencia y puede retirar el acceso Premium de cualquier cuenta. Esa última acción no borra ni reembolsa el cobro de Wompi: conserva la transacción para conciliación.
- **Rol personalizado con `ver_facturacion`**: solo ve cifras agregadas. No recibe nombres, correos, vigencias individuales ni controles de cambios.
- Ningún rol personalizado puede modificar planes, dar Premium ni cancelar suscripciones. Esa separación evita que un permiso delegado se convierta en una vía para administrar dinero o elevar privilegios.

## Despliegue seguro, paso a paso

Hazlo primero en una rama o proyecto de prueba. No actives una pasarela en producción hasta completar la sección de sandbox.

1. En Supabase, crea una copia de seguridad desde **Database → Backups**.
2. En **SQL Editor**, abre y ejecuta completo [`../supabase/migrations/20260923151315_freemium_suscripciones_y_cupos.sql`](../supabase/migrations/20260923151315_freemium_suscripciones_y_cupos.sql). No ejecutes solo fragmentos: las tablas, restricciones, RLS y funciones forman una unidad.
3. Ejecuta después [`../supabase/migrations/20260923161824_wompi_checkout_y_webhooks.sql`](../supabase/migrations/20260923161824_wompi_checkout_y_webhooks.sql). Crea las intenciones de pago con RLS cerrado y el candado que evita dos checkouts abiertos para una misma cuenta.
4. Ejecuta [`../supabase/migrations/20260924002440_catalogo_beneficios_premium.sql`](../supabase/migrations/20260924002440_catalogo_beneficios_premium.sql). Agrega el catálogo protegido de prestaciones y hace que los cupos y espacios respeten la selección del plan.
5. Comprueba las dos filas de planes:

   ```sql
   select codigo, precio_mensual_cop, precio_anual_cop,
          limite_dictados_mensual, limite_asesor_ia_mensual,
          limite_extractos_mensual, limite_espacios_compartidos,
          limite_integrantes_por_espacio
     from public.planes_suscripcion
    order by codigo;
   ```

   Deben aparecer `normal` con precio `0` y `premium` con `9900` mensual y `79900` anual.

6. En Render, añade `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` como variables privadas del servicio que ejecuta `server.ts`.
7. En el mismo servicio de Render añade estas variables privadas de Wompi. Nunca las pegues en el código ni les pongas prefijo `VITE_`:

   ```dotenv
   WOMPI_AMBIENTE=sandbox
   WOMPI_PUBLIC_KEY=pub_test_...
   WOMPI_INTEGRITY_SECRET=test_integrity_...
   WOMPI_EVENTS_SECRET=test_events_...
   WOMPI_REDIRECT_URL=https://TU-DOMINIO/pago/confirmado
   ```

   Las tres llaves se encuentran en **Wompi → Desarrolladores → Secretos para
   integración técnica**. `WOMPI_REDIRECT_URL` debe ser la URL pública HTTPS de
   tu frontend, no la de Render. La pantalla confirma la suscripción con la
   API; volver desde Wompi nunca activa Premium por sí solo. Para producción cambia el ambiente a
   `produccion` y usa exclusivamente `pub_prod_`, `prod_integrity_` y
   `prod_events_`.
8. En Wompi Dashboard configura el evento `transaction.updated` para cada
   ambiente. La URL debe ser la API pública de Render seguida de:

   ```text
   https://TU-SERVICIO.onrender.com/api/pagos/wompi/webhook
   ```

   Configura una URL de sandbox y otra de producción. Wompi reintentará si no
   recibe HTTP 200; LukApp verifica el checksum antes de tocar la base.
9. En Vercel mantén en el cliente solamente `VITE_SUPABASE_URL`, la clave
   pública/anon de Supabase y `VITE_API_URL` apuntando a Render. Las variables
   privadas de Wompi **no van en Vercel** para este flujo, porque el checkout y
   el webhook los atiende `server.ts` en Render.
10. Despliega backend y frontend. Las migraciones se aplican antes del código.
11. En sandbox, prueba con una cuenta de ensayo: un pago aprobado debe cambiar
    la cuenta a Premium; uno rechazado no debe hacerlo; repetir el mismo
    webhook debe mantener una sola suscripción. Prueba también un webhook con
    firma alterada: debe ser rechazado y no escribir nada.
12. Solo después repite la configuración con las llaves `prod_*`, la URL de
    eventos de producción y un cobro real pequeño que puedas conciliar.

La tabla `suscripciones` guarda el valor efectivamente cobrado, ciclo, fechas y
el identificador de la transacción de Wompi. `intentos_pago_wompi` guarda la
referencia interna mínima para ligar ese pago a una cuenta. No se almacenan
tarjetas, documentos, comprobantes completos ni payloads crudos de la pasarela.

## Operación cotidiana

- Cambiar precios, límites o prestaciones desde el panel afecta usos futuros; no reescribe cobros anteriores. Las pantallas abiertas vuelven a consultar esa configuración cada 30 segundos y al volver a enfocarse; las rutas protegidas aplican el cambio inmediatamente.
- Los botones de compra en la cuenta siempre muestran los precios de la fila **Premium**, incluso cuando la cuenta actual es Normal (cuyo precio propio es $0).
- Normal no se puede cobrar ni desactivar. Es el respaldo automático cuando Premium vence o se cancela.
- En **Planes → Premium vigente**, el superadmin puede cambiar la fecha de vencimiento o retirar Premium como acción de soporte. Si hace falta un reembolso, se gestiona en Wompi; LukApp solo cambia el acceso y deja trazabilidad.
- El botón de cortesía está pensado para soporte, alianzas y pruebas. Cada acción queda registrada con el superadmin que la hizo.
- Si falta `SUPABASE_SERVICE_ROLE_KEY` en un servidor, el dictado de ese despliegue falla cerrado: no usa la llave de IA sin poder validar la identidad y el cupo.

## Google Play Billing (app Android)

En la app Android, Premium se compra con la suscripción `lukapp_premium` de
Google Play (planes base `mensual` y `anual`, paquete `lukApp.App`). Igual que
con Wompi, la app no activa nada por sí misma:

1. La app compra poniendo `obfuscatedAccountId = sha256hex(id de Supabase)`.
2. Llama `POST /api/pagos/google/verificar` con su sesión y el `purchaseToken`.
3. El servidor lee la compra en Google (`purchases.subscriptionsv2.get`),
   comprueba que el producto sea `lukapp_premium` y que la cuenta ofuscada
   sea la de quien llama (si no, 403: un token robado no sirve en otra
   cuenta), la guarda en `compras_google_play` (un token ya ligado a otra
   cuenta da 409), activa Premium con `activar_premium_pasarela`
   (`pasarela = 'google_play'`, referencia = `orderId`) y reconoce la compra.
   Sin reconocerla en 3 días, Google la reembolsa sola.
4. Las renovaciones, cancelaciones, reembolsos y vencimientos llegan por
   **notificaciones en tiempo real** (Pub/Sub) a
   `POST /api/pagos/google/notificaciones`. Cada una vuelve a leer la compra
   en Google y reconcilia con la misma función (`sincronizarCompraGoogle`):
   renovada → Premium con el nuevo `orderId`; reembolsada o vencida →
   `finalizar_premium_pasarela`; cancelada con fecha futura → no se quita
   nada, vence sola. Durante el periodo de gracia Premium sigue activo.

Cada renovación trae un `orderId` nuevo, así que la RPC crea una fila por
cobro y repetir una verificación o una notificación no duplica nada.

### Variables de entorno (Render, servicio de `server.ts`)

```dotenv
# JSON de la cuenta de servicio, codificado en base64 (una sola línea):
#   base64 -i lukapp-play.json | tr -d '\n'
GOOGLE_PLAY_SERVICE_ACCOUNT_JSON=eyJ0eXBlIjoic2VydmljZV9hY2NvdW50Ii...
# Opcional; por defecto lukApp.App
GOOGLE_PLAY_PACKAGE=lukApp.App
# Secreto largo y aleatorio (mínimo 16 caracteres): openssl rand -hex 32
GOOGLE_PLAY_RTDN_TOKEN=...
```

Si faltan, el servidor arranca igual y las dos rutas responden 503 con un
texto claro. Ninguna lleva prefijo `VITE_` ni va en el frontend.

### Paso a paso para el dueño

1. **Migración.** En Supabase → SQL Editor ejecuta completo
   [`../supabase/migrations/20261130120000_compras_google_play.sql`](../supabase/migrations/20261130120000_compras_google_play.sql)
   (o `supabase db push` si usas la CLI enlazada al proyecto). Crea la tabla
   `compras_google_play` con RLS cerrado y la función
   `finalizar_premium_pasarela`. Hazlo antes de desplegar el servidor.
2. **Cuenta de servicio.** En Google Cloud, proyecto `lukapp-app`:
   - **APIs y servicios → Biblioteca**: habilita *Google Play Android
     Developer API*.
   - **IAM y administración → Cuentas de servicio → Crear**: por ejemplo
     `lukapp-play`. No necesita roles de Cloud.
   - En la cuenta creada, **Claves → Agregar clave → JSON**. Guarda el archivo
     en un lugar seguro, conviértelo a base64 y pégalo en
     `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`. Luego borra la copia local.
3. **Acceso en Play Console.** **Usuarios y permisos → Invitar usuarios** con
   el correo de la cuenta de servicio (`…@lukapp-app.iam.gserviceaccount.com`).
   En la app LukApp dale **Ver datos financieros** y **Gestionar pedidos y
   suscripciones**. El permiso puede tardar hasta un día en propagarse; mientras
   tanto Google responde 401/403 y la verificación devuelve error.
4. **Tema de Pub/Sub.** En Google Cloud → Pub/Sub, crea el tema
   `play-rtdn` y en **Permisos** agrega a
   `google-play-developer-notifications@system.gserviceaccount.com` con el rol
   **Publicador de Pub/Sub**.
5. **Suscripción push.** En ese tema, **Crear suscripción** → tipo *Push*,
   con el extremo:

   ```text
   https://focus-62nt.onrender.com/api/pagos/google/notificaciones?token=EL_VALOR_DE_GOOGLE_PLAY_RTDN_TOKEN
   ```

   Deja los reintentos por defecto: LukApp responde 200 a lo que no tiene
   sentido reintentar y error solo ante fallos pasajeros.
6. **Play Console → Monetización → Configuración de monetización →
   Notificaciones en tiempo real para desarrolladores**: pon el tema completo
   `projects/lukapp-app/topics/play-rtdn` y pulsa **Enviar notificación de
   prueba**. En los logs de Render debe verse la petición respondida con 200.
7. **Prueba con licencias de prueba.** Agrega tu correo en **Configuración →
   Pruebas de licencias**, compra el plan mensual desde la app (las
   renovaciones de prueba ocurren cada pocos minutos) y comprueba en
   `suscripciones` una fila `pasarela = 'google_play'` por cada renovación.
   Cancela desde Play Store y verifica que Premium siga hasta su fecha; haz un
   reembolso con revocación desde Play Console y verifica que Premium se
   retire.

### Notas de operación

- Si la persona pasa de mensual a anual, Google emite un `purchaseToken`
  nuevo y vence el viejo. El vencimiento del viejo no retira Premium mientras
  exista otra compra de Google vigente de la misma cuenta.
- Durante la gracia, Premium se mantiene con una referencia `orderId:gracia`
  (como mínimo 3 días si Google no da fecha futura). Si el pago se recupera,
  llega un pedido nuevo que la reemplaza; si pasa a *en espera*, se retira.
- Una notificación de un token que el servidor aún no conoce se ignora con 200:
  la cuenta ofuscada es un hash y no se puede invertir. La app lo verifica al
  abrir, porque esa compra sigue sin reconocer.
- Los reembolsos se hacen en Play Console. El botón **Retirar Premium** del
  superadmin no cancela la suscripción en Google.
