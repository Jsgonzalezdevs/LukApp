/**
 * Nombre y celular de la persona. Viven en `user_metadata` de su cuenta, junto a
 * las demás preferencias: los escribe la app y los lee el servidor para el
 * panel de superadmin.
 *
 * El nombre real es distinto del apodo (`perfiles.usuario`): el apodo lo ven
 * los demás en el ranking de racha; estos dos datos, solo la persona y el equipo.
 */
export const CLAVE_NOMBRE_PERSONA = 'finanzas:onboarding:nombre';
export const CLAVE_TELEFONO = 'finanzas:perfil:telefono';
export const NOMBRE_MAXIMO = 60;

type Metadatos = Record<string, unknown> | null | undefined;
type Resultado = { ok: true; valor: string } | { ok: false; error: string };

const texto = (valor: unknown): string => (typeof valor === 'string' ? valor.trim() : '');

/** El que la persona escribió manda; si no hay, el que entrega Google. */
export const nombreDeMetadatos = (meta: Metadatos): string =>
  texto(meta?.[CLAVE_NOMBRE_PERSONA]) || texto(meta?.full_name) || texto(meta?.name);

export const telefonoDeMetadatos = (meta: Metadatos): string => texto(meta?.[CLAVE_TELEFONO]);

export const validarNombre = (entrada: string): Resultado => {
  const valor = entrada.normalize('NFC').replace(/\s+/g, ' ').trim();
  if ((valor.match(/\p{L}/gu) ?? []).length < 2) return { ok: false, error: 'Escribe tu nombre.' };
  if (valor.length > NOMBRE_MAXIMO) return { ok: false, error: `Usa máximo ${NOMBRE_MAXIMO} caracteres.` };
  if (!/^[\p{L}\p{M} .'’-]+$/u.test(valor)) return { ok: false, error: 'Escribe tu nombre solo con letras.' };
  return { ok: true, valor };
};

/**
 * Devuelve el número en formato internacional (+573001234567). Sin indicativo
 * se asume Colombia; con `+` se acepta cualquier país, porque hay quien maneja
 * sus pesos desde afuera.
 */
export const validarTelefono = (entrada: string): Resultado => {
  const limpio = entrada.replace(/[\s().-]/g, '');
  const digitos = limpio.replace(/^\+/, '');
  const error = { ok: false, error: 'Escribe los 10 números de tu celular, por ejemplo 300 123 4567.' } as const;
  if (!/^\d+$/.test(digitos)) return error;
  if (/^3\d{9}$/.test(limpio)) return { ok: true, valor: `+57${limpio}` };
  if (/^573\d{9}$/.test(digitos)) return { ok: true, valor: `+${digitos}` };
  if (limpio.startsWith('+') && !digitos.startsWith('57') && /^[1-9]\d{7,14}$/.test(digitos)) {
    return { ok: true, valor: limpio };
  }
  return error;
};

/** +573001234567 → 300 123 4567. Los de otros países se dejan con su indicativo. */
export const telefonoLegible = (telefono: string): string => {
  const colombiano = /^\+57(\d{3})(\d{3})(\d{4})$/.exec(telefono);
  return colombiano ? `${colombiano[1]} ${colombiano[2]} ${colombiano[3]}` : telefono;
};
