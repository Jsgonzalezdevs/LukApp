import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { type ArchivoDelBundle, calcularPesoInicial } from './pesoInicial';

const chunk = (fileName: string, code: string, extra: Partial<ArchivoDelBundle> = {}): ArchivoDelBundle => ({
  type: 'chunk', fileName, code, imports: [], ...extra,
});

describe('calcularPesoInicial', () => {
  const bundle: Record<string, ArchivoDelBundle> = {
    'assets/index.js': chunk('assets/index.js', 'import "./react.js";'.repeat(50), {
      isEntry: true,
      imports: ['assets/react.js', 'assets/motion.js'],
      viteMetadata: { importedCss: new Set(['assets/index.css']) },
    }),
    'assets/react.js': chunk('assets/react.js', 'react();'.repeat(400)),
    // motion importa react otra vez: el recorrido no debe contarlo dos veces.
    'assets/motion.js': chunk('assets/motion.js', 'motion();'.repeat(300), { imports: ['assets/react.js'] }),
    'assets/DineroView.js': chunk('assets/DineroView.js', 'dinero();'.repeat(200), { imports: ['assets/react.js'] }),
    'assets/index.css': { type: 'asset', fileName: 'assets/index.css', source: 'body{color:red}'.repeat(100) },
    'index.html': { type: 'asset', fileName: 'index.html', source: '<!doctype html><div id=root></div>' },
  };

  it('cuenta la entrada y sus importaciones estáticas, y deja aparte lo diferido', () => {
    const peso = calcularPesoInicial(bundle, '12.3.0', new Date('2026-12-06T12:00:00Z'));
    expect(peso.version).toBe('12.3.0');
    expect(peso.generadoEn).toBe('2026-12-06T12:00:00.000Z');
    expect(peso.jsInicial.archivos.map((a) => a.archivo).sort()).toEqual(['assets/index.js', 'assets/motion.js', 'assets/react.js']);
    expect(peso.jsInicial.bytes).toBe(20 * 50 + 8 * 400 + 9 * 300);
    expect(peso.jsInicial.gzip).toBe(peso.jsInicial.archivos.reduce((t, a) => t + a.gzip, 0));
    expect(peso.jsInicial.brotli).toBeLessThan(peso.jsInicial.bytes);
    expect(peso.cssInicial.archivos.map((a) => a.archivo)).toEqual(['assets/index.css']);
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
