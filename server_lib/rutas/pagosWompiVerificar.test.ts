import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

/**
 * Al volver del checkout, el servidor le pregunta a Wompi por la transacción
 * y activa Premium sin esperar el webhook. Se prueba que solo lo haga con una
 * transacción aprobada, de una intención de la misma cuenta y con el mismo
 * monto, y que el navegador no pueda decidir nada más que el id.
 */

type Fila = Record<string, unknown>;

const estado = vi.hoisted(() => ({
  cliente: null as unknown,
  usuario: 'usuario-a',
  premium: false,
  rpc: [] as Array<{ nombre: string; args: Fila }>,
  actualizaciones: [] as Fila[],
}));

vi.mock('../nucleo.ts', async (original) => ({
  ...(await original<typeof import('../nucleo.ts')>()),
  clienteAdmin: () => estado.cliente,
  exigirUsuario: async (_cliente: unknown, token: string) =>
    token === 'valido' ? { userId: estado.usuario, email: 'persona@example.com' } : { status: 401, error: 'Sesión inválida.' },
}));

vi.mock('../planes.ts', async (original) => ({
  ...(await original<typeof import('../planes.ts')>()),
  configuracionWompiLista: () => ({ ambiente: 'prod', llavePublica: 'pub_prod_x', secretoIntegridad: 'x', secretoEventos: 'x', urlRedireccion: 'https://x' }),
  estadoPlanDe: async () => (estado.premium
    ? { codigo: 'premium', beneficios: [], suscripcion: { ciclo: 'mensual', venceEn: '2027-01-11T00:00:00.000Z' } }
    : { codigo: 'normal', beneficios: [], suscripcion: null }),
}));

const { rutasPagos } = await import('./pagos.ts');

const intentoBase = (): Fila => ({
  id: 7,
  referencia: 'LUKM-ABCDEF0123456789',
  user_id: 'usuario-a',
  ciclo: 'mensual',
  monto_cop: 9900,
  moneda: 'COP',
  ambiente: 'prod',
  estado: 'pendiente',
  checkout_vence_en: '2026-12-11T20:30:00.000Z',
  wompi_transaccion_id: null,
});

const crearCliente = (intento: Fila | null) => ({
  from: () => {
    const consulta = {
      select: () => consulta,
      eq: () => consulta,
      maybeSingle: async () => ({ data: intento, error: null }),
      update: (cambios: Fila) => ({
        eq: async () => { estado.actualizaciones.push(cambios); return { error: null }; },
      }),
    };
    return consulta;
  },
  rpc: async (nombre: string, args: Fila) => {
    estado.rpc.push({ nombre, args });
    estado.premium = true;
    return { data: { id: 55 }, error: null };
  },
});

const transaccionWompi = (cambios: Fila = {}) => ({
  id: '1442978-1797019376-74993',
  reference: 'LUKM-ABCDEF0123456789',
  amount_in_cents: 990000,
  currency: 'COP',
  status: 'APPROVED',
  ...cambios,
});

let servidor: Server;
let base = '';
const fetchReal = globalThis.fetch;
let respuestaWompi: { status: number; cuerpo: unknown } = { status: 200, cuerpo: {} };
const llamadasWompi: string[] = [];

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(rutasPagos);
  servidor = app.listen(0);
  await new Promise((listo) => servidor.once('listening', listo));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  vi.stubGlobal('fetch', async (url: string | URL, opciones?: RequestInit) => {
    const texto = String(url);
    if (texto.startsWith('https://production.wompi.co/')) {
      llamadasWompi.push(texto);
      return new Response(JSON.stringify(respuestaWompi.cuerpo), { status: respuestaWompi.status });
    }
    return fetchReal(url, opciones);
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
  servidor.close();
});

beforeEach(() => {
  estado.usuario = 'usuario-a';
  estado.premium = false;
  estado.rpc = [];
  estado.actualizaciones = [];
  llamadasWompi.length = 0;
  estado.cliente = crearCliente(intentoBase());
  respuestaWompi = { status: 200, cuerpo: { data: transaccionWompi() } };
});

