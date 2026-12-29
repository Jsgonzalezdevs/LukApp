// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VERSION_ETIQUETA } from '../../../version';
import { AjustesView } from './AjustesView';

afterEach(cleanup);

it('la versión es lo último del menú', () => {
  const nada = vi.fn();
  const { container } = render(
    <AjustesView
      onAbrir={nada} cuenta={{ email: 'ana@correo.co', onSalir: nada }}
      mostrarAhorro onMostrarAhorro={nada}
      mostrarEfectivoSeparado={false} onMostrarEfectivoSeparado={nada}
      mostrarDecisiones onMostrarDecisiones={nada}
      mostrarProximosPagos onMostrarProximosPagos={nada}
    />,
  );
  expect(container.textContent?.endsWith(`LukApp ${VERSION_ETIQUETA}`)).toBe(true);
});
