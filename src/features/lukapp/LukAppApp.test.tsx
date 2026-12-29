// @vitest-environment jsdom
/**
 * Recorre LukApp como lo haría una persona: las cinco secciones, las hojas de
 * Dinero, cada herramienta de Más, el buscador, anotar, editar un movimiento y
 * las vistas que abre la consola de desarrollo. Es la red para cambiar la
 * estructura de LukAppApp sin cambiar lo que se ve ni lo que se guarda: con
 * VOLCADO_LUKAPP=<carpeta> escribe el HTML de cada paso y el libro final, para
 * comparar dos versiones byte por byte.
 */
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MotionGlobalConfig } from 'framer-motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./data/useSesion', () => ({
  useSesion: () => ({
    estado: { modo: 'local', userId: 'usuario-local-pruebas', email: 'pruebas@localhost' },
    salir: vi.fn(),
  }),
}));

import { LukAppMain } from './LukAppApp';
import { RepositorioIndexedDB } from './data/indexeddb';
import { PANELES_AJUSTES } from './sections';
import { PASOS_BASICOS } from './components/guia/pasos';
import { rutaDePanel } from './lib/navegacionFunciones';
import { irA } from './data/useRuta';
import { VERSION } from '../../version';
import { NOVEDADES } from './novedades';
import type { Cajita } from './data/modelos';
import type { Transaction } from './types';

const cajita = (c: Partial<Cajita> & Pick<Cajita, 'id' | 'nombre' | 'tipo'>): Cajita => ({
  icon: 'wallet', metaCop: null, tasaEaPct: null, createdAt: '2026-09-01T12:00:00.000Z', archivedAt: null, ...c,
});
const tx = (t: Partial<Transaction> & Pick<Transaction, 'id' | 'kind' | 'amountCop' | 'category' | 'description' | 'occurredOn'>): Transaction => ({
  cuentaId: 'c-banco', rawTranscript: '', createdAt: `${t.occurredOn}T15:00:00.000Z`, ...t,
});

const CAJITAS: Cajita[] = [
  cajita({ id: 'c-banco', nombre: 'Bancolombia', tipo: 'cuenta', claseCuenta: 'banco' }),
  cajita({ id: 'c-efectivo', nombre: 'Efectivo', tipo: 'cuenta', claseCuenta: 'efectivo', esBajoMonto: true }),
  cajita({ id: 'c-viaje', nombre: 'Viaje a Cartagena', tipo: 'cajita', metaCop: 2_000_000 }),
  cajita({ id: 'c-visa', nombre: 'Visa Nu', tipo: 'tarjeta', limiteCreditoCop: 3_000_000, diaCorte: 15, diaPago: 30 }),
];
const TRANSACCIONES: Transaction[] = [
  tx({ id: 't1', kind: 'ingreso', amountCop: 3_500_000, category: 'salario', description: 'Salario', occurredOn: '2026-11-01' }),
  tx({ id: 't2', kind: 'gasto', amountCop: 89_900, category: 'mercado', description: 'Mercado Éxito', occurredOn: '2026-11-20' }),
  tx({ id: 't3', kind: 'gasto', amountCop: 12_000, category: 'transporte', description: 'Taxi', occurredOn: '2026-11-25', cuentaId: 'c-efectivo' }),
  tx({ id: 't4', kind: 'gasto', amountCop: 45_000, category: 'comida', description: 'Almuerzo con Ana', occurredOn: '2026-11-26', cuentaId: 'c-visa' }),
  tx({ id: 't5', kind: 'gasto', amountCop: 120_000, category: 'mercado', description: 'Mercado Carulla', occurredOn: '2026-10-18' }),
];

