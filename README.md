# LukApp

Aplicación de finanzas personales para Colombia. Permite registrar movimientos
por texto, voz, imagen y extractos bancarios; organizar cuentas, presupuestos,
metas, deudas y tarjetas; y analizar el historial financiero.

La versión vive en [`src/version.ts`](src/version.ts), que explica cómo se
sube; debe coincidir con `package.json`, `public/sw.js` y la primera entrada de
`src/features/lukapp/novedades.ts`. Las pruebas fallan si no coinciden.

## Funciones

- Registro manual, texto libre y dictado en español colombiano.
- Parser de montos, fechas, categorías, cuentas, comercios y contrapartes.
- OCR de recibos con Tesseract.js.
- Extractos PDF de Nu, Nequi, Bancolombia y Davivienda.
- Detección de duplicados y confirmación antes de guardar.
- Cuentas, efectivo, cajitas, metas, deudas y tarjetas de crédito.
- Cuotas, intereses, cuota de manejo, abonos y transferencias.
- Presupuestos por categoría con proyección al ritmo actual.
- Tendencias de seis meses, señales de gastos y simulaciones financieras.
- Calendario financiero y pagos recurrentes con confirmación manual.
- Contactos, apodos, unificación de nombres y gastos compartidos.
- Finanzas en Pareja mediante espacios compartidos e invitaciones.
- Asesor financiero con IA y contexto de la situación del usuario.
- Informe imprimible, CSV/Excel y respaldo JSON restaurable.
- PWA instalable, IndexedDB, modo offline y cola de sincronización.
- Tema claro/oscuro, atajos, accesibilidad móvil y feedback háptico.
- Blog SEO, sitemap, robots.txt, Open Graph y datos estructurados.
- Panel de superadmin, roles personalizados y estadísticas de visitas.

## Arquitectura

La entrada es [`src/main.tsx`](src/main.tsx). [`src/RaizAplicacion.tsx`](src/RaizAplicacion.tsx)
decide entre portada, blog y aplicación privada.

```text
src/
├── apps-dashboard/       Lanzador, roles, superadmin y estadísticas
├── components/           Componentes transversales y manejo de errores
├── context/              Contextos globales
├── lib/                  API, analítica, autenticación y utilidades
└── features/lukapp/
    ├── components/       Vistas, modales y componentes visuales
    ├── data/             Sesión, IndexedDB, Supabase y sincronización
    ├── hooks/            Voz, OCR, PWA, almacenamiento y gestos
    ├── lib/              Parser, cálculos y motor financiero
    └── analista/         Importación y revisión de extractos

api/                      Funciones en el borde de Vercel: visitas, rendimiento,
                          reportes de CSP y respaldo de /api/transcribir
server.ts                 API Express (Render): asesor, extractos, voz, pagos,
                          cuenta, superadmin y auditoría
server_lib/               Rutas, permisos, proveedores de IA y plantillas bancarias
scripts/                  Plugins del build, iconos, imagen para compartir y atajos de iPhone
supabase/migrations/      Esquema, RLS y cambios de base de datos
public/                   PWA, marca, sitemap, robots y service worker
apps/android/             App Android nativa en Kotlin y Jetpack Compose
apps/mobile/              App Android anterior: Expo con un WebView de la web
docs/                     Arquitectura, pagos y el plan de la app Android
```

La navegación principal tiene cinco destinos: Inicio, Dinero, Mes, Asesor y
Más. Calendario se abre desde Mes; configuración, importación, 4x1000,
respaldos y cuenta viven en Más.

Los repositorios de memoria, IndexedDB y Supabase comparten una interfaz. El
saldo se reconstruye desde los movimientos y los ajustes no reescriben la
historia. Row Level Security aísla los datos por usuario.

## Desarrollo

```bash
npm install
npm run dev       # Frontend Vite en http://localhost:5173
npm run dev:api   # API Express en modo watch
npm test          # Vitest
npm run lint      # Oxlint
npm run build     # TypeScript + Vite producción
npm run preview   # Preview del build
```

Para cobertura específica del audio: `npm run test:audio-cobertura`.

Cada push a `main` o `android-nativo` corre en GitHub las pruebas de la web
(lint, pruebas y build) y, si cambió `apps/android/`, las de Android
(`.github/workflows/`).

## Aplicaciones Android

- [`apps/android`](apps/android): la app nativa en Kotlin y Jetpack Compose,
  con el mismo identificador de Play (`lukApp.App`). Su estado, lo que falta y
  cómo publicarla están en [`docs/android/`](docs/android/PUBLICACION.md).
- [`apps/mobile`](apps/mobile): la app anterior, Expo con un WebView de
  `mi.lukapp.app`. La web conserva su soporte (`__LUKAPP_NATIVE__`) mientras
  haya teléfonos con esa versión. Ver su [guía de builds](apps/mobile/README.md).

## Variables de entorno

Frontend (valores publicables): `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY` (o la antigua `VITE_SUPABASE_ANON_KEY`) y
`VITE_API_URL`.

Servidor: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `PORT`. Para la IA y
la voz, al menos una llave de proveedor (`GROQ_API_KEY`, `GEMINI_API_KEY`,
`OPENAI_API_KEY`, `ANTHROPIC_API_KEY` o `DEEPSEEK_API_KEY`). Para pagos, las
`WOMPI_*`; para notificaciones, las `VAPID_*`; para comprobantes por correo,
las `RESEND_*`. Las claves de servicio y secretos nunca deben llevar `VITE_`.
La lista completa, con qué hace cada una, está en [`.env.example`](.env.example).

## Despliegue y base de datos

Vercel sirve el frontend y las funciones de `api/`, con las cabeceras y rutas
de [`vercel.json`](vercel.json). Render ejecuta `server.ts`; su plan gratuito se
duerme, y por eso la voz tiene un respaldo en Vercel. Las migraciones de
[`supabase/migrations`](supabase/migrations) se aplican a mano desde el SQL
Editor de Supabase; lo que falta aplicar está en `supabase/COMO_APLICAR.md`.

Consulta también [`docs/ARQUITECTURA_AUTH.md`](docs/ARQUITECTURA_AUTH.md),
[`supabase/README.md`](supabase/README.md), [`supabase/COMO_APLICAR.md`](supabase/COMO_APLICAR.md)
y [`docs/FREEMIUM_Y_PAGOS.md`](docs/FREEMIUM_Y_PAGOS.md).

## Convenciones

- Todo cambio incrementa la versión (ver `src/version.ts`) y deja una entrada
  en NOVEDADES escrita para quien usa la app.
- Todo commit incluye `vX.Y.Z`, por ejemplo `feat: v3.3.4 — resumen`, y lleva
  su etiqueta `vX.Y.Z`. Las reglas completas están en [`CLAUDE.md`](CLAUDE.md).
- Los cálculos financieros deben ser reconstruibles y tener pruebas.
- Verde significa entrada y rojo salida; no se usan como decoración.
- La interfaz está en español y la privacidad del usuario es una restricción
  de diseño.
