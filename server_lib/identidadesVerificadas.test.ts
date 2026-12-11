import { beforeEach, describe, expect, it } from 'vitest';
import {
  cantidadIdentidadesVerificadas,
  identidadVerificada,
  olvidarIdentidadesVerificadas,
  recordarIdentidadVerificada,
} from './identidadesVerificadas.ts';

describe('identidades que Supabase ya confirmó', () => {
  beforeEach(() => olvidarIdentidadesVerificadas());

  it('solo reconoce el token exacto que se verificó', () => {
    recordarIdentidadVerificada('token-bueno', { id: 'u1', email: 'a@b.co' });
    expect(identidadVerificada('Bearer token-bueno')).toEqual({ id: 'u1', email: 'a@b.co' });
    expect(identidadVerificada('bearer  token-bueno ')).toEqual({ id: 'u1', email: 'a@b.co' });
    expect(identidadVerificada('Bearer token-bueno-con-otra-firma')).toBeNull();
    expect(identidadVerificada('Bearer ')).toBeNull();
    expect(identidadVerificada(undefined)).toBeNull();
  });

  it('olvida lo que lleva más de 15 minutos', () => {
    const ahora = 1_000_000;
    recordarIdentidadVerificada('t', { id: 'u1', email: null }, ahora);
    expect(identidadVerificada('Bearer t', ahora + 14 * 60_000)).toEqual({ id: 'u1', email: null });
    expect(identidadVerificada('Bearer t', ahora + 15 * 60_000)).toBeNull();
    expect(cantidadIdentidadesVerificadas()).toBe(0);
  });

  it('no crece sin límite: saca primero la que lleva más tiempo sin verse', () => {
    recordarIdentidadVerificada('primera', { id: 'u0', email: null });
    for (let i = 1; i <= 2_000; i++) recordarIdentidadVerificada(`t${i}`, { id: `u${i}`, email: null });
    expect(cantidadIdentidadesVerificadas()).toBe(2_000);
    expect(identidadVerificada('Bearer primera')).toBeNull();
    expect(identidadVerificada('Bearer t2000')).toEqual({ id: 'u2000', email: null });
  });
});
