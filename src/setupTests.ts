import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// `waitFor` y `findBy*` se rinden al segundo. En una máquina ocupada —o en el
// servidor de GitHub— una pantalla grande tarda más que eso en pintar y la
// prueba fallaba sin que nada estuviera roto. Subir el límite no alarga las que
// pasan: siguen apenas se cumple la condición.
configure({ asyncUtilTimeout: 8_000 });

// jsdom ships no matchMedia at all, so any component that asks about a
// breakpoint throws on render. Reports "does not match" — jsdom's viewport is
// 1024x768 but it has no CSS layout to query, and every current caller uses this
// to detect the DESKTOP breakpoint, where "no" is the safe default: mobile
// affordances stay mounted rather than vanishing with no replacement.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

afterEach(() => {
  cleanup();
});
