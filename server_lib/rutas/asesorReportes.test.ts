import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

/** El 👎 de Luki: a la persona se le dice «lo recibimos», así que tiene que haber quedado guardado. */

const estado = vi.hoisted(() => ({ filas: [] as Record<string, unknown>[], error: null as unknown }));

vi.mock('../nucleo.ts', async (original) => ({
  ...(await original<typeof import('../nucleo.ts')>()),
  clienteAdmin: () => ({
    from: (tabla: string) => ({
      insert: async (fila: Record<string, unknown>) => {
        if (!estado.error) estado.filas.push({ tabla, ...fila });
        return { error: estado.error };
      },
    }),
  }),
  exigirUsuario: async (_c: unknown, token: string) => (token === 'bueno' ? { userId: 'u-1', email: 'ana@ejemplo.co' } : { status: 401, error: 'Sesión inválida' }),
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
beforeEach(() => { estado.filas.length = 0; estado.error = null; });

const reportar = (cuerpo: unknown, token?: string) => fetch(`${base}/api/asesor/reportes`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(cuerpo),
});
const reporte = { motivo: 'ofensiva', pregunta: '¿cómo voy?', respuesta: 'Vas mal' };

describe('POST /api/asesor/reportes', () => {
  it('lo deja en la Auditoría a nombre de quien reporta', async () => {
    expect((await reportar(reporte, 'bueno')).status).toBe(201);
    expect(estado.filas).toHaveLength(1);
    expect(estado.filas[0]).toMatchObject({ tabla: 'registro_eventos', tipo: 'actividad', origen: 'servidor', usuario_id: 'u-1', accion: 'Reportó una respuesta de Luki' });
    expect(estado.filas[0]!.detalle).toContain('Vas mal');
  });

  it('también sin cuenta, pero no con una sesión inválida', async () => {
    expect((await reportar(reporte)).status).toBe(201);
    expect(estado.filas[0]).toMatchObject({ usuario_id: null });
    expect((await reportar(reporte, 'malo')).status).toBe(401);
    expect(estado.filas).toHaveLength(1);
  });

  it('no dice que lo recibió si no se guardó o venía mal', async () => {
    expect((await reportar({ motivo: 'x', respuesta: 'a' }, 'bueno')).status).toBe(400);
    estado.error = { message: 'caída' };
    expect((await reportar(reporte, 'bueno')).status).toBe(500);
  });
});
