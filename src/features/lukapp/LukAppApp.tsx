import { CabeceraDinero } from './components/CabeceraDinero';
import { panelDeSegmentos, rutaDePanel } from './lib/navegacionFunciones';
import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import './styles/premium-effects.css';
import { AnimatePresence, motion } from 'framer-motion';
import type { Transaction } from './types';
import { formatCop } from './lib/formatCop';
import { bogotaDate, monthKey } from './lib/localDate';
import { claveDePeriodo, etiquetaDePeriodo, periodoAdyacente } from './lib/periodo';
import { nuevoId } from './lib/id';
import { movimientoEnBlanco } from './lib/parseTransaction';
import { parseMultipleTransactions } from './lib/parseMultipleTransactions';
import { parseComandoVoz, type ComandoVoz, type ComandoVozConfirmado } from './lib/parseComandoVoz';
import type { ParsedTransaction } from './lib/parseTransaction';
import { aprenderDe } from './lib/aprendizaje';
import { useAlmacen } from './data/useAlmacen';
import { useSincronizacion } from './data/useSincronizacion';
import { useSesion } from './data/useSesion';
import { useTema } from './data/useTema';
import { CargaSeccion, LimiteErrorCarga, PantallaCarga } from './components/PantallaCarga';
import { ES_PASIVO } from './data/modelos';
import { idsPasivos, saldosPorCajita } from './lib/cajitas';










import { FILTRO_VACIO, filtrarMovimientos, filtroActivo } from './lib/filtros';
import type { Filtro } from './lib/filtros';
import {
  useAjustesGmf,
  useAjustesPeriodo,
  useAjustesPresupuesto,
  useGuiaApp,
  useModoPrivacidad,
  useMostrarAhorro,
  useMostrarEfectivoSeparado,
  useMostrarDecisiones,
  useMostrarProximosPagosInicio,
  useNovedades,
  useOnboarding,
  useCuentaFavorita,
} from './data/usePreferencias';
import type { Novedad } from './novedades';
import { contactoPorApodo } from './lib/contactos';




import { crearIndiceSenales, senalesConIndice } from './lib/senales';
import { analizarAnomalias } from './lib/senalesAvanzadas';
import { ConfirmSheet } from './components/ConfirmSheet';
import type { ConfirmDraft } from './components/ConfirmSheet';
import { CatalogoProvider } from './catalogoContexto';
import { hacerCatalogo } from './categorias';



import { LukAppShell } from './components/LukAppShell';
import { InicioView } from './components/InicioView';



import { HojaPanel } from './components/HojaPanel';
import { BotonAnotar } from './components/BotonAnotar';
import { DetalleMovimiento } from './components/DetalleMovimiento';
import { AvisoGuardado } from './components/AvisoGuardado';
import type { Guardado } from './components/AvisoGuardado';
import { PANELES_AJUSTES, SECTIONS } from './sections';
import { BASE_LUKAPP, segmentosDe, useRuta } from './data/useRuta';
import type { PanelAjustes, SectionId } from './sections';

import { TemaToggle } from './components/TemaToggle';
import type { Tema } from './data/useTema';

import { construirContextoParaAsesor } from './lib/centroInteligenciaFinanciera';

import { PASOS_BASICOS, PASOS_POR_SECCION } from './components/guia/pasos';
import './lukapp.css';
import { comoParseado } from './lib/comoParseado';
import { vocabularioParaDictado } from './lib/vocabularioDictado';
import { cuentasParaElegirDe, cuentasParaMovimientosDe, destinosDeTransferenciaDe } from './lib/cuentasPanel';
import type { Capa } from './panel/tipos';
import { useRepositorioLukApp } from './panel/useRepositorioLukApp';
import { useNavegacionLukApp } from './panel/useNavegacionLukApp';
import { useRachaPanel } from './panel/useRachaPanel';
import { usePeriodoActivo } from './panel/usePeriodoActivo';
import { useConsolaDeVistas } from './panel/useConsolaDeVistas';
import { useInteligenciaPanel } from './panel/useInteligenciaPanel';
import { AvisosEstado } from './panel/AvisosEstado';
import { ContenidoHojaDinero } from './panel/ContenidoHojaDinero';
import { ContenidoPanelAjustes } from './panel/ContenidoPanelAjustes';
import { ContenidoBuscar } from './panel/ContenidoBuscar';
import {
  AjustesView, AnalisisMovimiento, AsesorView, BeneficiosPremium, CalendarioFinancieroView, Captura, CuentaView,
  ConfirmarComandoVoz, DineroView, GuiaApp, InvitacionPremium, LoginPanel, MesView, MultiCapturaModal,
  Onboarding, PresupuestosView, RegaloPremium, ReporteFinancieroModal,
} from './panel/vistasDiferidas';

/**
 * Chooses how the app is reached before it renders anything.
 *
 * La aplicación solo se monta con una sesión autenticada. El modo local se
 * conserva en los tipos y repositorios por compatibilidad, pero no es una vía
 * de entrada para usuarios.
 */
export interface LukAppMainProps {
  onBack?: () => void;
  esAdmin?: boolean;
  /** Permite revisar vistas desde DevTools únicamente a un superadmin real. */
  permitirConsolaEnProduccion?: boolean;
}

export const LukAppMain: React.FC<LukAppMainProps> = (props) => {
  return <LukAppContenido {...props} />;
};

const LukAppContenido: React.FC<LukAppMainProps> = ({ onBack, esAdmin, permitirConsolaEnProduccion }) => {
  const sesion = useSesion();
  const { tema, setTema } = useTema();
  const { ruta } = useRuta();
  const segmentosIniciales = segmentosDe(ruta);
  const seccionInicial: SectionId = segmentosIniciales[0] === 'calendario'
    ? 'calendario'
    : SECTIONS.some((item) => item.id === segmentosIniciales[0])
      ? segmentosIniciales[0] as SectionId
      : 'inicio';
  const panelInicial = panelDeSegmentos(segmentosIniciales);

  if (sesion.estado.modo === 'cargando') {
    return <CargaSeccion key={`${seccionInicial}:${panelInicial ?? ''}`} seccion={seccionInicial} panel={panelInicial} />;
  }

  if (sesion.estado.modo === 'anonimo') {
    return (
      <Suspense fallback={<PantallaCarga etiqueta="tu cuenta" />}>
        <LoginPanel sesion={sesion} tema={tema} onCambiarTema={setTema} />
      </Suspense>
    );
  }

  const cuenta = { email: sesion.estado.email, onSalir: () => void sesion.salir() };

  return (
    <LukAppPanel
      // Remounts on account change, so one user's data can never be left on
      // screen under another's session.
      key={sesion.estado.userId}
      userId={sesion.estado.userId}
      cuenta={cuenta}
      tema={tema}
      onCambiarTema={setTema}
      onBack={onBack}
      esAdmin={esAdmin}
      permitirConsolaEnProduccion={permitirConsolaEnProduccion}
    />
  );
};

