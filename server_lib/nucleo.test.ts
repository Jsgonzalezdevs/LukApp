import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { rateLimiter } from './nucleo.ts';

let cerrar: (() => void) | null = null;
afterEach(() => {
  cerrar?.();
  cerrar = null;
});

/** Un servidor como el de Render: detrás de un proxy que añade la IP real al final. */
const levantar = async (limite: number) => {
  const app = express();
  app.set('trust proxy', 1);
  app.use(rateLimiter(limite, 60_000));
  app.get('/', (_req, res) => {
    res.json({ ok: true });
  });
  const servidor = app.listen(0);
  await new Promise((listo) => servidor.once('listening', listo));
  cerrar = () => servidor.close();
  const { port } = servidor.address() as AddressInfo;
  return (ipQueAnadeElProxy: string, ipInventada?: string) =>
    fetch(`http://127.0.0.1:${port}/`, {
      headers: { 'X-Forwarded-For': ipInventada ? `${ipInventada}, ${ipQueAnadeElProxy}` : ipQueAnadeElProxy },
    }).then((respuesta) => respuesta.status);
};

describe('rateLimiter detrás del proxy', () => {
  it('cada visitante tiene su propio contador', async () => {
    const pedir = await levantar(2);
    expect([await pedir('190.1.1.1'), await pedir('190.1.1.1'), await pedir('190.1.1.1')]).toEqual([200, 200, 429]);
    // Otra persona no hereda el límite de la primera.
    expect(await pedir('181.2.2.2')).toBe(200);
  });

  it('una IP inventada en la cabecera no sirve para saltarse el límite', async () => {
    const pedir = await levantar(1);
    expect(await pedir('190.1.1.1', '10.0.0.1')).toBe(200);
    expect(await pedir('190.1.1.1', '10.0.0.2')).toBe(429);
  });
});
