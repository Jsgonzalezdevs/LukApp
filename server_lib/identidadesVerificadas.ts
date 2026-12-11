/**
 * De quién es cada token que Supabase ya validó en esta instancia del servidor.
 *
 * La Auditoría lo consulta para decir quién hizo una petición. Antes leía el
 * JWT sin verificarlo, así que cualquiera podía inventarse un token con el id y
 * el correo de otra persona y dejarle a ella sus intentos en el registro. Ahora
 * solo cuenta lo que confirmó `auth.getUser`.
 *
 * Se guarda la huella SHA-256 del token, nunca el token. Una huella siempre
 * apunta a la misma persona, así que la vigencia solo sirve para que el mapa no
 * crezca sin control.
 */
import { createHash } from 'node:crypto';

export type IdentidadVerificada = { id: string; email: string | null };

const VIGENCIA_MS = 15 * 60_000;
const MAXIMO_IDENTIDADES = 2_000;

const verificadas = new Map<string, IdentidadVerificada & { venceMs: number }>();

const huella = (token: string) => createHash('sha256').update(token).digest('base64url');

const tokenDeCabecera = (cabecera: string | undefined): string =>
  cabecera?.replace(/^Bearer\s+/i, '').trim() ?? '';

/** Lo llaman los guardias de `nucleo.ts` cuando Supabase acepta el token. */
export const recordarIdentidadVerificada = (token: string, identidad: IdentidadVerificada, ahora = Date.now()) => {
  if (!token) return;
  const clave = huella(token);
  // Borrar y volver a poner lo deja al final del orden de inserción, así los
  // que se sacan por exceso son los que llevan más tiempo sin usarse.
  verificadas.delete(clave);
  verificadas.set(clave, { id: identidad.id, email: identidad.email, venceMs: ahora + VIGENCIA_MS });
  while (verificadas.size > MAXIMO_IDENTIDADES) {
    const masVieja = verificadas.keys().next().value;
    if (masVieja === undefined) break;
    verificadas.delete(masVieja);
  }
};

/** Quién llamó, si su token ya pasó por Supabase; si no, nadie. */
export const identidadVerificada = (cabecera: string | undefined, ahora = Date.now()): IdentidadVerificada | null => {
  const token = tokenDeCabecera(cabecera);
  if (!token) return null;
  const clave = huella(token);
  const fila = verificadas.get(clave);
  if (!fila) return null;
  if (fila.venceMs <= ahora) {
    verificadas.delete(clave);
    return null;
  }
  return { id: fila.id, email: fila.email };
};

/** Solo para pruebas. */
export const olvidarIdentidadesVerificadas = () => verificadas.clear();
export const cantidadIdentidadesVerificadas = () => verificadas.size;
