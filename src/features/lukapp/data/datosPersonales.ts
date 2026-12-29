import { obtenerSupabase } from './supabase';
import {
  CLAVE_NOMBRE_PERSONA,
  CLAVE_TELEFONO,
  nombreDeMetadatos,
  telefonoDeMetadatos,
} from '../../../lib/datosPersonales';

export interface DatosPersonales {
  nombre: string;
  telefono: string;
}

/**
 * El celular no se copia a localStorage a propósito: ese almacenamiento queda en
 * el aparato al cerrar sesión, y otra persona que entre ahí lo vería.
 */
export const leerDatosPersonales = async (): Promise<DatosPersonales | null> => {
  const cliente = obtenerSupabase();
  const usuario = cliente ? (await cliente.auth.getSession()).data.session?.user : null;
  if (!usuario) return null;
  return {
    nombre: nombreDeMetadatos(usuario.user_metadata),
    telefono: telefonoDeMetadatos(usuario.user_metadata),
  };
};

/**
 * Espera la respuesta, al contrario que las demás preferencias: si el dato no
 * llegó a la cuenta hay que decirlo, no darlo por guardado. Los dos van en una
 * sola llamada para que no se pisen entre sí.
 */
export const guardarDatosPersonales = async ({ nombre, telefono }: DatosPersonales): Promise<boolean> => {
  const cliente = obtenerSupabase();
  try {
    // En desarrollo no hay sesión: no hay cuenta donde guardarlo ni nada que fallar.
    if (!cliente || !(await cliente.auth.getSession()).data.session) return true;
    const { error } = await cliente.auth.updateUser({
      data: { [CLAVE_NOMBRE_PERSONA]: nombre, [CLAVE_TELEFONO]: telefono },
    });
    return !error;
  } catch {
    return false;
  }
};
