/**
 * La consola de desarrollo (window.LukAppPruebas) que abre vistas de prueba.
 *
 * Se llama desde LukAppPanel en el mismo punto donde vivía este código, así
 * sus efectos corren en el mismo orden que antes.
 */
import type React from 'react';
import { useCallback, useEffect, useRef } from 'react';
import { formatCop } from '../lib/formatCop';
import { movimientoEnBlanco } from '../lib/parseTransaction';
import type { ParsedTransaction } from '../lib/parseTransaction';
import type { ComandoVoz } from '../lib/parseComandoVoz';
import { instalarConsolaDeVistas } from '../dev/consolaVistas';
import type { VistaDePrueba } from '../dev/consolaVistas';
import type { Guardado } from '../components/AvisoGuardado';
import type { PanelAjustes } from '../sections';
import type { Almacen } from '../data/useAlmacen';
import type { Transaction } from '../types';
import type { Capa } from './tipos';

type Fijar<T> = React.Dispatch<React.SetStateAction<T>>;

export const useConsolaDeVistas = ({
  setPending, setMultiPending, setComandoPorVoz, setEditando, setAnalizando, setDetalle, setCapa,
  setPanelAjustes, setPanelDinero, setPanelDineroCajitaId, setMostrarReporte, setGuardado,
  setVistaPreviaPremium, setVistaPreviaRegalo, abrirBeneficiosPremium, categorias, permitirConsolaEnProduccion,
}: {
  setPending: Fijar<ParsedTransaction | null>;
  setMultiPending: Fijar<ParsedTransaction[] | null>;
  setComandoPorVoz: Fijar<ComandoVoz | null>;
  setEditando: Fijar<Transaction | null>;
  setAnalizando: Fijar<Transaction | null>;
  setDetalle: Fijar<Transaction | null>;
  setCapa: Fijar<Capa>;
  setPanelAjustes: (panel: PanelAjustes | null) => void;
  setPanelDinero: Fijar<'cuenta' | 'cajita' | 'deuda' | 'tarjeta' | null>;
  setPanelDineroCajitaId: Fijar<string | null>;
  setMostrarReporte: Fijar<boolean>;
  setGuardado: Fijar<Guardado | null>;
  setVistaPreviaPremium: Fijar<boolean>;
  setVistaPreviaRegalo: Fijar<boolean>;
  abrirBeneficiosPremium: () => void;
  categorias: Almacen['datos']['categorias'];
  permitirConsolaEnProduccion?: boolean;
}) => {
  // Los setters de useState son estables; las dependencias son las mismas que
  // cuando este código vivía en LukAppPanel, donde el linter lo sabía solo.
  const cerrarVistasDePrueba = useCallback(() => {
    setPending(null);
    setMultiPending(null);
    setComandoPorVoz(null);
    setEditando(null);
    setAnalizando(null);
    setDetalle(null);
    setCapa(null);
    setPanelAjustes(null);
    setPanelDinero(null);
    setPanelDineroCajitaId(null);
    setMostrarReporte(false);
    setGuardado(null);
    setVistaPreviaPremium(false);
    setVistaPreviaRegalo(false);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [setPanelAjustes]);

  const abrirVistaDePrueba = useCallback((vista: VistaDePrueba) => {
    cerrarVistasDePrueba();
    const categoria = categorias.find((item) => !item.archivedAt)?.id ?? 'comida';

    if (vista === 'premium') {
      setVistaPreviaPremium(true);
      return;
    }
    if (vista === 'regalo') {
      setVistaPreviaRegalo(true);
      return;
    }
    if (vista === 'beneficios') {
      abrirBeneficiosPremium();
      return;
    }
    if (vista === 'aviso') {
      setGuardado({
        id: 'vista-previa',
        texto: `Mercado · ${formatCop(89_900)}`,
        aviso: 'Este gasto es más alto que el promedio de esta categoría.',
        permitirDeshacer: false,
      });
      return;
    }
    if (vista === 'captura') {
      const base = movimientoEnBlanco();
      setPending({
        ...base,
        amount: 29_500,
        category: categoria,
        description: 'Almuerzo de prueba',
        raw: 'Gasté 29.500 en almuerzo',
      });
      return;
    }
    if (vista === 'captura-multiple') {
      const base = movimientoEnBlanco();
      setMultiPending([
        { ...base, amount: 29_500, category: categoria, description: 'Almuerzo de prueba', raw: 'Almuerzo 29.500' },
        { ...base, amount: 12_000, category: categoria, description: 'Transporte de prueba', raw: 'Transporte 12.000' },
      ]);
      return;
    }
    if (vista === 'reporte') {
      setMostrarReporte(true);
      return;
    }
    setCapa('buscar');
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirBeneficiosPremium, categorias, cerrarVistasDePrueba]);

  // La API global se instala una sola vez. Las acciones viven en una ref para
  // que los cambios normales de datos no retiren el comando durante un render.
  const accionesConsolaRef = useRef({ abrir: abrirVistaDePrueba, cerrar: cerrarVistasDePrueba });
  accionesConsolaRef.current = { abrir: abrirVistaDePrueba, cerrar: cerrarVistasDePrueba };
  useEffect(
    () => instalarConsolaDeVistas({
      abrir: (vista) => accionesConsolaRef.current.abrir(vista),
      cerrar: () => accionesConsolaRef.current.cerrar(),
      permitirEnProduccion: permitirConsolaEnProduccion,
    }),
    [permitirConsolaEnProduccion],
  );

  return {  };
};
