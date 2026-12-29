/**
 * Orden de la tabla de usuarios al tocar el título de una columna, como en Excel.
 */
import { type Perfil } from './tipos';
import { nombreRol, type RolConNombre } from '../exportarUsuarios';

export type ColumnaUsuarios = 'usuario' | 'rol' | 'registro' | 'acceso';
export type Direccion = 'asc' | 'desc';
export interface OrdenUsuarios {
  columna: ColumnaUsuarios;
  direccion: Direccion;
}

/** Es como ya llega la lista del servidor: las cuentas más nuevas primero. */
export const ORDEN_INICIAL: OrdenUsuarios = { columna: 'registro', direccion: 'desc' };

// En las fechas lo que se busca casi siempre es lo reciente; en los textos, la A.
const PRIMER_CLIC: Record<ColumnaUsuarios, Direccion> = {
  usuario: 'asc',
  rol: 'asc',
  registro: 'desc',
  acceso: 'desc',
};

export const siguienteOrden = (actual: OrdenUsuarios, columna: ColumnaUsuarios): OrdenUsuarios =>
  actual.columna === columna
    ? { columna, direccion: actual.direccion === 'asc' ? 'desc' : 'asc' }
    : { columna, direccion: PRIMER_CLIC[columna] };

const comparador = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

// Se comparan milisegundos y no el texto: las fechas vienen de dos sitios
// (perfiles y Auth) que no escriben la zona ni los decimales igual.
const milisegundos = (iso: string | null): number | null => {
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(ms) ? null : ms;
};

const valorDe = (u: Perfil, columna: ColumnaUsuarios, roles: RolConNombre[]): string | number | null => {
  switch (columna) {
    case 'usuario':
      return u.nombre?.trim() || u.usuario?.trim() || null;
    case 'rol':
      return nombreRol(u, roles);
    case 'registro':
      return milisegundos(u.created_at);
    case 'acceso':
      return milisegundos(u.ultimo_acceso_at);
  }
};

/**
 * Devuelve una copia ordenada. Quien no tiene el dato (sin nombre, o que nunca
 * ha entrado) queda al final en los dos sentidos, igual que las celdas vacías
 * en Excel: si no, al invertir taparían justo lo que se está buscando.
 */
export const ordenarUsuarios = (usuarios: Perfil[], orden: OrdenUsuarios, roles: RolConNombre[]): Perfil[] => {
  const signo = orden.direccion === 'asc' ? 1 : -1;
  return usuarios
    .map((usuario) => ({ usuario, valor: valorDe(usuario, orden.columna, roles) }))
    .sort((a, b) => {
      if (a.valor === null || b.valor === null) {
        if (a.valor !== b.valor) return a.valor === null ? 1 : -1;
        return comparador.compare(a.usuario.email, b.usuario.email);
      }
      const diferencia =
        typeof a.valor === 'number' && typeof b.valor === 'number'
          ? a.valor - b.valor
          : comparador.compare(String(a.valor), String(b.valor));
      return diferencia * signo;
    })
    .map(({ usuario }) => usuario);
};
