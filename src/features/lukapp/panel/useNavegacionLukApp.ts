/**
 * La sección y la ruta de LukApp, y la página de beneficios de Premium.
 *
 * Se llama desde LukAppPanel en el mismo punto donde vivía este código, así
 * sus efectos corren en el mismo orden que antes.
 */
import { useCallback, useRef } from 'react';
import { BASE_LUKAPP, reemplazarPor, RUTA_BENEFICIOS_PREMIUM, segmentosDe, useRuta } from '../data/useRuta';
import { SECTIONS } from '../sections';
import type { SectionId } from '../sections';

export const useNavegacionLukApp = () => {
  // Una sola variable de navegación. Antes eran tres a la vez (la sección, la
  // pestaña de Ahorro y la de Configuración), y de ahí salían estados
  // imposibles: quedarte en una pestaña que en ese ancho de pantalla ni
  // siquiera se dibujaba, sin forma de volver.
  // La sección y el panel abierto salen de la URL, no de un useState suelto:
  // así /finanzas/movimientos y /finanzas/ajustes/cuentas son enlazables, el
  // atrás del navegador retrocede dentro de la app y recargar no te devuelve
  // al inicio.
  const { ruta, ir } = useRuta();
  const segmentos = segmentosDe(ruta);
  const section: SectionId = (() => {
    const s = SECTIONS.find((x) => x.id === segmentos[0]);
    // Calendario es una vista contextual abierta desde Mes, no un destino de
    // la barra; aun así debe ser una ruta válida para que el botón no rebote a Inicio.
    if (segmentos[0] === 'calendario') return 'calendario';
    return s ? (s.id as SectionId) : 'inicio';
  })();
  const setSection = useCallback(
    (destino: SectionId) =>
      ir(destino === 'inicio' ? `${BASE_LUKAPP}/app` : `${BASE_LUKAPP}/${destino}`),
    [ir],
  );
  // La página de beneficios tiene ruta propia (/premium) para poder mandarla
  // como enlace. Al cerrarla, si se abrió desde la app se vuelve atrás y queda
  // todo como estaba; si se llegó por el enlace, se va a Inicio.
  const enBeneficiosPremium = segmentos[0] === RUTA_BENEFICIOS_PREMIUM.slice(1);
  const regresoDeBeneficios = useRef<string | null>(null);
  const abrirBeneficiosPremium = useCallback(() => {
    if (segmentosDe(window.location.pathname)[0] !== RUTA_BENEFICIOS_PREMIUM.slice(1)) {
      regresoDeBeneficios.current = `${window.location.pathname}${window.location.search}`;
    }
    ir(`${BASE_LUKAPP}${RUTA_BENEFICIOS_PREMIUM}`);
  }, [ir]);
  const cerrarBeneficiosPremium = useCallback(() => {
    const regreso = regresoDeBeneficios.current;
    regresoDeBeneficios.current = null;
    if (!regreso) {
      reemplazarPor(`${BASE_LUKAPP}/app`);
      return;
    }
    // Atrás deja el historial limpio, pero depende de que la entrada anterior
    // sea la de la app; si el navegador no se movió (otra pestaña, una recarga,
    // un historial distinto), se va directo a donde estaba la persona.
    window.history.back();
    window.setTimeout(() => {
      if (segmentosDe(window.location.pathname)[0] === RUTA_BENEFICIOS_PREMIUM.slice(1)) reemplazarPor(regreso);
    }, 350);
  }, []);

  return { ruta, ir, segmentos, section, setSection, enBeneficiosPremium, regresoDeBeneficios, abrirBeneficiosPremium, cerrarBeneficiosPremium };
};
