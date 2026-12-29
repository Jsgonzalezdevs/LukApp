import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

/**
 * Borrar la cuenta promete borrar todos los datos. Lo que no cae en cascada con
 * la cuenta se quita a mano; aquí se comprueba que de verdad se quite y que el
 * borrado quede anotado en la auditoría.
 */

const estado = vi.hoisted(() => ({ cliente: null as unknown }));

vi.mock('../nucleo.ts', async (original) => ({
  ...(await original<typeof import('../nucleo.ts')>()),
  clienteAdmin: () => estado.cliente,
  exigirUsuario: async () => ({ userId: 'u-1', email: 'ana@ejemplo.co' }),
  contextoDe: async () => ({ objetivoRol: 'usuario', totalAdmins: 1 }),
}));

const pasos: string[] = [];
const auditados: Record<string, unknown>[] = [];
const clienteDePrueba = {
  from: (tabla: string) => ({
    delete: () => {
      const filtros: string[] = [];
      const consulta = {
        eq: (c: string, v: unknown) => { filtros.push(`${c}=${String(v)}`); return consulta; },
        then: (listo: (r: { error: null }) => void) => { pasos.push(`borra ${tabla} ${filtros.join(' ')}`); listo({ error: null }); },
      };
      return consulta;
    },
    update: (cambios: Record<string, unknown>) => ({ eq: async (c: string, v: unknown) => { pasos.push(`edita ${tabla} ${JSON.stringify(cambios)} ${c}=${String(v)}`); return { error: null }; } }),
    insert: async (fila: Record<string, unknown>) => { auditados.push(fila); return { error: null }; },
  }),
  auth: { admin: { deleteUser: async (id: string) => { pasos.push(`borra cuenta ${id}`); return { error: null }; } } },
};

let servidor: Server;
let base = '';

beforeAll(async () => {
  const { rutasCuenta } = await import('./cuenta.ts');
  const app = express();
  app.use(express.json());
  app.use(rutasCuenta);
  servidor = app.listen(0);
  await new Promise((listo) => servidor.once('listening', listo));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((listo) => servidor.close(() => listo())));

beforeEach(() => { estado.cliente = clienteDePrueba; pasos.length = 0; auditados.length = 0; });

describe('POST /api/mi-cuenta/eliminar', () => {
  it('quita lo que no cae en cascada antes de borrar la cuenta y lo anota', async () => {
    const respuesta = await fetch(`${base}/api/mi-cuenta/eliminar`, { method: 'POST', headers: { authorization: 'Bearer t' } });
    expect(respuesta.status).toBe(200);
    expect(pasos).toEqual([
      'borra telemetria_ia usuario_id=u-1',
      'borra registro_eventos usuario_id=u-1 ruta=/api/asesor/reportes',
      'edita registro_eventos {"usuario_email":null} usuario_id=u-1',
      'borra cuenta u-1',
    ]);
    expect(auditados).toHaveLength(1);
    // Con el id de una cuenta borrada en actor_id, la base rechazaba la fila.
    expect(auditados[0]).toMatchObject({ actor_id: null, actor_email: 'ana@ejemplo.co', objetivo: 'u-1' });
  });
});
