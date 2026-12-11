import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmacionPagoWompi } from './ConfirmacionPagoWompi';

vi.mock('../data/supabase', () => ({
  obtenerSupabase: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  }),
}));

const planNormal = { codigo: 'normal', beneficios: [], suscripcion: null };
const planPremium = {
  codigo: 'premium',
  beneficios: [],
  suscripcion: { ciclo: 'mensual', venceEn: '2027-01-11T05:00:00.000Z' },
};

let llamadas: Array<{ url: string; cuerpo: unknown }> = [];

const responderCon = (cuerpo: unknown) => {
  vi.stubGlobal('fetch', vi.fn(async (url: string, opciones?: RequestInit) => {
    llamadas.push({ url, cuerpo: opciones?.body ? JSON.parse(String(opciones.body)) : null });
    return new Response(JSON.stringify(cuerpo), { status: 200 });
  }));
};

const montar = () => render(<ConfirmacionPagoWompi onIrACuenta={() => {}} onIrAInicio={() => {}} />);

describe('ConfirmacionPagoWompi', () => {
  beforeEach(() => {
    llamadas = [];
    window.history.replaceState(null, '', '/ajustes/cuenta?id=1442978-1797019376-74993&env=prod');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('con el id de Wompi en la URL pide la verificación inmediata y celebra el pago', async () => {
    responderCon({ ...planPremium, transaccion: { estado: 'APPROVED' } });
    montar();
    expect(await screen.findByText('Gracias por elegir Premium.')).toBeTruthy();
    expect(llamadas[0].url).toContain('/api/pagos/wompi/verificar');
    expect(llamadas[0].cuerpo).toEqual({ transaccionId: '1442978-1797019376-74993' });
  });

  it('si Wompi rechazó el pago lo dice y ofrece intentarlo de nuevo', async () => {
    responderCon({ ...planNormal, transaccion: { estado: 'DECLINED' } });
    montar();
    expect(await screen.findByText('Tu pago no fue aprobado.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Intentar de nuevo/ })).toBeTruthy();
    expect(screen.getByText('1442978-1797019376-74993')).toBeTruthy();
  });

  it('mientras el banco responde muestra en qué paso va', async () => {
    responderCon({ ...planNormal, transaccion: { estado: 'PENDING' } });
    montar();
    expect(await screen.findByText('Tu banco está aprobando el pago.')).toBeTruthy();
    expect(screen.getByText('Pago enviado a Wompi')).toBeTruthy();
    expect(screen.getByText('Tu banco está respondiendo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Verificar de nuevo/ })).toBeNull();
  });

  it('sin id en la URL espera al webhook leyendo el plan', async () => {
    window.history.replaceState(null, '', '/pago/confirmado');
    responderCon(planNormal);
    montar();
    expect(await screen.findByText('Estamos confirmando tu pago.')).toBeTruthy();
    expect(llamadas[0].url).toContain('/api/mi-plan');
  });
});
