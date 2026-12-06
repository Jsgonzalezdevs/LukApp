/** La curva de toda la portada: sale rápido y se posa despacio, como los
 * paneles de iOS. Una sola curva compartida es lo que hace que secciones
 * distintas se sientan hechas por la misma mano. Vive aparte de los
 * componentes porque un archivo que mezcla ambos pierde el refresco rápido. */
export const CURVA_SUAVE = [0.22, 1, 0.36, 1] as const;