const verificar = async (cuerpo: unknown, token = 'valido') => {
  const respuesta = await fetchReal(`${base}/api/pagos/wompi/verificar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  return { status: respuesta.status, cuerpo: await respuesta.json() as Fila };
};

describe('POST /api/pagos/wompi/verificar', () => {
  it('activa Premium en cuanto Wompi dice que la transacción está aprobada', async () => {
    const { status, cuerpo } = await verificar({ transaccionId: '1442978-1797019376-74993' });
    expect(status).toBe(200);
    expect(llamadasWompi).toEqual(['https://production.wompi.co/v1/transactions/1442978-1797019376-74993']);
    expect(estado.rpc).toHaveLength(1);
    expect(estado.rpc[0]).toMatchObject({
      nombre: 'activar_premium_pasarela',
      args: { p_usuario: 'usuario-a', p_ciclo: 'mensual', p_referencia_externa: '1442978-1797019376-74993', p_valor_cobrado_cop: 9900 },
    });
    expect(estado.actualizaciones[0]).toMatchObject({ estado: 'aprobado', wompi_transaccion_id: '1442978-1797019376-74993', suscripcion_id: 55 });
    expect(cuerpo).toMatchObject({ codigo: 'premium', transaccion: { estado: 'APPROVED' } });
  });

  it('informa un pago rechazado sin activar nada', async () => {
    respuestaWompi = { status: 200, cuerpo: { data: transaccionWompi({ status: 'DECLINED' }) } };
    const { cuerpo } = await verificar({ transaccionId: '1442978-1797019376-74993' });
    expect(estado.rpc).toHaveLength(0);
    expect(estado.actualizaciones[0]).toMatchObject({ estado: 'rechazado' });
    expect(cuerpo).toMatchObject({ codigo: 'normal', transaccion: { estado: 'DECLINED' } });
  });

  it('no activa una transacción cuya intención es de otra cuenta', async () => {
    estado.usuario = 'usuario-b';
    const { cuerpo } = await verificar({ transaccionId: '1442978-1797019376-74993' });
    expect(estado.rpc).toHaveLength(0);
    expect(estado.actualizaciones).toHaveLength(0);
    expect(cuerpo).toMatchObject({ codigo: 'normal', transaccion: null });
  });

  it('no activa si el monto cobrado no coincide con la intención', async () => {
    respuestaWompi = { status: 200, cuerpo: { data: transaccionWompi({ amount_in_cents: 100 }) } };
    const { cuerpo } = await verificar({ transaccionId: '1442978-1797019376-74993' });
    expect(estado.rpc).toHaveLength(0);
    expect(cuerpo).toMatchObject({ transaccion: null });
  });

  it('no consulta a Wompi con un id que no tiene la forma de Wompi', async () => {
    const { cuerpo } = await verificar({ transaccionId: '../../admin' });
    expect(llamadasWompi).toHaveLength(0);
    expect(cuerpo).toMatchObject({ codigo: 'normal', transaccion: null });
  });

  it('ignora una respuesta de Wompi con otro id', async () => {
    respuestaWompi = { status: 200, cuerpo: { data: transaccionWompi({ id: '1-2-3' }) } };
    const { cuerpo } = await verificar({ transaccionId: '1442978-1797019376-74993' });
    expect(estado.rpc).toHaveLength(0);
    expect(cuerpo).toMatchObject({ transaccion: null });
  });

  it('si Wompi falla, sigue esperando el webhook sin error', async () => {
    respuestaWompi = { status: 502, cuerpo: {} };
    const { status, cuerpo } = await verificar({ transaccionId: '1442978-1797019376-74993' });
    expect(status).toBe(200);
    expect(cuerpo).toMatchObject({ codigo: 'normal', transaccion: null });
  });

  it('no vuelve a escribir una transacción ya registrada por el webhook', async () => {
    estado.cliente = crearCliente({ ...intentoBase(), estado: 'rechazado', wompi_transaccion_id: '1442978-1797019376-74993' });
    respuestaWompi = { status: 200, cuerpo: { data: transaccionWompi({ status: 'DECLINED' }) } };
    await verificar({ transaccionId: '1442978-1797019376-74993' });
    expect(estado.actualizaciones).toHaveLength(0);
  });

  it('con Premium ya activo responde de inmediato sin llamar a Wompi', async () => {
    estado.premium = true;
    const { cuerpo } = await verificar({ transaccionId: '1442978-1797019376-74993' });
    expect(llamadasWompi).toHaveLength(0);
    expect(cuerpo).toMatchObject({ codigo: 'premium' });
  });

  it('exige sesión', async () => {
    const { status } = await verificar({ transaccionId: '1442978-1797019376-74993' }, 'otro');
    expect(status).toBe(401);
  });
});
