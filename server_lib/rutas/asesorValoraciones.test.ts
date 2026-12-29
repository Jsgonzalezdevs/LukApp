import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { resumirValoraciones } from '../valoraciones';
import type { ClienteAdmin } from '../nucleo';

type Fila = Record<string, unknown>;
const estado = vi.hoisted(() => ({ mensajes: [] as Record<string, unknown>[], eventos: [] as Record<string, unknown>[], error: null as unknown }));

/** Un Supabase de mentira que aplica los filtros de verdad: aquí lo que importa es de quién es cada fila. */
const falso = vi.hoisted(() => () => ({
  from: (tabla: string) => {
    const filas = tabla === 'ia_mensajes' ? estado.mensajes : estado.eventos;
    const filtros: ((f: Record<string, unknown>) => boolean)[] = [];
    let cambio: Record<string, unknown> | null = null;
    const consulta = {
      select: () => consulta,
      update: (c: Record<string, unknown>) => { cambio = c; return consulta; },
      insert: async (fila: Record<string, unknown>) => { filas.push(fila); return { error: null }; },
      eq: (columna: string, valor: unknown) => { filtros.push((f) => f[columna] === valor); return consulta; },
      gte: (columna: string, valor: string) => { filtros.push((f) => typeof f[columna] === 'string' && (f[columna] as string) >= valor); return consulta; },
      then: (listo: (r: unknown) => unknown) => {
        if (estado.error) return Promise.resolve({ data: null, count: null, error: estado.error }).then(listo);
        const halladas = filas.filter((f) => filtros.every((pasa) => pasa(f)));
        if (cambio) halladas.forEach((f) => Object.assign(f, cambio));
        return Promise.resolve({ data: halladas, count: halladas.length, error: null }).then(listo);
      },
    };
    return consulta;
  },
}));

vi.mock('../nucleo.ts', async (original) => ({
  ...(await original<typeof import('../nucleo.ts')>()),
  clienteAdmin: falso,
  rateLimiter: () => (_req: unknown, _res: unknown, sigue: () => void) => sigue(),
  exigirUsuario: async (_c: unknown, token: string) => (token.startsWith('u-') ? { userId: token, email: 'a@ejemplo.co' } : { status: 401, error: 'Sesión inválida' }),
}));

const MIO = '11111111-1111-4111-8111-111111111111';
const AJENO = '22222222-2222-4222-8222-222222222222';
const PREGUNTA = '33333333-3333-4333-8333-333333333333';
const fila = (id: string): Fila => estado.mensajes.find((m) => m.id === id)!;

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
beforeEach(() => {
  estado.error = null;
  estado.eventos.length = 0;
  estado.mensajes.splice(0, Infinity,
    { id: MIO, usuario_id: 'u-1', rol: 'assistant', util: null, motivo_valoracion: null, valorado_en: null },
    { id: AJENO, usuario_id: 'u-2', rol: 'assistant', util: null, motivo_valoracion: null, valorado_en: null },
    { id: PREGUNTA, usuario_id: 'u-1', rol: 'user', util: null, motivo_valoracion: null, valorado_en: null });
});

const mandar = async (ruta: string, cuerpo: unknown, token: string | null = 'u-1') => (await fetch(`${base}${ruta}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(cuerpo),
})).status;
const valorar = (id: string, util: unknown, token?: string | null) => mandar(`/api/asesor/mensajes/${id}/valoracion`, { util }, token);

describe('valorar una respuesta', () => {
  it('la guarda, deja cambiarla y quitarla', async () => {
    expect(await valorar(MIO, true)).toBe(200);
    expect(fila(MIO)).toMatchObject({ util: true, motivo_valoracion: null, valorado_en: expect.any(String) });
    expect(await valorar(MIO, false)).toBe(200);
    expect(fila(MIO).util).toBe(false);
    expect(await valorar(MIO, null)).toBe(200);
    expect(fila(MIO)).toMatchObject({ util: null, valorado_en: null });
  });

  it('no toca respuestas de otra persona ni las preguntas propias', async () => {
    expect(await valorar(AJENO, true)).toBe(404);
    expect(fila(AJENO).util).toBeNull();
    expect(await valorar(PREGUNTA, true)).toBe(404);
  });

  it('rechaza lo que venga mal y avisa si no quedó', async () => {
    expect(await valorar(MIO, 'si')).toBe(400);
    expect(await valorar(MIO, undefined)).toBe(400);
    expect(await valorar('no-es-un-id', true)).toBe(400);
    expect(await valorar(MIO, true, null)).toBe(401);
    expect(await valorar(MIO, true, 'malo')).toBe(401);
    estado.error = { message: 'caída' };
    expect(await valorar(MIO, true)).toBe(500);
  });

  it('el reporte anota el motivo en el mensaje, y pasar a 👍 lo borra', async () => {
    expect(await mandar('/api/asesor/reportes', { motivo: 'cifras', respuesta: 'x', mensajeId: MIO })).toBe(201);
    expect(estado.eventos).toHaveLength(1);
    expect(fila(MIO)).toMatchObject({ util: false, motivo_valoracion: 'cifras' });
    await valorar(MIO, true);
    expect(fila(MIO).motivo_valoracion).toBeNull();
  });

  it('el reporte no marca respuestas ajenas, y sirve sin cuenta y desde apps viejas', async () => {
    expect(await mandar('/api/asesor/reportes', { motivo: 'cifras', respuesta: 'x', mensajeId: AJENO })).toBe(201);
    expect(fila(AJENO).util).toBeNull();
    expect(await mandar('/api/asesor/reportes', { motivo: 'cifras', respuesta: 'x', mensajeId: MIO }, null)).toBe(201);
    expect(await mandar('/api/asesor/reportes', { motivo: 'cifras', respuesta: 'x' })).toBe(201);
    expect(fila(MIO).util).toBeNull();
  });
});

describe('resumirValoraciones', () => {
  it('cuenta solo los últimos 30 días y ordena los motivos', async () => {
    const v = (dia: string, util: boolean, motivo: string | null = null): Fila => ({ util, motivo_valoracion: motivo, valorado_en: `2026-${dia}T12:00:00.000Z` });
    estado.mensajes.splice(0, Infinity, v('12-28', true), v('12-20', true), v('12-10', false, 'otro'), v('12-11', false, 'cifras'), v('12-12', false, 'cifras'), v('12-13', false), v('10-01', true));
    expect(await resumirValoraciones(falso() as unknown as ClienteAdmin, new Date('2026-12-29T12:00:00Z'))).toEqual({
      dias: 30, utiles: 2, noUtiles: 4,
      motivos: [{ clave: 'cifras', etiqueta: '🔢 Cifras equivocadas', veces: 2 }, { clave: 'otro', etiqueta: '💬 Otra cosa', veces: 1 }],
    });
  });
});
