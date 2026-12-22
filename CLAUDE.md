# LukApp

Finanzas personales en Colombia: registro por voz, presupuestos, 4x1000 y un
asesor con IA. React + Vite + Supabase, todo en español.

---

## ⚠️ ESTE PROYECTO SE MANEJA POR VERSIONES

**Si eres una IA analizando este código —Claude, Gemini, Codex, Copilot, la que sea—
esta sección es lo primero que tienes que leer.**

### 1. Mira la versión antes de tocar nada

La versión vive en **[`src/version.ts`](src/version.ts)**. Ábrelo. El código que
estás viendo es el de esa versión y no el de otra; tenlo en cuenta al analizar,
al proponer cambios y al responder.

### 2. Todo cambio sube la versión

Por pequeño que sea. Un texto, un color, un espacio, un comentario. **No existe
el cambio "demasiado chico para versionar".**

### 3. El formato es `V0.0.0`

Tres números, nada más:

```
MAYOR . MENOR . PARCHE
```

| Número | Cuándo se sube |
|---|---|
| **MAYOR** | La app cambia de forma: se rehace una pantalla, cambia cómo se guardan los datos, se rompe algo de antes. |
| **MENOR** | Se agrega una función nueva que el usuario nota. |
| **PARCHE** | Arreglos, ajustes visuales, cambios internos. |

Al subir un número, los de su derecha vuelven a cero:

```
1.0.3  →  1.1.0  →  1.1.1  →  2.0.0
```

### 4. Dilo siempre

En **cada** respuesta donde entregues un cambio, di en qué versión quedó:
«Listo, v1.0.1». El usuario tiene que poder seguir el hilo sin abrir el código.

### 5. Subirla son cuatro sitios

1. La constante `VERSION` en `src/version.ts`.
2. El campo `version` de `package.json`.
3. Una entrada nueva **arriba** de `NOVEDADES` en
   `src/features/lukapp/novedades.ts` — eso es lo que el usuario lee dentro de
   la app, así que se escribe en su idioma, no en jerga de commits.
4. La constante `VERSION` de `public/sw.js` (con la `v` delante): si no cambia,
   los celulares se quedan con la versión vieja en caché.

`src/version.test.ts` y `src/features/lukapp/pwa.test.ts` comprueban que coincidan y que el historial no
tenga versiones repetidas ni desordenadas. Si te falta uno, el test falla. Es
a propósito.

### 6. Al cerrar una versión, etiqueta de git

```bash
git tag -a v1.0.0 -m "LukApp v1.0.0"
```

### 7. Todos los commits llevan la versión

El mensaje de **cada commit** debe incluir la versión de LukApp que deja el
árbol de trabajo. Formato recomendado:

```
tipo: v1.0.0 — resumen corto del cambio
```

Antes de enviar cambios al remoto, revisa los commits aún no publicados y
corrige los que no incluyan `vX.Y.Z`. Esta regla vive aquí para que cualquier
agente futuro —sin importar el modelo— la siga igual.

### Dónde se ve la versión

- **Ajustes → Cuenta**, al pie de la pantalla.
- **Panel de superadmin**, junto al título.
- La tarjeta de novedades que le sale al usuario cuando la versión cambia.

---

## Comandos

```bash
npm run dev      # portada + app (Vite, puerto 5173)
npm run dev:api  # el servidor de la API aparte
npm test         # vitest
npm run lint     # oxlint
npm run build    # tsc -b && vite build
```

GitHub Actions corre lo mismo en cada push a `main` y `android-nativo`
(`.github/workflows/pruebas-web.yml`), y las pruebas de Android con el APK de
depuración cuando cambia `apps/android/` (`pruebas-android.yml`). Si un
workflow sale en rojo, arréglalo antes de seguir: el servidor corre en UTC y
atrapa lo que solo falla fuera de la hora de Colombia.

## Cómo está organizado

| Carpeta | Qué hay |
|---|---|
| `src/features/lukapp/` | La app de finanzas: es el grueso del proyecto. |
| `src/features/lukapp/components/landing/` | La portada pública. |
| `src/apps-dashboard/` | Enrutado, launcher, superadmin y estadísticas. |
| `src/arranque/` | Qué se descarga y se monta al abrir cada dirección. `index.html` es la plantilla: el build saca de ella `app.html` (lo que reciben las rutas de la app) y las páginas de contenido. |
| `server.ts`, `server_lib/` | La API en Express, desplegada en Render. |
| `api/` | Funciones en el borde de Vercel: visitas, rendimiento, reportes de CSP y el respaldo de `/api/transcribir` cuando Render está dormido. |
| `public/brand/` | El arte oficial de marca, tal como lo entregó diseño. |
| `scripts/` | Utilidades; entre ellas la que deriva los iconos del logo y la que genera la imagen para compartir (`scripts/og/`). |
| `docs/` | Notas de arquitectura. |

## Convenciones de la casa

- **Todo en español**: nombres de variables, funciones, comentarios y textos.
- **Los comentarios explican el porqué**, no el qué. Si un comentario describe
  lo que la línea siguiente ya dice, sobra.
- **Los emojis son parte de la identidad juvenil de LukApp**: conservarlos en
  categorías, ajustes, espacios compartidos y mensajes con propósito; acompañarlos
  con textos claros. Los controles de acción mantienen iconos reconocibles y el
  arte oficial de marca se conserva.
- **El color significa algo**: verde entró, rojo salió. Gastarlo en decorar
  quita ese significado.
- **La marca**: el logo y el manual están en `public/brand/`. Los iconos no se
  editan a mano — salen de `python3 scripts/generar-iconos-marca.py`. La imagen
  que sale al compartir el link (`public/lukapp-og.png`) tampoco: sale de
  `node scripts/og/generar_og.mjs`, que fotografía el teléfono del hero. Si
  cambias el Inicio o el hero, regenérala y sube el `?v=` de `og:image` en
  `index.html`.
- **Luki** (la nutria) es la mascota de LukApp y la cara del asesor. Sus poses
  vienen de `public/brand/luki-*.webp` y se usan tal cual, sin redibujar. La
  «Estrella IA» se eliminó en la v11.21.3: no la vuelvas a crear.