interface LukAppPanelProps {
  /** Null in local mode, where storage is this device's IndexedDB. */
  userId: string | null;
  cuenta?: { email: string; onSalir: () => void };
  tema: Tema;
  onCambiarTema: (tema: Tema) => void;
  onBack?: () => void;
  esAdmin?: boolean;
  permitirConsolaEnProduccion?: boolean;
}

const LukAppPanel: React.FC<LukAppPanelProps> = ({
  userId,
  cuenta,
  tema,
  onCambiarTema,
  onBack,
  esAdmin,
  permitirConsolaEnProduccion,
}) => {
  // Dónde vive el libro y si hay conexión (ver panel/useRepositorioLukApp).
  const { migracionLista, enLinea, repositorio } = useRepositorioLukApp(userId);

  const almacen = useAlmacen(repositorio, migracionLista);

  // Vuelve a leer cada vez que regresas a la app. Sin esto, la app instalada en
  // la pantalla de inicio se queda con la foto del momento en que se abrió, y
  // lo que anotaste en el computador no aparece hasta cerrarla del todo.
  //
  // Va activo SIEMPRE, también sin cuenta. Con cuenta, el otro escritor es otro
  // aparato; sin cuenta, es otra pestaña del mismo navegador, que comparte la
  // misma base local. Dos pestañas abiertas mostrando saldos distintos es el
  // mismo problema, y leer de la base local no cuesta ni un viaje a internet.
  useSincronizacion({ activo: true, recargar: almacen.recargar, insistir: almacen.cambiosPendientes > 0 });
  const { mostrarAhorro, setMostrarAhorro } = useMostrarAhorro();
  const { mostrarEfectivoSeparado, setMostrarEfectivoSeparado } = useMostrarEfectivoSeparado();
  const { mostrarDecisiones, setMostrarDecisiones } = useMostrarDecisiones();
  const { mostrarProximosPagos, setMostrarProximosPagos } = useMostrarProximosPagosInicio();
  const { modoPrivacidad, alternarPrivacidad } = useModoPrivacidad();
  const onboarding = useOnboarding();
  const gmf = useAjustesGmf();
  const periodoAjustes = useAjustesPeriodo();
  const presupuestoAjustes = useAjustesPresupuesto();
  const novedades = useNovedades();
  // La novedad solo se descarga cuando hay algo que contar, y viene sola: el
  // plugin de vite.config.ts la saca de novedades.ts sin el historial completo.
  const [novedadActual, setNovedadActual] = useState<Novedad | null>(null);
  useEffect(() => {
    if (!novedades.hayNovedad) return;
    let vigente = true;
    void import('virtual:novedad-actual').then(({ NOVEDAD_ACTUAL }) => {
      if (vigente) setNovedadActual(NOVEDAD_ACTUAL);
    });
    return () => { vigente = false; };
  }, [novedades.hayNovedad]);
  const { cuentaFavoritaId, setCuentaFavorita } = useCuentaFavorita();
  const { transacciones, cajitas, cajitaMovimientos, categorias } = almacen.datos;

  const vocabularioDictado = useMemo(
    () => vocabularioParaDictado(cajitas, categorias, almacen.datos.contactos),
    [cajitas, categorias, almacen.datos.contactos],
  );

  const [pending, setPending] = useState<ParsedTransaction | null>(null);
  const [multiPending, setMultiPending] = useState<ParsedTransaction[] | null>(null);
  const [comandoPorVoz, setComandoPorVoz] = useState<ComandoVoz | null>(null);
  const [disparoDictado, setDisparoDictado] = useState(0);
  const [editando, setEditando] = useState<Transaction | null>(null);
  const [analizando, setAnalizando] = useState<Transaction | null>(null);
  const {
    ruta, ir, segmentos, section, setSection,
    enBeneficiosPremium, regresoDeBeneficios, abrirBeneficiosPremium, cerrarBeneficiosPremium,
  } = useNavegacionLukApp();
  const [mostrarReporte, setMostrarReporte] = useState(false);
  const [mostrarPlanesPremium, setMostrarPlanesPremium] = useState(false);
  const [esPrimeraPrueba, setEsPrimeraPrueba] = useState(false);
  const guia = useGuiaApp();

  /* CUÁNDO SALE LA GUÍA
     El recorrido básico espera a que termine la bienvenida: mientras esa está
     abierta tapa la pantalla entera, así que iluminar el saldo por debajo no
     señalaría nada. También espera a estar en Inicio, que es donde vive todo
     lo que señala. Después, los globos de cada sitio salen solos la primera
     vez que se entra, y solo cuando el básico ya pasó — llegar a Dinero con dos
     capas de explicación encima es exactamente lo que se quería evitar. */
  const guiaBasicaAbierta = onboarding.terminado && !guia.basicaVista && section === 'inicio';
  /* Vive aquí y no dentro de la guía: si alguien la usa para anotar de verdad,
     la hoja de anotar la desmonta, y al volver debe seguir donde iba. */
  const [pasoGuia, setPasoGuia] = useState(0);
  const pasoDeSeccion = PASOS_POR_SECCION[section];
  const guiaSeccionAbierta =
    onboarding.terminado &&
    guia.basicaVista &&
    pasoDeSeccion !== undefined &&
    !guia.seccionesVistas.includes(section);

  // La hoja de anotar se dibuja encima, sin bloquear el scroll de detrás, así
  // que al cerrarse devuelve la página donde estuviera. Al volver de anotar lo
  // que se quiere ver es el total y el movimiento recién guardado, y los dos
  // están arriba del todo.
  const cerrarCaptura = useCallback(() => {
    setPending(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const today = bogotaDate();
  const thisMonth = monthKey(today);

  const { bonosRacha } = useRachaPanel(userId, transacciones, today, migracionLista && !almacen.cargando);
  const {
    month, setMonth, maxMonth, etiquetaPeriodoActivo, mesCalendarioActivo, totals, gastos, ingresos, delMes,
  } = usePeriodoActivo(transacciones, today, thisMonth, periodoAjustes);

  const destinosDeTransferencia = useMemo(() => destinosDeTransferenciaDe(cajitas), [cajitas]);
  const cuentasParaElegir = useMemo(() => cuentasParaElegirDe(cajitas), [cajitas]);
  const cuentasParaMovimientos = useMemo(() => cuentasParaMovimientosDe(cajitas), [cajitas]);

  // Computed once for the visible month rather than per row: each check scans
  // the whole ledger, so doing it inside the list would repeat that scan for
  // every movement on screen.
  const conSenal = useMemo(() => {
    const indice = crearIndiceSenales(transacciones);
    return new Set(delMes.filter((t) => senalesConIndice(t, indice).length > 0).map((t) => t.id));
  }, [delMes, transacciones]);

  // Aprendido de todo el libro, no del mes visible: lo que archivaste en junio
  // también enseña. Se recalcula solo cuando cambian los movimientos, no en cada
  // tecla — el parseo ocurre al enviar, no mientras se escribe.
  const lexico = useMemo(() => aprenderDe(transacciones), [transacciones]);

  const saldosCajitas = useMemo(
    () => saldosPorCajita(cajitaMovimientos, transacciones, idsPasivos(cajitas)),
    [cajitas, cajitaMovimientos, transacciones],
  );
  const cajitasBalances = useMemo(
    () => Object.fromEntries(saldosCajitas),
    [saldosCajitas],
  );

  const handleSubmit = (text: string) => {
    const comando = parseComandoVoz(text, cajitas);
    if (comando) {
      setComandoPorVoz(comando);
      return;
    }
    const parseados = parseMultipleTransactions(text, cuentasParaMovimientos, categorias, lexico, transacciones);
    if (parseados.length > 1) {
      setMultiPending(parseados);
      return;
    }
    if (parseados.length === 1) {
      const parseado = parseados[0];
      // Si dictó la descripción («descripción regalo de mi pa»), esa manda.
      const quien = parseado.instrucciones?.descripcion ? null : contactoPorApodo(text, almacen.datos.contactos);
      setPending(quien ? { ...parseado, description: quien.nombre } : parseado);
    }
  };

  const handleSave = async (draft: ConfirmDraft, esPrueba = false) => {
    const id = nuevoId('tx');
    try {
      const correcto = await almacen.agregarTransaccion({
      id,
      kind: draft.kind,
      amountCop: draft.amountCop,
      category: draft.category,
      description: draft.description,
      occurredOn: draft.occurredOn || bogotaDate(),
      cuentaId: draft.cuentaId,
      rawTranscript: draft.rawTranscript,
      cuotasTotal: draft.cuotasTotal ?? null,
      cuotaCop: draft.cuotaCop ?? null,
      createdAt: new Date().toISOString(),
      });
      if (!correcto) return false;
    } catch (error) {
      console.error('Error al guardar el movimiento:', error);
      setGuardado({ id: 'error', texto: 'No se pudo guardar el movimiento', aviso: 'Revisa la conexión e inténtalo de nuevo.', permitirDeshacer: false, esError: true });
      return false;
    }
    // Jump back to the period the entry landed in, so a save is never invisible
    // because the user was browsing an older period.
    const finalDate = draft.occurredOn || bogotaDate();
    setMonth(claveDePeriodo(finalDate, periodoAjustes.periodo));
    cerrarCaptura();

    // El aviso de "quedó guardado", con Deshacer.
    const anomalia = analizarAnomalias(transacciones, draft.category, draft.amountCop);
    setGuardado({
      id,
      texto: esPrueba
        ? '✨ ¡Primer movimiento de prueba guardado!'
        : `${draft.description} · ${formatCop(draft.amountCop)}`,
      detalle: detalleDeGuardado(draft.cuentaId),
      aviso: esPrueba
        ? 'Fue un registro de prueba. Puedes modificarlo o eliminarlo en la pestaña "Movimientos".'
        : anomalia?.esAnomalía
        ? `Más de lo normal — sueles gastar ${formatCop(anomalia.promedio)} aquí.`
        : null,
    });
    return true;
  };

  const handleUpdate = async (draft: ConfirmDraft) => {
    if (!editando) return;
    // La fecha solo cambia si el selector devolvió una; si no, se respeta la
    // que ya tenía. Nunca se borra por accidente.
    const occurredOn = draft.occurredOn ?? editando.occurredOn;
    try {
      const correcto = await almacen.actualizarTransaccion({
      ...editando,
      kind: draft.kind,
      amountCop: draft.amountCop,
      category: draft.category,
      description: draft.description,
      cuentaId: draft.cuentaId,
      occurredOn,
      });
      if (!correcto) return false;
    } catch (error) {
      console.error('Error al actualizar el movimiento:', error);
      setGuardado({ id: 'error', texto: 'No se pudo actualizar el movimiento', aviso: 'Revisa la conexión e inténtalo de nuevo.', permitirDeshacer: false, esError: true });
      return false;
    }
    // Si el día se movió a otro período, la fila desaparecería del período en
    // pantalla. Saltar al período donde quedó evita que la edición parezca
    // haber borrado el movimiento — el mismo motivo por el que guardar salta
    // al período de hoy.
    setMonth(claveDePeriodo(occurredOn, periodoAjustes.periodo));
    setEditando(null);
    return true;
  };

  const [capa, setCapa] = useState<Capa>(null);
  const [filtro, setFiltro] = useState<Filtro>(FILTRO_VACIO);
  // Built here as well as in the provider: the filter runs outside the tree the
  // provider wraps, and searching by category name needs the same resolution the
  // rows are drawn with.
  const catalogoActual = useMemo(() => hacerCatalogo(categorias), [categorias]);
  const sinFiltro = !filtroActivo(filtro);

  // The month is in charge until something is being searched for, and then the
  // search takes over the whole ledger. Anything else would mean stepping back
  // through the calendar to find one movement, which is the job a search box
  // exists to remove.
  const visibles = useMemo(
    () => (sinFiltro ? (capa === 'buscar' ? transacciones : delMes) : filtrarMovimientos(transacciones, filtro, catalogoActual)),
    [sinFiltro, capa, delMes, transacciones, filtro, catalogoActual],
  );

  // ---------------------------------------------------------------- capas ---
  // Las cosas que se abren ENCIMA de la pantalla, no en vez de ella. Antes casi
  // todas eran secciones con su propio puesto en el menú; ahora son capas, que
  // es lo que siempre fueron: sitios de los que uno sale, no en los que vive.
  const panelAjustes = panelDeSegmentos(segmentos);
  const setPanelAjustes = useCallback(
    (panel: PanelAjustes | null) => ir(panel ? `${BASE_LUKAPP}${rutaDePanel(panel, section)}` : `${BASE_LUKAPP}/${section === 'inicio' ? 'app' : section}`),
    [ir, section],
  );
  // Qué grupo de "Dinero" se abrió. La lista de Dinero es solo el resumen; las
  // acciones de verdad (crear, transferir, aportar, abonar) siguen viviendo en
  // las vistas de siempre, que se abren desde aquí. Así la pantalla nueva es
  // más limpia sin que se pierda nada de lo que la app sabía hacer.
  const [panelDinero, setPanelDinero] = useState<'cuenta' | 'cajita' | 'deuda' | 'tarjeta' | null>(null);
  const [panelDineroCajitaId, setPanelDineroCajitaId] = useState<string | null>(null);
  const cuentaDeImportacion = useRef<string | null>(null);
  useEffect(() => {
    if (panelAjustes === 'extractos') {
      cuentaDeImportacion.current = new URLSearchParams(window.location.search).get('cuenta');
      return;
    }
    const anterior = cuentaDeImportacion.current;
    cuentaDeImportacion.current = null;
    if (anterior && panelAjustes === null && section === 'dinero' && cajitas.some((c) => c.id === anterior)) {
      setPanelDineroCajitaId(anterior);
      setPanelDinero('cuenta');
    }
  }, [panelAjustes, section, ruta, cajitas]);
  const [detalle, setDetalle] = useState<Transaction | null>(null);
  const [guardado, setGuardado] = useState<Guardado | null>(null);
  const [vistaPreviaPremium, setVistaPreviaPremium] = useState(false);
  const [vistaPreviaRegalo, setVistaPreviaRegalo] = useState(false);

  // Repetir no escribe a ciegas: abre la captura con los datos del último
  // movimiento y la fecha de hoy. La persona todavía ve y confirma todo antes
  // de que el libro cambie, como en cualquier otro registro.
  const repetirMovimiento = useCallback((tx: Transaction) => {
    const base = comoParseado(tx);
    setPending({ ...base, raw: '' });
  }, []);

  const nombreDeCuenta = (id: string | null) =>
    id === null ? null : (cajitas.find((c) => c.id === id)?.nombre ?? null);

  const detalleDeGuardado = (id: string | null): string => {
    const cuenta = cajitas.find((item) => item.id === id);
    if (!cuenta) return 'Guardado en tu historial · sin cambiar un saldo';
    return cuenta.tipo === 'tarjeta'
      ? `Registrado en ${cuenta.nombre} · cupo actualizado`
      : `Guardado en ${cuenta.nombre} · saldo actualizado`;
  };

  useConsolaDeVistas({
    setPending, setMultiPending, setComandoPorVoz, setEditando, setAnalizando, setDetalle, setCapa,
    setPanelAjustes, setPanelDinero, setPanelDineroCajitaId, setMostrarReporte, setGuardado,
    setVistaPreviaPremium, setVistaPreviaRegalo, abrirBeneficiosPremium, categorias, permitirConsolaEnProduccion,
  });

  const confirmarComandoVoz = async (comando: ComandoVozConfirmado) => {
    if (comando.tipo === 'transferencia') {
      if (await almacen.transferirEntreCuentas(comando) === false) return;
      setGuardado({
        id: 'operacion-voz',
        texto: `Transferiste ${formatCop(comando.montoCop)}`,
        aviso: `${nombreDeCuenta(comando.origenId)} → ${nombreDeCuenta(comando.destinoId)}`,
        permitirDeshacer: false,
      });
    } else if (comando.tipo === 'abono') {
      if (await almacen.abonarDeuda(comando) === false) return;
      setGuardado({
        id: 'operacion-voz',
        texto: `Abonaste ${formatCop(comando.montoCop)}`,
        aviso: `${nombreDeCuenta(comando.cuentaId)} → ${nombreDeCuenta(comando.deudaId)}`,
        permitirDeshacer: false,
      });
    } else if (comando.tipo === 'saldo') {
      if (await almacen.fijarSaldo(comando.cajitaId, comando.saldoCop, 'Saldo actualizado por voz') === false) return;
      setGuardado({
        id: 'operacion-voz',
        texto: `${nombreDeCuenta(comando.cajitaId)} quedó en ${formatCop(comando.saldoCop)}`,
        permitirDeshacer: false,
      });
    } else {
      const correcto = await almacen.registrarMovimiento({
        cajitaId: comando.cajitaId,
        kind: 'rendimiento',
        deltaCop: comando.montoCop,
        occurredOn: comando.occurredOn,
        nota: 'Rendimiento registrado por voz',
      });
      if (correcto === false) return;
      setGuardado({
        id: 'operacion-voz',
        texto: `Rendimiento de ${formatCop(comando.montoCop)}`,
        aviso: nombreDeCuenta(comando.cajitaId),
        permitirDeshacer: false,
      });
    }
    setComandoPorVoz(null);
  };

  // Si el usuario marcó una cuenta favorita, se usa esa. Si no, se queda en null para preguntar antes de guardar.
  const cuentaPorDefecto = cuentaFavoritaId;

  const {
    asesorPromptInicial, setAsesorPromptInicial, handleConsultarTipEnAsesor, contextoFinanciero,
    cargandoIa, refrescarInsights, tieneInsightsIa, tieneAsesorIa, esPremium, paraTi, resumenPremium,
    abrirResumenPremium, patrimonioCop, saldoEfectivoCop, saldoCuentasSinEfectivoCop,
  } = useInteligenciaPanel({
    almacen, today, periodoAjustes, transacciones, mesCalendarioActivo, catalogoActual, presupuestoAjustes, setSection,
  });

  if (!migracionLista || almacen.cargando) {
    return <CargaSeccion key={`${section}:${panelAjustes ?? ''}`} seccion={section} panel={panelAjustes} />;
  }

  if (almacen.error && Object.values(almacen.datos).every((lista) => lista.length === 0)) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[var(--fin-bg)] p-6 text-[var(--fin-ink)]">
        <section className="max-w-md text-center" role="alert">
          <h1 className="text-xl font-semibold">No pudimos cargar tus cuentas</h1>
          <p className="mt-3 text-[var(--fin-ink-soft)]">Revisa la conexión y vuelve a intentarlo. Tus datos no se han reemplazado por saldos en cero.</p>
          <button type="button" className="mt-6 rounded-full bg-[var(--fin-accent)] px-6 py-3 text-[var(--fin-on-accent)]" onClick={() => window.location.reload()}>Volver a cargar</button>
        </section>
      </main>
    );
  }

  const nadaEncima =
    pending === null &&
    multiPending === null &&
    comandoPorVoz === null &&
    editando === null &&
    analizando === null &&
    capa === null &&
    panelAjustes === null &&
    !enBeneficiosPremium;
  const ningunModalAbierto = nadaEncima && !guiaBasicaAbierta;
  const guiaPuedeSalir = nadaEncima && !detalle && !mostrarReporte && panelDinero === null;
  // El regalo no exige estar en Inicio ni excluye a admins: a cualquiera le
  // pueden regalar Premium. Solo espera a que no haya nada más encima.
  const puedeMostrarRegaloPremium =
    userId !== null &&
    cuenta !== undefined &&
    onboarding.terminado &&
    !guiaSeccionAbierta &&
    ningunModalAbierto;
  const puedeMostrarInvitacionPremium =
    userId !== null &&
    cuenta !== undefined &&
    !esAdmin &&
    section === 'inicio' &&
    onboarding.terminado &&
    !guiaSeccionAbierta &&
    ningunModalAbierto;

  return (
    <CatalogoProvider categorias={categorias}>
      <LukAppShell
        section={section}
        onSectionChange={setSection}
        onBack={onBack}
        onRefrescar={almacen.recargar}
        habilitarRefresco={ningunModalAbierto}
        accion={
          /* `nadaEncima` y no `ningunModalAbierto`: la guía señala estos botones,
             así que con ella abierta tienen que estar. */
          section === 'asesor' || section === 'ajustes' || !nadaEncima ? null : (
            <BotonAnotar
              esPremium={esPremium}
              onDictado={handleSubmit}
              onManual={() => setPending(movimientoEnBlanco())}
              onBuscar={() => setCapa('buscar')}
              autoStartTrigger={disparoDictado}
              vocabulario={vocabularioDictado}
            />
          )
        }
      >
        <LimiteErrorCarga key={`${section}:${panelAjustes ?? ''}`} seccion={section} panel={panelAjustes}>
        <Suspense fallback={<CargaSeccion key={`${section}:${panelAjustes ?? ''}`} seccion={section} panel={panelAjustes} />}>
        <AvisosEstado enLinea={enLinea} almacen={almacen} />

        {/* Transición entre las 5 secciones principales (Inicio/Dinero/Mes/
 Asesor/Ajustes): el key={section} hace que AnimatePresence trate cada
 cambio de sección como un montaje/desmontaje real, con un pequeño
 slide+fade en vez del corte seco de antes. */}
        <AnimatePresence initial={false}>
        <motion.div
          key={section}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          /* No hay animación de salida: mantener la vista anterior durante
             esos milisegundos hacía que el dashboard destellara al navegar. */
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
        {/* ------------------------------------------------------- 1. Inicio --- */}
        {section === 'inicio' ? (
          <InicioView
            etiquetaPeriodo={etiquetaPeriodoActivo}
            bonosRacha={bonosRacha}
            onCambiarMes={() => setSection('mes')}
            clavePeriodo={month}
            maxClavePeriodo={maxMonth}
            onCambiarPeriodo={setMonth}
            periodoAdyacente={(clave, delta) => periodoAdyacente(clave, delta, periodoAjustes.periodo)}
            etiquetaPeriodoDeClave={(clave) => etiquetaDePeriodo(clave, periodoAjustes.periodo)}
            onBuscar={() => setCapa('buscar')}
            onAjustes={() => setSection('ajustes')}
            patrimonioCop={patrimonioCop}
            gastosCop={totals.gastos}
            ingresosCop={totals.ingresos}
            onVerMes={() => setSection('mes')}
            onVerPagos={() => setSection('calendario')}
            obligaciones={contextoFinanciero.obligaciones}
            movimientos={delMes}
            historial={transacciones}
            conSenal={conSenal}
            onAbrirMovimiento={setDetalle}
            onRepetirMovimiento={repetirMovimiento}
            onEditarMovimiento={setEditando}
            insights={paraTi}
            cargandoIa={cargandoIa}
            onRefrescarInsights={tieneInsightsIa ? refrescarInsights : undefined}
            onConsultarAsesor={handleConsultarTipEnAsesor}
            mostrarEfectivoSeparado={mostrarEfectivoSeparado}
            saldoEfectivoCop={saldoEfectivoCop}
            saldoCuentasSinEfectivoCop={saldoCuentasSinEfectivoCop}
            modoPrivacidad={modoPrivacidad}
            onTogglePrivacidad={alternarPrivacidad}
            today={today}
            novedad={novedades.hayNovedad ? novedadActual : null}
            onCerrarNovedad={() => novedades.marcarVista()}
            onAnotar={() => setPending(movimientoEnBlanco())}
            liquidez={contextoFinanciero.liquidez}
            entrada={{ ...almacen.datos, hoy: today, periodo: periodoAjustes.periodo }}
            mostrarDecisiones={mostrarDecisiones}
            mostrarProximosPagos={mostrarProximosPagos}
            resumenPremium={resumenPremium}
            onVerResumenPremium={abrirResumenPremium}
          />
        ) : null}

        {/* ------------------------------------------------------- 2. Dinero --- */}
        {section === 'dinero' ? (
          <DineroView
            cabecera={<CabeceraDinero periodo={month} opciones={Array.from({ length: 13 }, (_, i) => {
              const clave = periodoAdyacente(maxMonth, -i, periodoAjustes.periodo);
              return { clave, etiqueta: etiquetaDePeriodo(clave, periodoAjustes.periodo) };
            })} onPeriodo={setMonth} movimientos={transacciones} bonosRacha={bonosRacha} hoy={today} onAjustes={() => setSection('ajustes')} />}
            onAbrirHerramienta={setPanelAjustes}
            transacciones={transacciones}
            cajitas={cajitas}
            movimientos={cajitaMovimientos}
            mostrarAhorro={mostrarAhorro}
            modoPrivacidad={modoPrivacidad}
            cuentaFavoritaId={cuentaFavoritaId}
            onAbrir={(cajita) => {
              // Las tarjetas se administran exclusivamente en su vista: ahí
              // viven compras, abonos, saldo y configuración, sin un detalle
              // genérico paralelo que parezca una segunda tarjeta distinta.
              setPanelDineroCajitaId(ES_PASIVO[cajita.tipo] ? null : cajita.id);
              setPanelDinero(
                cajita.tipo === 'tarjeta' ? 'tarjeta' : ES_PASIVO[cajita.tipo] ? 'deuda' : cajita.tipo === 'cajita' ? 'cajita' : 'cuenta',
              );
            }}
            onAbrirTarjetas={() => {
              setPanelDineroCajitaId(null);
              setPanelDinero('tarjeta');
            }}
            onCrearAhorro={() => {
              setPanelDineroCajitaId(null);
              setPanelDinero('cajita');
            }}
            onCrear={() => {
              setPanelDineroCajitaId(null);
              setPanelDinero('cuenta');
            }}
          />
        ) : null}

        {/* ---------------------------------------------------------- 3. Mes --- */}
        {section === 'mes' ? (
          <MesView
            onAbrirHerramienta={setPanelAjustes}
            clave={month}
            config={periodoAjustes.periodo}
            maxClave={maxMonth}
            mesCalendario={mesCalendarioActivo}
            hoy={today}
            onCambiarPeriodo={setMonth}
            onAbrirCalendario={() => setSection('calendario')}
            shift={(clave, pasos) => periodoAdyacente(clave, pasos, periodoAjustes.periodo)}
            totals={totals}
            gastos={gastos}
            ingresos={ingresos}
            delMes={delMes}
            transacciones={transacciones}
            onAbrirMovimiento={setDetalle}
            topes={
              <PresupuestosView
                presupuestos={almacen.datos.presupuestos}
                transacciones={transacciones}
                clave={month}
                config={periodoAjustes.periodo}
                hoy={today}
                umbralAlertaPct={presupuestoAjustes.umbralAlertaPct}
                onCambiarUmbralAlerta={presupuestoAjustes.setUmbralAlertaPct}
                alertasActivas={presupuestoAjustes.alertasActivas}
                onCambiarAlertasActivas={presupuestoAjustes.setAlertasActivas}
                onFijar={(categoria, montoCop) =>
                  almacen.fijarPresupuesto(categoria, montoCop)
                }
                onQuitar={(categoria) => almacen.quitarPresupuesto(categoria)}
                onNuevaTransaccion={(categoria) =>
                  setPending({ ...movimientoEnBlanco(), category: categoria })
                }
              />
            }
          />
        ) : null}

        {section === 'calendario' ? <CalendarioFinancieroView contexto={contextoFinanciero} hoy={today} onAñadirPagoFijo={() => setPanelAjustes('recurrentes')} /> : null}

        {/* -------------------------------------------------------- 4. Asesor --- */}
        {section === 'asesor' ? (
          <AsesorView
            transacciones={transacciones}
            cajitas={cajitas}
            cajitasBalances={cajitasBalances}
            disponibleDiarioCop={contextoFinanciero.liquidez.disponibleDiarioCop}
            categorias={categorias}
            lexico={lexico}
            promptInicial={asesorPromptInicial}
            onLimpiarPromptInicial={() => setAsesorPromptInicial(null)}
            entradaFinanciera={{ ...almacen.datos, hoy: today, periodo: periodoAjustes.periodo }}
            contextoParaAsesor={construirContextoParaAsesor(contextoFinanciero)}
            mostrarMarcaPremium={esPremium && tieneAsesorIa}
            onCrearTransaccion={(tx) => {
              setSection('inicio');
              setPending(tx);
            }}
            onFijarPresupuesto={(categoria, montoCop) => almacen.fijarPresupuesto(categoria, montoCop)}
            onCrearMeta={(meta) => almacen.crearMeta(meta)}
            onIrASeccion={(seccion) => setSection(seccion)}
          />
        ) : null}

        {/* ------------------------------------------------------ 5. Ajustes --- */}
        {section === 'ajustes' ? (
          <AjustesView
            onBuscarFunciones={() => setCapa('buscar')}
            onAbrir={setPanelAjustes}
            temaToggle={<TemaToggle tema={tema} onCambiar={onCambiarTema} />}
            cuenta={cuenta}
            mostrarAhorro={mostrarAhorro}
            onMostrarAhorro={setMostrarAhorro}
            mostrarEfectivoSeparado={mostrarEfectivoSeparado}
            onMostrarEfectivoSeparado={setMostrarEfectivoSeparado}
            mostrarDecisiones={mostrarDecisiones}
            onMostrarDecisiones={setMostrarDecisiones}
            mostrarProximosPagos={mostrarProximosPagos}
            onMostrarProximosPagos={setMostrarProximosPagos}
            esAdmin={esAdmin}
            esPremium={esPremium}
            onVerPremium={abrirBeneficiosPremium}
            onVolverAVerGuia={() => {
              setPasoGuia(0);
              guia.reiniciar();
              setSection('inicio');
            }}
          />
        ) : null}
        </motion.div>
        </AnimatePresence>

        <AnimatePresence>
        {panelDinero !== null ? (
          <HojaPanel
            titulo={
              panelDineroCajitaId !== null
                ? cajitas.find((c) => c.id === panelDineroCajitaId)?.nombre ?? ''
                : panelDinero === 'tarjeta'
                  ? 'Tarjetas de crédito'
                  : panelDinero === 'deuda'
                  ? 'Tarjetas y deudas'
                  : panelDinero === 'cajita'
                    ? 'Ahorros'
                    : 'Cuentas'
            }
            onCerrar={() => {
              setPanelDinero(null);
              setPanelDineroCajitaId(null);
            }}
          >
            {/* Si hay un ID específico, mostrar detalle de una sola cajita */}
            <ContenidoHojaDinero
              panelDinero={panelDinero}
              panelDineroCajitaId={panelDineroCajitaId}
              setPanelDinero={setPanelDinero}
              ir={ir}
              almacen={almacen}
              cajitas={cajitas}
              cajitaMovimientos={cajitaMovimientos}
              transacciones={transacciones}
              cuentaFavoritaId={cuentaFavoritaId}
              setCuentaFavorita={setCuentaFavorita}
              destinosDeTransferencia={destinosDeTransferencia}
              cuentasParaElegir={cuentasParaElegir}
            />
          </HojaPanel>
        ) : null}
        </AnimatePresence>

        {/* ------------------------------------------- los paneles de Ajustes ---
 Cada uno se abre a pantalla completa encima de la lista. Antes eran
 pestañas escondidas tras `hidden lg:grid`, y por eso cuatro de ellos
 no existían en el celular. */}
        <AnimatePresence>
        {panelAjustes !== null ? (
          <HojaPanel
            titulo={PANELES_AJUSTES.find((p) => p.id === panelAjustes)?.label ?? ''}
            onCerrar={() => {
              const cuenta = new URLSearchParams(window.location.search).get('cuenta');
              if (panelAjustes === 'extractos' && cuenta && cajitas.some((c) => c.id === cuenta)) { setPanelDineroCajitaId(cuenta); setPanelDinero('cuenta'); }
              setPanelAjustes(null);
            }}
          >
            <ContenidoPanelAjustes
              panelAjustes={panelAjustes}
              setPanelAjustes={setPanelAjustes}
              almacen={almacen}
              transacciones={transacciones}
              cajitas={cajitas}
              cajitaMovimientos={cajitaMovimientos}
              categorias={categorias}
              cajitasBalances={cajitasBalances}
              contextoFinanciero={contextoFinanciero}
              cuentasParaElegir={cuentasParaElegir}
              gmf={gmf}
              periodoAjustes={periodoAjustes}
              presupuestoAjustes={presupuestoAjustes}
              month={month}
              mesCalendarioActivo={mesCalendarioActivo}
              today={today}
              userId={userId}
              cuenta={cuenta}
              setPending={setPending}
              setDetalle={setDetalle}
              setMostrarReporte={setMostrarReporte}
              abrirBeneficiosPremium={abrirBeneficiosPremium}
            />
          </HojaPanel>
        ) : null}
        </AnimatePresence>

        <AnimatePresence>
        {mostrarPlanesPremium ? (
          <HojaPanel titulo="Planes y precios" onCerrar={() => setMostrarPlanesPremium(false)}>
            <CuentaView
              userId={userId}
              cuenta={cuenta}
              syncError={almacen.error}
              cambiosPendientes={almacen.cambiosPendientes}
              onSincronizar={almacen.recargar}
              onVerBeneficios={abrirBeneficiosPremium}
              soloPlan
            />
          </HojaPanel>
        ) : null}
        </AnimatePresence>

        {/* ------------------------------------------------------- el buscador --- */}
        <AnimatePresence>
        {capa === 'buscar' ? (
          <HojaPanel
            titulo="Buscar"
            onCerrar={() => {
              setCapa(null);
              setFiltro(FILTRO_VACIO);
            }}
          >
            <ContenidoBuscar
              filtro={filtro}
              setFiltro={setFiltro}
              setCapa={setCapa}
              ir={ir}
              visibles={visibles}
              cuentasParaElegir={cuentasParaElegir}
              conSenal={conSenal}
              setDetalle={setDetalle}
              setEditando={setEditando}
              repetirMovimiento={repetirMovimiento}
            />
          </HojaPanel>
        ) : null}
        </AnimatePresence>

        {/* ------------------------------------------------------------ capas --- */}

        {/* La pantalla de anotar. Sigue siendo obligatorio ver el número antes de
 que se guarde — eso no cambió. Lo que cambió es que dejó de parecer un
 formulario. */}
        {pending ? (
          <Captura
            parsed={pending}
            cajitas={cajitas}
            transacciones={transacciones}
            categorias={categorias}
            lexico={lexico}
            cuentaPorDefecto={cuentaPorDefecto}
            esPrimeraPrueba={esPrimeraPrueba}
            onSave={(draft) => {
              const eraPrueba = esPrimeraPrueba;
              setEsPrimeraPrueba(false);
              return handleSave(draft, eraPrueba);
            }}
            onCancel={() => {
              setEsPrimeraPrueba(false);
              cerrarCaptura();
            }}
            onReintentarVoz={pending.raw.trim() ? () => {
              setPending(null);
              setDisparoDictado((actual) => actual + 1);
            } : undefined}
          />
        ) : null}

        {/* Modal de confirmación para dictados/entradas múltiples */}
        {multiPending ? (
          <MultiCapturaModal
            parsedList={multiPending}
            cajitas={cajitas}
            cuentaPorDefecto={cuentaPorDefecto}
            onSaveAll={async (drafts) => {
              const movimientos = drafts.map((draft) => ({
                id: nuevoId('tx'), kind: draft.kind, amountCop: draft.amountCop,
                category: draft.category, description: draft.description,
                occurredOn: draft.occurredOn || bogotaDate(), cuentaId: draft.cuentaId,
                rawTranscript: draft.rawTranscript, cuotasTotal: draft.cuotasTotal ?? null,
                cuotaCop: draft.cuotaCop ?? null, createdAt: new Date().toISOString(),
              }));
              if (!await almacen.importarTransacciones(movimientos)) return;
              setMonth(claveDePeriodo(bogotaDate(), periodoAjustes.periodo));
              setMultiPending(null);
              setGuardado({ id: 'multi', texto: `Se guardaron ${drafts.length} movimientos`, permitirDeshacer: false });
            }}
            onCancel={() => setMultiPending(null)}
          />
        ) : null}

        {detalle ? (
          <DetalleMovimiento
            tx={detalle}
            nombreCuenta={nombreDeCuenta(detalle.cuentaId)}
            onCerrar={() => setDetalle(null)}
            onEditar={(tx) => {
              setDetalle(null);
              setEditando(tx);
            }}
            onAnalizar={(tx) => {
              setDetalle(null);
              setAnalizando(tx);
            }}
            onBorrar={async (id) => {
              const correcto = await almacen.borrarTransaccion(id);
              if (correcto) setDetalle(null);
              return correcto;
            }}
          />
        ) : null}

        {analizando ? (
          <AnalisisMovimiento
            tx={analizando}
            historial={transacciones}
            onCerrar={() => setAnalizando(null)}
          />
        ) : null}

        {/* Editar sigue usando el formulario completo de siempre, con sus seis
 campos. Es lo correcto: al corregir algo uno SÍ quiere ver todo y
 poder tocarlo. Lo que se adelgazó fue el camino de crear, no el de
 arreglar. */}
        {editando ? (
          <ConfirmSheet
            modo="editar"
            parsed={comoParseado(editando)}
            cuentas={cuentasParaElegir}
            cuentaInicial={editando.cuentaId}
            fechaInicial={editando.occurredOn}
            fechaMax={today}
            onSave={handleUpdate}
            onCancel={() => setEditando(null)}
          />
        ) : null}

        {comandoPorVoz ? (
          <Suspense fallback={null}>
          <ConfirmarComandoVoz
            comando={comandoPorVoz}
            cajitas={cajitas}
            saldos={saldosCajitas}
            onConfirmar={confirmarComandoVoz}
            onCancelar={() => setComandoPorVoz(null)}
            onReintentar={() => {
              setComandoPorVoz(null);
              setDisparoDictado((actual) => actual + 1);
            }}
          />
          </Suspense>
        ) : null}

        <AvisoGuardado
          guardado={guardado}
          estado={!almacen.persistente ? 'temporal' : !userId || userId === 'usuario-local-pruebas' ? 'local' : almacen.cambiosPendientes > 0 ? 'pendiente' : 'sincronizado'}
          onDeshacer={async (id) => {
            const correcto = await almacen.borrarTransaccion(id);
            if (correcto) setGuardado(null);
            return correcto;
          }}
          onCerrar={() => setGuardado(null)}
        />

        {/* La bienvenida, una pregunta a la vez. Se decide con una bandera que se
 guarda de verdad, no con `transacciones.length === 0`: así no vuelve a
 aparecer el día que alguien borre su único movimiento. */}
        {!onboarding.terminado ? (
          <Suspense fallback={null}>
          <Onboarding
            onTerminar={async ({ nombre, banco, claseCuenta, saldoCop }) => {
              if (nombre) onboarding.guardarNombre(nombre);
              if (banco) {
                const correcto = await almacen.crearCajita({
                  nombre: banco,
                  icon: 'wallet',
                  tipo: 'cuenta',
                  claseCuenta,
                  metaCop: null,
                  tasaEaPct: null,
                  saldoInicialCop: saldoCop,
                });
                if (correcto === false) return false;
              }
              onboarding.terminar();
              return true;
            }}
          />
          </Suspense>
        ) : null}

        {/* LA GUÍA
            Dos recorridos que nunca coinciden: el básico enseña el mapa una
            sola vez, y el de cada sitio sale al llegar por primera vez. La
            guía solo se enseña si no hay ninguna pantalla ni modal flotante abierto (Captura, Detalle, etc). */}
        {guiaBasicaAbierta && guiaPuedeSalir ? (
          <GuiaApp
            pasos={PASOS_BASICOS}
            pasoInicial={pasoGuia}
            onPaso={setPasoGuia}
            onCerrar={guia.terminarBasica}
          />
        ) : null}

        {guiaSeccionAbierta && pasoDeSeccion && guiaPuedeSalir ? (
          <GuiaApp
            key={section}
            pasos={pasoDeSeccion}
            onCerrar={() => guia.marcarSeccion(section)}
          />
        ) : null}

        {mostrarReporte ? (
          <ReporteFinancieroModal
            abierto
            onCerrar={() => setMostrarReporte(false)}
            mes={mesCalendarioActivo}
            datos={almacen.datos}
            cajitasBalances={cajitasBalances}
            emailUsuario={cuenta?.email}
          />
        ) : null}

        {/* Su propia espera: casi nunca salen y no deben demorar a Inicio. */}
        <Suspense fallback={null}>
        {vistaPreviaRegalo ? (
          <RegaloPremium
            userId={userId ?? 'vista-previa-local'}
            puedeMostrarse
            vistaPrevia={{ id: 1, dias: 30, venceEn: new Date(Date.now() + 30 * 24 * 60 * 60 * 1_000).toISOString(), mensaje: 'Gracias por ayudarnos a probar LukApp. ¡Disfrútalo! 💜' }}
            onCerrar={() => setVistaPreviaRegalo(false)}
            onVerBeneficios={abrirBeneficiosPremium}
          />
        ) : userId && cuenta ? (
          <RegaloPremium
            userId={userId}
            puedeMostrarse={puedeMostrarRegaloPremium}
            onVerBeneficios={abrirBeneficiosPremium}
          />
        ) : null}
        </Suspense>

        <AnimatePresence>
          {enBeneficiosPremium ? (
            <BeneficiosPremium
              onCerrar={cerrarBeneficiosPremium}
              onIrA={(destino) => {
                regresoDeBeneficios.current = null;
                setMostrarPlanesPremium(false);
                if (destino.tipo === 'seccion') setSection(destino.id);
                else setPanelAjustes(destino.id);
              }}
              onVerPlanes={() => {
                cerrarBeneficiosPremium();
                setMostrarPlanesPremium(true);
              }}
            />
          ) : null}
        </AnimatePresence>

        <Suspense fallback={null}>
        {vistaPreviaPremium ? (
          <InvitacionPremium
            userId={userId ?? 'vista-previa-local'}
            puedeMostrarse
            vistaPrevia
            onCerrarVistaPrevia={() => setVistaPreviaPremium(false)}
            onVerOpciones={() => {
              setVistaPreviaPremium(false);
              setMostrarPlanesPremium(true);
            }}
          />
        ) : userId && cuenta && puedeMostrarInvitacionPremium ? (
          <InvitacionPremium
            userId={userId}
            puedeMostrarse={puedeMostrarInvitacionPremium}
            onVerOpciones={() => {
              setMostrarPlanesPremium(true);
            }}
          />
        ) : null}
        </Suspense>
        </Suspense>
        </LimiteErrorCarga>
      </LukAppShell>
    </CatalogoProvider>
  );
};
