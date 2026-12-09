/**
 * Las llaves de los atajos del iPhone, vistas desde Ajustes → Atajos.
 */

export interface LlaveAtajo {
  id: string;
  pista: string;
  etiqueta: string;
  creada_en: string;
  usada_en: string | null;
  revocada_en: string | null;
}

/** Pasado esto, un intento viejo ya no merece un aviso: lo más probable es que ya lo arreglaste. */
const DIAS_AVISO = 30;

/**
 * Llaves revocadas que un atajo siguió usando después de revocarlas.
 *
 * El servidor anota `usada_en` también cuando rechaza una llave revocada, así
 * que una revocada con `usada_en` posterior a `revocada_en` es un atajo que
 * quedó con la llave vieja. Cada pago que dispara se pierde. El teléfono lo
 * avisa con una notificación, pero es fácil no verla, y la persona cree que
 * los atajos siguen funcionando.
 *
 * La más reciente primero.
 */
export const llavesRevocadasEnUso = (llaves: readonly LlaveAtajo[], ahora: Date = new Date()): LlaveAtajo[] => {
  const desde = ahora.getTime() - DIAS_AVISO * 24 * 60 * 60 * 1000;
  return llaves
    .filter((l) => {
      if (!l.revocada_en || !l.usada_en) return false;
      const usada = Date.parse(l.usada_en);
      return usada > Date.parse(l.revocada_en) && usada >= desde;
    })
    .sort((a, b) => Date.parse(b.usada_en!) - Date.parse(a.usada_en!));
};
