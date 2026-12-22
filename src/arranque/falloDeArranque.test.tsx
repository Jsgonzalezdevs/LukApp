import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { avisarFalloDeArranque } from './falloDeArranque';

describe('avisarFalloDeArranque', () => {
  beforeEach(() => { document.body.innerHTML = '<div id="root"><p>lo que ya se veía</p></div>'; });
  afterEach(() => { document.documentElement.classList.remove('es-app'); });

  it('en la app cambia la espera por un aviso con salida', () => {
    document.documentElement.classList.add('es-app');
    avisarFalloDeArranque();
    expect(document.querySelector('[role="alert"]')).toHaveTextContent('No pudimos abrir LukApp');
    expect(document.querySelector('button')).toHaveTextContent('Volver a intentar');
    expect(document.body).not.toHaveTextContent('lo que ya se veía');
  });

  it('deja quietas las páginas públicas, que se leen sin JavaScript', () => {
    avisarFalloDeArranque();
    expect(document.body).toHaveTextContent('lo que ya se veía');
  });
});
