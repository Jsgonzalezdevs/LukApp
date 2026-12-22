import { existsSync, readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MascotaLuki } from './MascotaLuki';

describe('luki-nutria-saludo-transparente.png', () => {
  const ruta = 'public/brand/luki-nutria-saludo-transparente.png';

  it('conserva el PNG aprobado, de donde sale la copia que se muestra', () => {
    expect(existsSync(ruta)).toBe(true);
    expect(readFileSync(ruta).subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
  });
});

describe('MascotaLuki', () => {
  it('muestra el dibujo original sin reconstruirlo como SVG ni convertirlo en un control', () => {
    render(<MascotaLuki />);

    const luki = screen.getByRole('img', { name: /Luki, la mascota de LukApp, saludando/i });
    // La copia en WebP que saca scripts/optimizar-imagenes.mjs del PNG aprobado.
    expect(luki).toHaveAttribute('src', '/brand/luki-nutria-saludo-transparente.webp');
    expect(existsSync('public/brand/luki-nutria-saludo-transparente.webp')).toBe(true);
    expect(luki).toHaveAttribute('width', '420');
    expect(luki).toHaveAttribute('height', '691');
    expect(document.querySelector('.luki-mascota svg, .luki-mascota button')).not.toBeInTheDocument();
  });

  it('prioriza la imagen que se ve al entrar a una vista', () => {
    render(<MascotaLuki prioridad="alta" />);

    const luki = screen.getByRole('img', { name: /Luki, la mascota de LukApp, saludando/i });
    expect(luki).toHaveAttribute('loading', 'eager');
    expect(luki).toHaveAttribute('decoding', 'sync');
    expect(luki).toHaveAttribute('fetchpriority', 'high');
  });
});
