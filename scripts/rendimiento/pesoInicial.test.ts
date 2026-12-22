import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { calcularPesoInicial } from './pesoInicial';
import type { ArchivoDelBundle } from './grafo';

const chunk = (fileName: string, code: string, extra: Partial<ArchivoDelBundle> = {}): ArchivoDelBundle => ({
  type: 'chunk', fileName, code, imports: [], ...extra,
});
const deModulo = (fileName: string, modulo: string, code: string, imports: string[] = []) =>
  chunk(fileName, code, { facadeModuleId: `/repo/${modulo}`, imports });

describe('calcularPesoInicial', () => {
  const bundle: Record<string, ArchivoDelBundle> = {
    'assets/index.js': chunk('assets/index.js', 'entrada();'.repeat(50), { isEntry: true }),
    'assets/montar.js': {
      ...deModulo('assets/montar.js', 'src/arranque/montar.tsx', 'montar();'.repeat(100), ['assets/react.js', 'assets/motion.js']),
      viteMetadata: { importedCss: new Set(['assets/montar.css']) },
    },
    'assets/react.js': chunk('assets/react.js', 'react();'.repeat(400)),
    // motion importa react otra vez: el recorrido no debe contarlo dos veces.
    'assets/motion.js': chunk('assets/motion.js', 'motion();'.repeat(300), { imports: ['assets/react.js'] }),
    'assets/portada.js': deModulo('assets/portada.js', 'src/arranque/PaginaPortada.tsx', 'portada();'.repeat(80)),
    'assets/app.js': deModulo('assets/app.js', 'src/apps-dashboard/AppsRoot.tsx', 'app();'.repeat(90)),
    'assets/panel.js': deModulo('assets/panel.js', 'src/features/lukapp/LukAppApp.tsx', 'panel();'.repeat(500)),
    'assets/DineroView.js': chunk('assets/DineroView.js', 'dinero();'.repeat(200), { imports: ['assets/react.js'] }),
    'assets/montar.css': { type: 'asset', fileName: 'assets/montar.css', source: 'body{color:red}'.repeat(100) },
    'index.html': { type: 'asset', fileName: 'index.html', source: '<!doctype html><div id=root></div>' },
  };
  const nombres = (grupo: { archivos: { archivo: string }[] }) => grupo.archivos.map((a) => a.archivo).sort();

  it('cuenta lo que baja cada pantalla para abrir, y deja aparte lo diferido', () => {
    const peso = calcularPesoInicial(bundle, '12.3.0', new Date('2026-12-06T12:00:00Z'));
    expect(peso.version).toBe('12.3.0');
    expect(peso.generadoEn).toBe('2026-12-06T12:00:00.000Z');
    expect(nombres(peso.jsInicial)).toEqual(['assets/index.js', 'assets/montar.js', 'assets/motion.js', 'assets/portada.js', 'assets/react.js']);
    expect(nombres(peso.jsPanel)).toEqual(['assets/app.js', 'assets/index.js', 'assets/montar.js', 'assets/motion.js', 'assets/panel.js', 'assets/react.js']);
    expect(peso.jsInicial.bytes).toBe(10 * 50 + 9 * 100 + 8 * 400 + 9 * 300 + 10 * 80);
    expect(peso.jsInicial.gzip).toBe(peso.jsInicial.archivos.reduce((t, a) => t + a.gzip, 0));
    expect(peso.jsInicial.brotli).toBeLessThan(peso.jsInicial.bytes);
    expect(nombres(peso.cssInicial)).toEqual(['assets/montar.css']);
    expect(peso.html?.bytes).toBe(34);
    expect(peso.jsDiferido).toEqual({
      archivos: 1,
      bytes: 9 * 200,
      gzip: gzipSync(Buffer.from('dinero();'.repeat(200)), { level: 9 }).byteLength,
    });
  });

  it('ordena los archivos iniciales del más pesado al más liviano', () => {
    const { jsInicial } = calcularPesoInicial(bundle, '12.3.0');
    const brotli = jsInicial.archivos.map((a) => a.brotli);
    expect(brotli).toEqual([...brotli].sort((a, b) => b - a));
  });
});
