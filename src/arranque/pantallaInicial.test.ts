import { describe, expect, it } from 'vitest';
import { pantallaInicial } from './pantallaInicial';

const navegador = { dominioApp: false, instalada: false };

describe('pantallaInicial', () => {
  it('abre la portada solo en la raíz pública', () => {
    expect(pantallaInicial('/', navegador)).toBe('portada');
    expect(pantallaInicial('/finanzas/', navegador)).toBe('portada');
    expect(pantallaInicial('/', { ...navegador, dominioApp: true })).toBe('app');
    expect(pantallaInicial('/', { ...navegador, instalada: true })).toBe('app');
  });

  it('separa las páginas de contenido, que ya traen su texto en el HTML', () => {
    for (const ruta of ['/blog', '/blog/', '/blog/calcular-4x1000', '/precios', '/funciones', '/comparar-apps-de-finanzas/']) {
      expect(pantallaInicial(ruta, navegador)).toBe('contenido');
    }
    // El dominio corto también enlaza el blog: sigue siendo contenido.
    expect(pantallaInicial('/blog', { ...navegador, dominioApp: true })).toBe('contenido');
  });

  it('da a las páginas legales su propia pantalla, sin cargar la app', () => {
    expect(pantallaInicial('/legal', navegador)).toBe('legal');
    expect(pantallaInicial('/terminos', { ...navegador, dominioApp: true })).toBe('legal');
    expect(pantallaInicial('/eliminar-datos', navegador)).toBe('eliminar-datos');
  });

  it('manda todo lo demás a la app', () => {
    for (const ruta of ['/app', '/entrar', '/registro', '/dinero/extractos', '/superadmin', '/finanzas/app', '/pago/confirmado', '/blogs']) {
      expect(pantallaInicial(ruta, navegador)).toBe('app');
    }
  });
});
