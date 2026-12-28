import { describe, expect, it } from 'vitest';
import { ORDEN_INICIAL, ordenarUsuarios, siguienteOrden, type OrdenUsuarios } from './ordenarUsuarios';
import type { Perfil } from './tipos';

const perfil = (id: string, extra: Partial<Perfil>): Perfil => ({
  id,
  email: `${id}@correo.co`,
  usuario: id,
  rol: 'usuario',
  rol_personalizado_id: null,
  created_at: '2026-01-01T05:00:00Z',
  ultimo_acceso_at: null,
  ...extra,
});

const roles = [{ id: 'r1', nombre: 'Soporte' }];
const ids = (usuarios: Perfil[], columna: OrdenUsuarios['columna'], direccion: OrdenUsuarios['direccion']) =>
  ordenarUsuarios(usuarios, { columna, direccion }, roles).map((u) => u.id);

describe('ordenar usuarios', () => {
  it('ordena nombres sin distinguir tildes ni mayúsculas y deja al final a quien no tiene', () => {
    const lista = [
      perfil('z', { usuario: 'zoe' }),
      perfil('sin2', { usuario: null, email: 'b@correo.co' }),
      perfil('a', { usuario: 'ADRIANA' }),
      perfil('sin1', { usuario: ' ', email: 'a@correo.co' }),
      perfil('al', { usuario: 'Álvaro' }),
    ];
    expect(ids(lista, 'usuario', 'asc')).toEqual(['a', 'al', 'z', 'sin1', 'sin2']);
    expect(ids(lista, 'usuario', 'desc')).toEqual(['z', 'al', 'a', 'sin1', 'sin2']);
  });

  it('ordena el rol por el nombre que se ve en la tabla', () => {
    const lista = [
      perfil('normal', {}),
      perfil('soporte', { rol_personalizado_id: 'r1' }),
      perfil('jefe', { rol: 'admin' }),
    ];
    expect(ids(lista, 'rol', 'asc')).toEqual(['jefe', 'soporte', 'normal']);
    expect(ids(lista, 'rol', 'desc')).toEqual(['normal', 'soporte', 'jefe']);
  });

  it('ordena fechas por el instante real aunque vengan escritas distinto', () => {
    const lista = [
      perfil('nunca', { ultimo_acceso_at: null }),
      perfil('viejo', { ultimo_acceso_at: '2026-12-27T20:00:00-05:00' }),
      perfil('nuevo', { ultimo_acceso_at: '2026-12-28T02:00:00.123456+00:00' }),
    ];
    expect(ids(lista, 'acceso', 'desc')).toEqual(['nuevo', 'viejo', 'nunca']);
    expect(ids(lista, 'acceso', 'asc')).toEqual(['viejo', 'nuevo', 'nunca']);
  });

  it('no modifica la lista original', () => {
    const lista = [perfil('b', {}), perfil('a', {})];
    ordenarUsuarios(lista, { columna: 'usuario', direccion: 'asc' }, roles);
    expect(lista.map((u) => u.id)).toEqual(['b', 'a']);
  });

  it('el primer clic trae lo reciente o la A, y el segundo invierte', () => {
    const acceso = siguienteOrden(ORDEN_INICIAL, 'acceso');
    expect(acceso).toEqual({ columna: 'acceso', direccion: 'desc' });
    expect(siguienteOrden(acceso, 'acceso')).toEqual({ columna: 'acceso', direccion: 'asc' });
    expect(siguienteOrden(acceso, 'usuario')).toEqual({ columna: 'usuario', direccion: 'asc' });
    // La lista abre por registro descendente, así que tocar Registro la invierte.
    expect(siguienteOrden(ORDEN_INICIAL, 'registro')).toEqual({ columna: 'registro', direccion: 'asc' });
  });
});
