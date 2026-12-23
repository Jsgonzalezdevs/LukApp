# Bot de WhatsApp

La persona le escribe al bot «almuerzo 18 mil», o le manda una nota de voz, y el
movimiento queda en su cuenta de LukApp. El bot responde qué anotó, con un botón
«Deshacer».

## Cómo funciona

1. En **Más → WhatsApp**, la app pide un código (`POST /api/whatsapp/codigo`) y
   abre WhatsApp con «Conectar LukApp K7M2-Q9XD» ya escrito.
2. La persona lo envía. Meta llama a `POST /api/whatsapp/webhook`, el servidor
   comprueba la firma y vincula ese WhatsApp con la cuenta que pidió el código.
3. Desde ahí, cada mensaje se lee con el mismo intérprete del dictado de la app.
   No interviene ningún modelo de lenguaje; las notas de voz las transcribe Groq
   y gastan el cupo mensual de registros por voz.

| Archivo | Qué hace |
| --- | --- |
| `server_lib/whatsapp.ts` | Firma, lectura del aviso, interpretación y textos. Sin red. |
| `server_lib/clienteWhatsapp.ts` | Llamadas a la API de Meta. |
| `server_lib/rutas/whatsapp.ts` | Webhook, vínculo, guardado y límites. |
| `src/features/lukapp/components/PanelWhatsapp.tsx` | La pantalla para conectar. |
| `supabase/migrations/20261223120000_whatsapp_bot.sql` | Las dos tablas. |

### Decisiones que conviene conocer

- **No se guarda el teléfono.** Las personas pueden ocultar su número con un
  nombre de usuario, y entonces Meta no lo manda. La cuenta se vincula con el
  [BSUID](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids/),
  que llega siempre. Si alguien cambia de número, Meta le asigna otro y tiene
  que volver a conectarse.
- **Lo dudoso se pregunta.** En la app hay una pantalla de confirmación; aquí no.
  Por eso «gasté 50» no se guarda como $50, ni «nos vemos a las 8» como $8.
- **Traslados, abonos y saldos no se anotan.** Se le dice que lo haga en la app.
- **Un mensaje, una respuesta.** Cada respuesta cuenta para la cuota de Meta.

## Activarlo

El bot queda apagado, y la app no lo muestra, hasta completar estos pasos. Los
nombres de los menús de Meta cambian seguido; lo importante es cada dato.

1. **Número.** Consigue uno para el bot. No puede estar en uso en la app de
   WhatsApp. Para probar sirve el número de prueba que da Meta.
2. **App de Meta.** En <https://developers.facebook.com/apps> crea una app con el
   caso de uso de WhatsApp, dentro del portafolio comercial de LukApp, y agrega
   el número. Apunta el **identificador del número de teléfono** (no es el
   número) y, en la configuración básica, el **secreto de la app**.
3. **Token que no vence.** En la configuración del negocio crea un **usuario del
   sistema**, asígnale la app y la cuenta de WhatsApp, y genera un token con
   `whatsapp_business_messaging` y `whatsapp_business_management`. El token que
   aparece en la pantalla de inicio de la app dura 24 horas.
4. **Base de datos.** En Supabase → SQL Editor, corre
   `supabase/migrations/20261223120000_whatsapp_bot.sql`.
5. **Render.** Agrega `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
   `WHATSAPP_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN`. El último te lo inventas:
   `openssl rand -hex 24`.
6. **Webhook.** En la app de Meta → WhatsApp → Configuración, pon la URL
   `https://focus-62nt.onrender.com/api/whatsapp/webhook`, el mismo token de
   verificación, y suscríbete al campo **messages**. Publica la app: en modo
   desarrollo Meta no entrega los mensajes reales.
7. **Vercel.** Agrega `VITE_WHATSAPP_NUMERO` (por ejemplo `573001234567`) y
   vuelve a desplegar. Desde ahí aparece **Más → WhatsApp**.

## Costo

Según la [página de precios de Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing),
consultada el 2026-12-23:

- Recibir mensajes no cuesta. Cada número tiene **1.000 respuestas gratis al
  mes**; después se cobra por respuesta, con la tarifa de Colombia.
- **Sin método de pago, el bot deja de contestar** al pasar de 1.000. Los gastos
  se siguen guardando, pero la persona no ve la confirmación.
- Las tarifas de Colombia suben el 1 de enero de 2027.

## Si algo falla

Todo queda en **Superadmin → Auditoría**, sin el texto de los mensajes:

| Lo que se ve | Qué revisar |
| --- | --- |
| Firma inválida en cada mensaje | `WHATSAPP_APP_SECRET` no es el de esta app. |
| No se pudo contestar (401) | El token venció o no tiene permisos. |
| No se pudo contestar (otro código) | Método de pago o estado del número en Meta. |
| No llega nada | La app sigue en desarrollo o falta suscribir **messages**. |
| Mensaje sin identidad | Meta cambió el formato del aviso: ver `leerMensajes`. |
