import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { configDefaults, defineConfig } from 'vitest/config'
import { pluginPesoInicial } from './scripts/rendimiento/pesoInicial.ts'
import { pluginNovedadActual } from './scripts/novedades/novedadActual.ts'
import { pluginPaginasSeo } from './scripts/seo/paginasSeo.ts'
import { VERSION } from './src/version.ts'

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
    rollupOptions: {
      output: {
        // Mantiene las dependencias pesadas estables entre despliegues: un
        // cambio en la interfaz no obliga a descargarlas otra vez.
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) return 'react';
          if (id.includes('node_modules/@supabase')) return 'supabase';
          if (id.includes('node_modules/framer-motion')) return 'motion';
          if (id.includes('node_modules/tesseract.js')) return 'ocr';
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
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.ts'],
    // Los worktrees de otras sesiones viven dentro del repo; sin esto vitest
    // corre también sus copias, con otra versión, y falla por ellas.
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
})
