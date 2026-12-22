import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { configDefaults, defineConfig } from 'vitest/config'
import { pluginArranque } from './scripts/rendimiento/arranque.ts'
import { pluginPesoInicial } from './scripts/rendimiento/pesoInicial.ts'
import { pluginNovedadActual } from './scripts/novedades/novedadActual.ts'
import { pluginPaginasSeo } from './scripts/seo/paginasSeo.ts'
import { VERSION } from './src/version.ts'

// Los worktrees de otras sesiones viven dentro del repo; sin esto vitest corre
// también sus copias, con otra versión, y falla por ellas.
const FUERA_DE_LAS_PRUEBAS = [...configDefaults.exclude, '.claude/**']

// Pruebas `.ts` que sí necesitan `window`, `document` o `localStorage`. Si una
// nueva falla con «window is not defined», se agrega aquí o se llama `.test.tsx`.
const LOGICA_CON_NAVEGADOR = [
  'scripts/seo/paginasSeo.test.ts',
  'src/lib/medirRendimiento.test.ts',
  'src/features/lukapp/analista/leerImportacion.test.ts',
  'src/features/lukapp/data/cargaInicial.test.ts',
  'src/features/lukapp/data/useAlmacen.test.ts',
  'src/features/lukapp/data/usePreferencias.test.ts',
  'src/features/lukapp/data/useSesion.test.ts',
  'src/features/lukapp/data/useSincronizacion.test.ts',
  'src/features/lukapp/dev/consolaVistas.test.ts',
  'src/features/lukapp/lib/notificacionesPush.test.ts',
  'src/features/lukapp/lib/recordatorioRacha.test.ts',
]

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Deja en dist/rendimiento-build.json cuánto pesa el JS inicial de esta
    // versión, para que el superadmin lo muestre sin tener que adivinarlo.
    pluginPesoInicial(VERSION),
    // La app solo muestra la novedad de arriba: este plugin se la entrega sola,
    // sin el historial completo de versiones.
    pluginNovedadActual(fileURLToPath(new URL('./src/features/lukapp/novedades.ts', import.meta.url))),
    // La lista de archivos que cada pantalla pide de una vez, y app.html para
    // las rutas de la app. Va antes de las páginas públicas, que la leen.
    pluginArranque(),
    // Cada ruta del blog sale como HTML propio, con su texto y metadatos, para
    // que buscadores y rastreadores de IA lo lean sin ejecutar JavaScript.
    // También genera sitemap.xml y llms.txt.
    pluginPaginasSeo(),
  ],
  build: {
    sourcemap: false,
    minify: 'esbuild',
    target: 'es2020',
    cssMinify: true,
    rolldownOptions: {
      output: {
        // Mantiene las dependencias pesadas estables entre despliegues: un
        // cambio en la interfaz no obliga a descargarlas otra vez.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 2 },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 2 },
            { name: 'motion', test: /node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/, priority: 2 },
            { name: 'ocr', test: /node_modules[\\/]tesseract\.js[\\/]/, priority: 2 },
            // Cada ícono que usan dos pantallas salía en su propio archivo de
            // 0,2 KB: abrir la app eran 25 peticiones solo de íconos.
            { name: 'iconos', test: /node_modules[\\/]lucide-react[\\/]/, minShareCount: 2, priority: 1 },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  test: {
    // Las pruebas van en dos grupos porque arrancar un navegador simulado por
    // archivo era casi todo lo que tardaba la suite, y tres de cada cuatro
    // archivos son lógica pura que nunca toca el DOM.
    projects: [
      {
        extends: true,
        test: {
          name: 'logica',
          environment: 'node',
          include: ['**/*.test.ts'],
          exclude: [...FUERA_DE_LAS_PRUEBAS, ...LOGICA_CON_NAVEGADOR],
        },
      },
      {
        extends: true,
        test: {
          name: 'pantallas',
          environment: 'jsdom',
          setupFiles: ['./src/setupTests.ts'],
          // Por encima del límite de `waitFor` de setupTests.ts, para que una
          // espera agotada diga qué faltó en vez de «test timed out».
          testTimeout: 20_000,
          include: ['**/*.test.tsx', ...LOGICA_CON_NAVEGADOR],
          exclude: FUERA_DE_LAS_PRUEBAS,
        },
      },
    ],
  },
})
