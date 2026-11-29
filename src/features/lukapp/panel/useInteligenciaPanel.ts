/**
 * El contexto financiero, las recomendaciones "Para ti", el Pulso Premium y
 * las cifras del encabezado.
 *
 * Se llama desde LukAppPanel en el mismo punto donde vivía este código, así
 * sus efectos corren en el mismo orden que antes.
 */
import { useCallback, useMemo, useState } from 'react';
import { formatCop } from '../lib/formatCop';
import { construirContextoFinanciero } from '../lib/motorFinanciero';
import { useAiInsights } from '../hooks/useAiInsights';
import type { Insight } from '../lib/insights';
import type { Almacen } from '../data/useAlmacen';
import type { useAjustesPeriodo, useAjustesPresupuesto } from '../data/usePreferencias';
import type { hacerCatalogo } from '../categorias';
import type { SectionId } from '../sections';
import type { Transaction } from '../types';

export const useInteligenciaPanel = ({
  almacen, today, periodoAjustes, transacciones, mesCalendarioActivo, catalogoActual, presupuestoAjustes, setSection,
}: {
  almacen: Almacen;
  today: string;
  periodoAjustes: ReturnType<typeof useAjustesPeriodo>;
  transacciones: Transaction[];
  mesCalendarioActivo: string;
  catalogoActual: ReturnType<typeof hacerCatalogo>;
  presupuestoAjustes: ReturnType<typeof useAjustesPresupuesto>;
  setSection: (destino: SectionId) => void;
}) => {
  // "Para ti": Tips e insights inteligentes (híbrido: local instantáneo + IA Groq/Grok dinámica)
  const [asesorPromptInicial, setAsesorPromptInicial] = useState<string | null>(null);

  const handleConsultarTipEnAsesor = useCallback(
    (insight: Insight) => {
      const prompt = `Hola asesor, sobre este dato de mis finanzas: "${insight.titulo} - ${insight.detalle}", ¿qué análisis detallado y recomendaciones prácticas me das al respecto?`;
      setAsesorPromptInicial(prompt);
      setSection('asesor');
    },
    [setSection],
  );

  const contextoFinanciero = useMemo(
    () => construirContextoFinanciero({ ...almacen.datos, hoy: today, periodo: periodoAjustes.periodo }),
    [almacen.datos, today, periodoAjustes.periodo],
  );

  const {
    insights: rawInsights,
    cargandoIa,
    refrescar: refrescarInsights,
    tieneInsightsIa,
    tieneAsesorIa,
    tienePulsoPremium,
    esPremium,
  } = useAiInsights({
    transacciones,
    presupuestos: almacen.datos.presupuestos,
    mesCalendario: mesCalendarioActivo,
    nombreDe: (categoria) => catalogoActual.de(categoria).nombre,
    configPeriodo: periodoAjustes.periodo,
    umbralAlertaPct: presupuestoAjustes.umbralAlertaPct,
  });

  const paraTi = useMemo(
    () =>
      rawInsights.map((insight) => ({
        ...insight,
        onTocar: () => handleConsultarTipEnAsesor(insight),
      })),
    [rawInsights, handleConsultarTipEnAsesor],
  );

  const resumenPremium = useMemo(() => {
    if (!tienePulsoPremium) return null;
    const { liquidez } = contextoFinanciero;
    return {
      disponibleDiarioCop: liquidez.disponibleDiarioCop,
      dineroLibreCop: liquidez.dineroLibreCop,
      diasRestantes: liquidez.diasRestantesPeriodo,
      confianza: liquidez.confianza,
    };
  }, [contextoFinanciero, tienePulsoPremium]);

  const abrirResumenPremium = useCallback((insight: Insight | null) => {
    if (!resumenPremium) return;
    const senal = insight
      ? `Además, LukApp detectó: “${insight.titulo}: ${insight.detalle}”.`
      : 'No hay una alerta adicional prioritaria hoy.';
    handleConsultarTipEnAsesor({
      id: 'pulso-premium',
      titulo: 'Mi Pulso Premium',
      detalle: `Tengo ${formatCop(resumenPremium.disponibleDiarioCop)} para usar hoy durante los ${resumenPremium.diasRestantes} días restantes del período. ${senal} Quiero entender qué podría cambiar ese margen y cuál sería la mejor decisión ahora.`,
      tono: 'neutral',
      seccion: null,
      origenIa: true,
    });
  }, [handleConsultarTipEnAsesor, resumenPremium]);

  // El encabezado dice "Dinero disponible", no patrimonio. El patrimonio
  // incluye ahorros y todavía no descuenta reservas u obligaciones; para esta
  // cifra debe usarse la liquidez libre calculada por el motor financiero.
  const patrimonioCop = contextoFinanciero.liquidez.dineroLibreCop;

  const saldoEfectivoCop = contextoFinanciero.saldo.saldoEfectivoCop ?? 0;

  const saldoCuentasSinEfectivoCop = contextoFinanciero.saldo.saldoBancosCop ?? 0;

  return { asesorPromptInicial, setAsesorPromptInicial, handleConsultarTipEnAsesor, contextoFinanciero, cargandoIa, refrescarInsights, tieneInsightsIa, tieneAsesorIa, esPremium, paraTi, resumenPremium, abrirResumenPremium, patrimonioCop, saldoEfectivoCop, saldoCuentasSinEfectivoCop };
};
