import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

/** Lo que de verdad recibe el modelo, incluso cuando los documentos de referencia aprietan el espacio. */

const estado = vi.hoisted(() => ({ pedido: null as null | { systemPrompt: string }, documentos: '', filtros: [] as string[] }));

const hoy = new Date();
const mes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit' }).format(hoy).slice(0, 7);
const tx = (id: number, fecha: string, monto: number, descripcion: string) =>
  ({ id: String(id), kind: 'gasto', amount_cop: monto, occurred_on: fecha, category: 'comida', description: descripcion, cuenta_id: 'c1' });
const TABLAS: Record<string, unknown[]> = {
  transacciones: [tx(1, `${mes}-01`, 41_000, 'Rappi'), ...Array.from({ length: 400 }, (_, i) => tx(i + 2, '2024-03-03', 1_000 + i, `Compra vieja ${i}`)), tx(999, '2024-03-04', 9_000, 'Rappi')],
  cajitas: [{ id: 'c1', nombre: 'Nequi', tipo: 'cuenta' }],
  presupuestos: [{ categoria: 'comida', monto_cop: 777_000 }],
};

vi.mock('../nucleo.ts', async (original) => ({
  ...(await original<typeof import('../nucleo.ts')>()),
  clienteAdmin: () => ({
    from: (tabla: string) => {
      const filas = TABLAS[tabla] ?? [];
      const consulta = {
        select: () => consulta,
        eq: (columna: string, valor: string) => { estado.filtros.push(`${tabla}.${columna}=${valor}`); return consulta; },
        order: () => consulta,
        range: async (desde: number, hasta: number) => ({ data: filas.slice(desde, hasta + 1), error: null, count: filas.length }),
      };
      return consulta;
    },
  }),
  exigirUsuario: async () => ({ userId: 'u-1', email: 'ana@ejemplo.co' }),
}));
vi.mock('../planes.ts', async (original) => ({
  ...(await original<typeof import('../planes.ts')>()),
  consumirCupo: async () => ({ permitido: true }),
  devolverCupo: async () => undefined,
}));
vi.mock('../telemetriaIA.ts', async (original) => ({ ...(await original<typeof import('../telemetriaIA.ts')>()), registrarUsoIA: async () => undefined }));
vi.mock('../contextoDocumentalIA.ts', () => ({ buscarContextoDocumentalIA: async () => [], envolverContextoDocumentalIA: () => estado.documentos }));
vi.mock('../consultaIA.ts', () => ({
  consultarModeloIA: async (pedido: { systemPrompt: string }) => {
    estado.pedido = pedido;
    return { texto: '{"texto":"Listo","bloques":[],"seguimientos":[]}', proveedor: 'x', modelo: 'x', fallos: [], usoTokens: null, cuotaProveedor: null };
  },
}));

let servidor: Server;
let base = '';
beforeAll(async () => {
  const { rutasAsesor } = await import('./asesor.ts');
  const app = express();
  app.use(express.json());
  app.use(rutasAsesor);
  servidor = app.listen(0);
  await new Promise((listo) => servidor.once('listening', listo));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((listo) => servidor.close(() => listo())));

const preguntar = async (prompt: string, history: unknown[] = []) => {
  const respuesta = await fetch(`${base}/api/asesor-ia`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer bueno' },
    body: JSON.stringify({ prompt, history }),
  });
  expect(respuesta.status).toBe(200);
  return estado.pedido!.systemPrompt;
};

describe('POST /api/asesor-ia', () => {
  it.each([['sin documentos', ''], ['con documentos largos', 'Norma. '.repeat(1_500)]])('%s, manda la cifra exacta y lo esencial', async (_, documentos) => {
    estado.documentos = documentos;
    const sistema = await preguntar('¿Por qué gasté tanto en Rappi este mes?');
    expect(sistema).toContain('"que":"gastos en Rappi"');
    expect(sistema).toContain('"totalCop":41000');
    expect(sistema).toContain('"todoSuHistorial":{"totalCop":50000,"cantidad":2}');
    expect(sistema).toContain('"saldosHoy"');
    expect(sistema).toContain('777000');
    expect(sistema).toContain(`"gastosPorCategoriaDelMes":{"mes":"${mes}"`);
    expect(estado.filtros).toContain('transacciones.user_id=u-1');
  });

  it('entiende el seguimiento con el historial de cualquiera de las dos apps', async () => {
    estado.documentos = '';
    for (const history of [[{ role: 'user', text: '¿Cuánto llevo en Rappi?' }, { role: 'bot', text: 'Llevas…' }], [{ role: 'user', content: '¿Cuánto llevo en Rappi?' }]]) {
      expect(await preguntar('¿y en marzo de 2024?', history)).toContain('"totalCop":9000');
    }
  });

  it('no agrega cifras a un saludo', async () => {
    expect(await preguntar('hola')).not.toContain('CIFRAS EXACTAS');
  });
});