const SEMBRADOS = new Set([...CAJITAS, ...TRANSACCIONES].map((f) => f.id));
const DIRECTORIO = process.env.VOLCADO_LUKAPP;
let paso = 0;
// React numera los useId por posición en el árbol; un componente intermedio
// sin DOM puede correr la numeración sin cambiar nada visible.
// Las animaciones de entrada dejan opacity/transform en línea según cuánto
// tardó la vuelta: es tiempo, no contenido.
const normalizar = (html: string) => html
  .replace(/[«:]r[0-9a-z]+[»:]/g, '«id»')
  .replace(/opacity: [0-9.]+;/g, 'opacity: «anim»;')
  .replace(/transform: [^;"]+;/g, 'transform: «anim»;')
  .replace(/></g, '>\n<');
const volcar = (nombre: string) => {
  paso += 1;
  if (!DIRECTORIO) return;
  mkdirSync(DIRECTORIO, { recursive: true });
  writeFileSync(path.join(DIRECTORIO, `${String(paso).padStart(2, '0')}-${nombre}.html`), normalizar(document.body.innerHTML));
};
const vueltas = async (n: number) => {
  for (let i = 0; i < n; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};
const esperarQuieto = async () => {
  // Las vistas diferidas y la base local responden en varias vueltas del bucle;
  // un volcado con «Cargando…» compararía tiempos, no pantallas.
  await vueltas(4);
  await waitFor(() => expect(document.querySelector('[aria-label^="Cargando"], [aria-busy="true"]')).toBeNull(), { timeout: 15000 });
  await vueltas(4);
};
const ir = async (ruta: string) => {
  await act(async () => { irA(ruta); });
  await esperarQuieto();
};
const nav = (etiqueta: string) => {
  const barra = document.querySelector('nav')!;
  fireEvent.click(within(barra).getByRole('button', { name: new RegExp(`^${etiqueta}`) }));
};

beforeEach(async () => {
  MotionGlobalConfig.skipAnimations = true;
  indexedDB = new IDBFactory();
  localStorage.clear();
  localStorage.setItem('finanzas:onboarding:terminado', 'si');
  localStorage.setItem('finanzas:guia:basica', 'si');
  localStorage.setItem('finanzas:guia:secciones', JSON.stringify(['inicio', 'dinero', 'mes', 'asesor', 'ajustes', 'calendario']));
  localStorage.setItem('finanzas:novedades:version-vista', VERSION);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-27T15:00:00Z'));
  // La pose de Luki se elige al azar; aquí siempre la misma.
  vi.spyOn(Math, 'random').mockReturnValue(0.42);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })));
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  window.history.replaceState({}, '', '/app');
  await new RepositorioIndexedDB().aplicarCambios({ guardar: { cajitas: CAJITAS, transacciones: TRANSACCIONES } });
  paso = 0;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('LukApp de punta a punta', () => {
  it('le muestra la novedad de la versión actual a quien venía de otra', async () => {
    // La tarjeta lee virtual:novedad-actual (vite.config.ts), no el historial.
    localStorage.setItem('finanzas:novedades:version-vista', '0.0.1');
    render(<LukAppMain />);
    const banner = await waitFor(() => {
      const encontrado = document.querySelector('.novedad-banner');
      if (!encontrado) throw new Error('Inicio no mostró la novedad');
      return encontrado;
    }, { timeout: 4000 });
    expect(banner.textContent).toContain(`v${VERSION}`);
    expect(banner.textContent).toContain(NOVEDADES[0]!.texto);
  });

  it('con el recorrido básico abierto está en pantalla todo lo que señala', async () => {
    // El micrófono se ocultaba justo al abrir la guía que lo explicaba.
    localStorage.setItem('finanzas:guia:basica', 'no');
    render(<LukAppMain />);
    await screen.findByText('Mercado Éxito', {}, { timeout: 4000 });
    await esperarQuieto();
    for (const { ancla } of PASOS_BASICOS) {
      expect(document.querySelector(`[data-guia="${ancla}"]`), ancla).not.toBeNull();
    }
  });

  it('recorre secciones, hojas, herramientas y capas', async () => {
    render(<LukAppMain />);
    await screen.findByText('Mercado Éxito', {}, { timeout: 4000 });
    await esperarQuieto();
    volcar('inicio');
    expect(document.body.textContent).toContain('Taxi');


    for (const [etiqueta, nombre] of [['Dinero', 'dinero'], ['Mes', 'mes'], ['Asesor', 'asesor'], ['Más', 'mas']] as const) {
      nav(etiqueta);
      await esperarQuieto();
      volcar(nombre);
    }

    // Calendario, que se abre desde Mes.
    nav('Mes');
    await esperarQuieto();
    fireEvent.click(screen.getByLabelText('Abrir calendario financiero'));
    await esperarQuieto();
    volcar('calendario');

    // Las hojas de Dinero.
    nav('Dinero');
    await esperarQuieto();
    for (const [boton, nombre] of [['Agregar cuenta', 'hoja-cuentas'], ['Tarjetas de crédito', 'hoja-tarjetas'], ['🐷 Crear ahorro', 'hoja-ahorros']] as const) {
      fireEvent.click(screen.getByRole('button', { name: boton }));
      await esperarQuieto();
      volcar(nombre);
      fireEvent.click(within(screen.getByRole('dialog', { name: /Cuentas|Tarjetas|Ahorros/ })).getAllByLabelText('Cerrar')[0]);
      await esperarQuieto();
    }
    fireEvent.click(screen.getAllByText('Bancolombia')[0]);
    await esperarQuieto();
    volcar('detalle-cuenta');
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Bancolombia' })).getAllByLabelText('Cerrar')[0]);
    await esperarQuieto();

    // Cada herramienta de Más, por su ruta.
    for (const panel of PANELES_AJUSTES) {
      await ir(rutaDePanel(panel.id));
      volcar(`panel-${panel.id}`);
    }
    await ir('/app');
    volcar('inicio-de-vuelta');

    // Buscador.
    fireEvent.click(screen.getAllByLabelText('Buscar movimientos y funciones')[0]);
    await esperarQuieto();
    fireEvent.change(screen.getByPlaceholderText(/Movimiento o función/), { target: { value: 'mercado' } });
    await esperarQuieto();
    volcar('buscar-mercado');
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Buscar' })).getAllByLabelText('Cerrar')[0]);
    await esperarQuieto();

    // Detalle, analizar, editar y borrar un movimiento.
    fireEvent.click(screen.getByLabelText(/^Ver Mercado Éxito/));
    await esperarQuieto();
    volcar('detalle-movimiento');
    fireEvent.click(screen.getByRole('button', { name: 'Analizar' }));
    await esperarQuieto();
    volcar('analizar-movimiento');
    fireEvent.click(screen.getAllByLabelText('Cerrar').at(-1)!);
    await esperarQuieto();
    fireEvent.click(screen.getByLabelText(/^Ver Mercado Éxito/));
    await esperarQuieto();
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    await esperarQuieto();
    volcar('editar-movimiento');
    fireEvent.change(screen.getByDisplayValue('Mercado Éxito'), { target: { value: 'Mercado Éxito Norte' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await screen.findByText('Mercado Éxito Norte');
    await esperarQuieto();
    volcar('movimiento-editado');
    fireEvent.click(screen.getByLabelText(/^Ver Taxi/));
    await esperarQuieto();
    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }));
    // Borrar pregunta antes: un toque mal puesto no se lleva el movimiento.
    expect(screen.getByRole('group', { name: 'Confirmar borrado' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, borrar' }));
    await waitFor(() => expect(screen.queryByLabelText(/^Ver Taxi/)).toBeNull());
    await esperarQuieto();
    volcar('movimiento-borrado');

    // Anotar a mano y cerrar sin guardar.
    fireEvent.click(screen.getAllByLabelText('Anotar a mano')[0]);
    await esperarQuieto();
    volcar('anotar-a-mano');
    fireEvent.click(screen.getByLabelText('Cerrar sin guardar'));
    await esperarQuieto();

    // Las vistas de la consola de desarrollo, y guardar la captura de prueba.
    const consola = window.LukAppPruebas!;
    for (const vista of ['aviso', 'reporte', 'captura-multiple', 'premium', 'regalo', 'beneficios', 'buscar', 'captura']) {
      await act(async () => { consola.abrir(vista); });
      await esperarQuieto();
      volcar(`consola-${vista}`);
    }
    const captura = screen.getByRole('dialog', { name: 'Anotar un movimiento' });
    fireEvent.click(within(captura).getByRole('button', { name: /Desde qué cuenta/ }));
    await esperarQuieto();
    fireEvent.click(within(captura).getAllByRole('button', { name: /Bancolombia/ })[0]);
    await esperarQuieto();
    fireEvent.click(within(captura).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Anotar un movimiento' })).toBeNull());
    await esperarQuieto();
    volcar('captura-guardada');
    await act(async () => { consola.cerrar(); });
    await esperarQuieto();
    volcar('consola-cerrada');

    // El libro como quedó: ids nuevos y fechas de creación se normalizan.
    if (DIRECTORIO) {
      const libro = await new RepositorioIndexedDB().cargarTodo();
      const ordenado = Object.fromEntries(Object.entries(libro).map(([tabla, filas]) => [tabla,
        (filas as Array<Record<string, unknown>>)
          .map((f) => ({ ...f, id: SEMBRADOS.has(String(f.id)) ? f.id : 'nuevo' }))
          .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))]));
      writeFileSync(path.join(DIRECTORIO, 'libro-final.json'), JSON.stringify(ordenado, null, 1));
    }
  }, 120_000);
});
