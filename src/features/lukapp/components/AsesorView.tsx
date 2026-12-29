import { SelectorApp } from './SelectorApp';
import { SelectorFechaApp } from './SelectorFechaApp';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send,
  User,
  ThumbsUp,
  ThumbsDown,
  Copy,
  Check,
  RotateCcw,
  Volume2,
  VolumeX,
  Share2,
  History,
  Plus,
  X,
  MessageSquareText,
  Mic,
  Sparkles,
  Square,
  Loader2,
} from 'lucide-react';
import { useHapticFeedback } from '../hooks/useHapticFeedback';
import { useAudioFeedback } from '../hooks/useAudioFeedback';
import { useDictation } from '../hooks/useDictation';
import type { Transaction } from '../types';
import { CATEGORY_LABELS } from '../types';
import type { Cajita, Meta } from '../data/modelos';
import { responderAsesor, esRespuestaFallbackAsesor, detectarMovimiento, libroDeConsulta, reconstruirConsultaDeuda, type AsesorContext } from '../lib/asesorBot';
import { consultaPrevia } from '../lib/consultaMovimientos';
import type { EntradaMotorFinanciero } from '../lib/motorFinanciero';
import { simularPregunta } from '../lib/simulacionConversacional';
import type { ContextoParaAsesor } from '../lib/centroInteligenciaFinanciera';
import { VaquitasModal } from './VaquitasModal';
import type { ParsedTransaction } from '../lib/parseTransaction';
import { detectarPropuestaAsesor, type PropuestaAsesor } from '../lib/propuestasAsesor';
import { gastadoEnCategoria } from '../lib/presupuestos';
import { claveDePeriodo } from '../lib/periodo';

import type { LexicoAprendido } from '../lib/aprendizaje';
import { hacerCatalogo, type CategoriaPersonal } from '../categorias';

import { apiUrl, precalentarApi } from '../../../lib/api';
import { RUTA_REPORTE_ASESOR, rutaValoracion, type MotivoReporte } from '../../../lib/reporteAsesor';
import { ReporteRespuesta } from './ReporteRespuesta';
import { obtenerSupabase } from '../data/supabase';
import { bogotaDate, daysBetween, etiquetaConexion, type EstadoConexion } from '../lib/localDate';
import { ES_PASIVO } from '../data/modelos';
import { MascotaLuki } from './landing/MascotaLuki';
import { RespuestaAsesor, ResumenProactivo, SeguimientosAsesor } from '../../../components/RespuestaAsesor';
import { responderAyudaLukApp } from '../../../lib/contextoProductoIA';
import { leerRespuestaVisual, serializarRespuestaVisual, validarBloque, validarHallazgo, validarPropuestaSugerida, validarSeguimientos, type BloqueAsesor, type HallazgoAsesor, type PropuestaSugeridaAsesor, type SeccionAccionAsesor } from '../../../lib/bloquesAsesor';

interface Message {
  id: string;
  role: 'user' | 'bot';
  text: string;
  /** Vista visual que el servidor ya llenó con cifras reales. */
  bloques?: BloqueAsesor[];
  /** Lo que Luki notó del expediente sin que se lo preguntaran. */
  hallazgo?: HallazgoAsesor;
  provider?: string;
  action?: ParsedTransaction;
  actions?: ParsedTransaction[];
  suggestions?: string[];
  propuesta?: PropuestaAsesor;
  propuestaConfirmada?: boolean;
  propuestaGuardando?: boolean;
  propuestaError?: string;
}

interface MemoriaIA {
  id: string;
  clave: string;
  valor: string;
  fuente: 'usuario' | 'inferida';
}

interface ConversacionIA {
  id: string;
  titulo: string;
  recordar: boolean;
  creado_en: string;
  actualizado_en: string;
}

interface MensajePersistido {
  id: string;
  rol: 'user' | 'assistant';
  texto: string;
  proveedor?: string | null;
  util?: boolean | null;
  motivo_valoracion?: string | null;
}

interface AsesorViewProps {
  transacciones: readonly Transaction[];
  cajitas: readonly Cajita[];
  cajitasBalances: Record<string, number>;
  disponibleDiarioCop?: number;
  categorias: readonly CategoriaPersonal[];
  lexico: LexicoAprendido;
  promptInicial?: string | null;
  onLimpiarPromptInicial?: () => void;
  onCrearTransaccion?: (tx: ParsedTransaction) => void;
  onFijarPresupuesto?: (categoria: string, montoCop: number) => Promise<boolean | void>;
  onCrearMeta?: (meta: Omit<Meta, 'id' | 'createdAt' | 'completedAt'>) => Promise<boolean | void>;
  entradaFinanciera?: EntradaMotorFinanciero;
  contextoParaAsesor?: ContextoParaAsesor;
  mostrarMarcaPremium?: boolean;
  onIrASeccion?: (seccion: SeccionAccionAsesor) => void;
}

const nuevoId = () => `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

/** Preguntas de análisis: la IA las responde con cifras reales y gráficas, así
 * que no se contestan con el motor local salvo que la IA falle. */
const PIDE_ANALISIS_IA = /\b(resumen|como voy|como me ves|como ves|finanzas|gastando mucho|analisis|analiza|balance)\b/;
const normalizarPregunta = (texto: string): string => texto
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('es-CO');
const PROBABILIDAD_LENGUA = 0.00001; // 0,001 %
export const PROBABILIDAD_LUKI_LOCO = 0.0001; // 0,01 %: una vez cada diez mil aperturas en promedio.

const IMAGENES_LUKI_ASESOR = [
  { src: '/brand/luki-nutria-saludo-transparente.webp', alt: 'Luki, la mascota de LukApp, saludando' },
  { src: '/brand/luki-leyendo-transparente.webp', alt: 'Luki, la mascota de LukApp, revisando tus números con una lupa' },
  { src: '/brand/luki-escribiendo-transparente.webp', alt: 'Luki, la mascota de LukApp, mirando el celular' },
  { src: '/brand/luki-abierto-transparente.webp', alt: 'Luki, la mascota de LukApp, con los brazos abiertos' },
  { src: '/brand/luki-gesto-chistoso.webp', alt: 'Luki, la mascota de LukApp, con gafas de sol y el pulgar arriba' },
  { src: '/brand/luki-durmiendo-transparente.webp', alt: 'Luki, la mascota de LukApp, durmiendo' },
  { src: '/brand/luki-sorprendida-transparente.webp', alt: 'Luki, la mascota de LukApp, asustada al ver la billetera vacía' },
  { src: '/brand/luki-pensando-transparente.webp', alt: 'Luki, la mascota de LukApp, pensando' },
  { src: '/brand/luki-saltando-transparente.webp', alt: 'Luki, la mascota de LukApp, saltando de alegría' },
  { src: '/brand/luki-timida-transparente.webp', alt: 'Luki, la mascota de LukApp, rascándose la cabeza con timidez' },
  { src: '/brand/luki-bailando.webp', alt: 'Luki, la mascota de LukApp, bailando con audífonos' },
  { src: '/brand/luki-alcancia.webp', alt: 'Luki, la mascota de LukApp, echando una moneda en la alcancía' },
  { src: '/brand/luki-idea.webp', alt: 'Luki, la mascota de LukApp, con una idea' },
  { src: '/brand/luki-preocupada.webp', alt: 'Luki, la mascota de LukApp, preocupada' },
  { src: '/brand/luki-relajada.webp', alt: 'Luki, la mascota de LukApp, relajada con las manos detrás de la cabeza' },
] as const;

/** Las que salen al azar después del saludo. Fuera quedan el gesto chistoso (4) y el baile (10), que son secretos. */
const POSES_COMUNES = [1, 2, 3, 5, 6, 7, 8, 9, 11, 12, 13, 14] as const;

/**
 * El gesto chistoso es el Luki "loco" que el usuario descubre por casualidad,
 * no una pose habitual del asesor. El baile con audífonos queda aún más escondido.
 */
export const elegirIndiceImagenLuki = (azar: number): number => {
  if (azar < PROBABILIDAD_LENGUA) return 10;
  if (azar < PROBABILIDAD_LENGUA + PROBABILIDAD_LUKI_LOCO) return 4;

  const azarComun = (azar - PROBABILIDAD_LENGUA - PROBABILIDAD_LUKI_LOCO)
    / (1 - PROBABILIDAD_LENGUA - PROBABILIDAD_LUKI_LOCO);
  if (azarComun < 0.40) return 0;
  // El resto se reparte parejo: ninguna pose común le gana a otra.
  const indice = Math.min(POSES_COMUNES.length - 1, Math.floor((azarComun - 0.40) / (0.60 / POSES_COMUNES.length)));
  return POSES_COMUNES[indice];
};

const MENSAJE_INICIAL: Message = {
  id: 'init',
  role: 'bot',
  text: '¡Hola! Soy Luki, tu amigo contador. Me alegra verte por aquí. Podemos charlar un momento o revisar tus gastos, balance y metas con calma. ¿Cómo vas?',
};

/** Chips para arrancar una conversación vacía — el punto de entrada más usado. */
const SUGERENCIAS_INICIALES = [
  'Dime mi resumen',
  '¿Cuánto puedo gastar?',
  '¿Debo declarar renta?',
  '¿Pagaré 4x1000 este mes?',
  'Mis suscripciones',
  'Sorpréndeme',
];

const limpiarTextoChat = (t: string): string => {
  if (!t) return '';
  return t
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*/gi, '')
    .replace(/^Here('s| is) a thinking process:[\s\S]*?\n\n/i, '')
    .trim();
};

/** Convierte la respuesta remota en texto seguro para mostrar en el chat. */
const extraerRespuestaIA = (respuesta: unknown): string | null => {
  if (!respuesta || typeof respuesta !== 'object') return null;
  const datos = respuesta as { text?: unknown; offline?: unknown };
  if (datos.offline || typeof datos.text !== 'string') return null;
  const texto = limpiarTextoChat(datos.text);
  return texto || null;
};

const extraerSeguimientosIA = (respuesta: unknown): string[] =>
  validarSeguimientos(respuesta && typeof respuesta === 'object' ? (respuesta as { seguimientos?: unknown }).seguimientos : null);

const extraerPropuestaIA = (respuesta: unknown): PropuestaSugeridaAsesor | null =>
  validarPropuestaSugerida(respuesta && typeof respuesta === 'object' ? (respuesta as { propuesta?: unknown }).propuesta : null);

const extraerHallazgoIA = (respuesta: unknown): HallazgoAsesor | undefined =>
  validarHallazgo(respuesta && typeof respuesta === 'object' ? (respuesta as { hallazgo?: unknown }).hallazgo : null) ?? undefined;

/** Lo que se ve mientras la IA responde. Cambiar de paso hace visible que
 * está trabajando de verdad, en vez de tres puntos quietos un minuto. */
const PASOS_PENSANDO = [
  'Leyendo tu pregunta…',
  'Revisando tus movimientos…',
  'Comparando con tus meses anteriores…',
  'Buscando lo que te conviene saber…',
  'Preparando tu respuesta…',
];

const extraerBloquesIA = (respuesta: unknown): BloqueAsesor[] => {
  const bloques = respuesta && typeof respuesta === 'object' ? (respuesta as { bloques?: unknown }).bloques : null;
  return Array.isArray(bloques)
    ? bloques.map(validarBloque).filter((bloque): bloque is BloqueAsesor => bloque !== null)
    : [];
};

export const AsesorView: React.FC<AsesorViewProps> = ({
  transacciones,
  cajitas,
  cajitasBalances,
  disponibleDiarioCop,
  categorias,
  lexico,
  promptInicial,
  onLimpiarPromptInicial,
  onCrearTransaccion,
  onFijarPresupuesto,
  onCrearMeta,
  entradaFinanciera,
  contextoParaAsesor,
  mostrarMarcaPremium = false,
  onIrASeccion,
}) => {
  const [context, setContext] = useState<AsesorContext>({ ultimoAsunto: null, ultimaFecha: null });
  const [imagenLuki] = useState(() => {
    let ultima = -1;
    try {
      ultima = Number(sessionStorage.getItem('lukapp-ultima-pose-luki'));
    } catch {
      // Algunos navegadores bloquean el almacenamiento; la selección sigue funcionando.
    }

    let indice = elegirIndiceImagenLuki(Math.random());
    for (let intento = 0; indice === ultima && intento < 20; intento += 1) {
      indice = elegirIndiceImagenLuki(Math.random());
    }
    if (indice === ultima) indice = (indice + 1) % IMAGENES_LUKI_ASESOR.length;
    try {
      sessionStorage.setItem('lukapp-ultima-pose-luki', String(indice));
    } catch {
      // La pose actual ya quedó elegida aunque no pueda persistirse.
    }

    // El saludo es la identidad principal del Asesor. Las otras poses son
    // sorpresas ocasionales; el baile con audífonos queda como easter egg auténtico.
    return IMAGENES_LUKI_ASESOR[indice];
  });
  const [messages, setMessages] = useState<Message[]>([MENSAJE_INICIAL]);
  const [conversacionId, setConversacionId] = useState<string | null>(null);
  const [conversaciones, setConversaciones] = useState<ConversacionIA[]>([]);
  const [historialAbierto, setHistorialAbierto] = useState(false);
  const [cargandoConversacion, setCargandoConversacion] = useState(false);
  const [memoria, setMemoria] = useState<MemoriaIA[]>([]);
  const [recordar, setRecordar] = useState(true);
  const [input, setInput] = useState('');
  const [pensando, setPensando] = useState(false);
  /* Cuál es la respuesta más reciente del asesor: solo esa lleva el rebote de
     Luki al aparecer. */
  const haptic = useHapticFeedback();
  const audio = useAudioFeedback();
  const manejarDictadoFinal = useCallback((texto: string) => {
    const transcripcion = texto.trim();
    if (!transcripcion) return;
    setInput((actual) => [actual.trim(), transcripcion].filter(Boolean).join(' '));
  }, []);
  const dictado = useDictation(manejarDictadoFinal);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [compartidoId, setCompartidoId] = useState<string | null>(null);
  const [hablandoId, setHablandoId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Map<string, 'like' | 'dislike'>>(new Map());
  /** Los 👎 que llegaron con la conversación guardada, y si ya traían motivo. */
  const [reportesPrevios, setReportesPrevios] = useState<Map<string, boolean>>(new Map());
  /** El id con que quedó guardado cada mensaje; null si no se pudo guardar. */
  const idsGuardadosRef = useRef<Map<string, Promise<string | null>>>(new Map());
  /** Las valoraciones se mandan de a una: dos toques seguidos no pueden llegar al revés. */
  const colaValoracionesRef = useRef<Promise<unknown>>(Promise.resolve());
  const [conexion, setConexion] = useState<EstadoConexion>('despertando');
  const [intentandoDespertar, setIntentandoDespertar] = useState(false);
  const [modalVaquitasAbierto, setModalVaquitasAbierto] = useState(false);
  const [errorIA, setErrorIA] = useState<string | null>(null);
  const [textoParaReintentar, setTextoParaReintentar] = useState<string | null>(null);
  const [validandoSesion, setValidandoSesion] = useState(false);
  const [pasoPensando, setPasoPensando] = useState(0);
  /** La respuesta que se está escribiendo en pantalla en este momento. */
  const [escribiendoId, setEscribiendoId] = useState<string | null>(null);
  const [resumenProactivo, setResumenProactivo] = useState<HallazgoAsesor[]>([]);
  useEffect(() => {
    if (!pensando) {
      setPasoPensando(0);
      return;
    }
    const intervalo = window.setInterval(() => {
      setPasoPensando((paso) => Math.min(paso + 1, PASOS_PENSANDO.length - 1));
    }, 1_800);
    return () => window.clearInterval(intervalo);
  }, [pensando]);

  // Al abrir, Luki cuenta primero lo que notó. Es un cálculo sobre los datos,
  // sin IA: si falla o no hay sesión, la pantalla queda como siempre.
  useEffect(() => {
    let vigente = true;
    void (async () => {
      try {
        const cliente = obtenerSupabase();
        const sesion = cliente ? (await cliente.auth.getSession()).data.session : null;
        if (!sesion?.access_token) return;
        const respuesta = await fetch(apiUrl('/api/asesor/resumen-proactivo'), { headers: { Authorization: `Bearer ${sesion.access_token}` } });
        if (!respuesta.ok) return;
        const datos = (await respuesta.json()) as { hallazgos?: unknown };
        const hallazgos = (Array.isArray(datos.hallazgos) ? datos.hallazgos : [])
          .map(validarHallazgo)
          .filter((hallazgo): hallazgo is HallazgoAsesor => hallazgo !== null)
          .slice(0, 3);
        if (vigente) setResumenProactivo(hallazgos);
      } catch {
        // Sin resumen no pasa nada: siguen los botones de siempre.
      }
    })();
    return () => { vigente = false; };
  }, []);
  const endRef = useRef<HTMLDivElement>(null);
  const historialRef = useRef<HTMLElement>(null);
  const peticionIARef = useRef<AbortController | null>(null);
  const cancelacionIARef = useRef<'salida' | 'tiempo' | null>(null);
  const conversacionIdRef = useRef<string | null>(null);
  const creandoConversacionRef = useRef<Promise<string | null> | null>(null);

  useEffect(() => {
    if (!historialAbierto) return;
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const foco = historialRef.current?.querySelector<HTMLElement>('button:not([disabled])');
    const cerrarConEscape = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        setHistorialAbierto(false);
      }
    };
    document.addEventListener('keydown', cerrarConEscape);
    requestAnimationFrame(() => foco?.focus());
    return () => {
      document.removeEventListener('keydown', cerrarConEscape);
      anterior?.focus();
    };
  }, [historialAbierto]);

  useEffect(() => () => {
    cancelacionIARef.current = 'salida';
    peticionIARef.current?.abort();
    peticionIARef.current = null;
  }, []);

  const cabecerasIA = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const cliente = obtenerSupabase();
    const session = cliente ? (await cliente.auth.getSession()).data.session : null;
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
    return headers;
  }, []);

  const cargarConversacion = async (conversacion: ConversacionIA, cerrarHistorial = true) => {
    setCargandoConversacion(true);
    try {
      const headers = await cabecerasIA();
      const respuesta = await fetch(apiUrl(`/api/asesor/conversaciones/${conversacion.id}/mensajes`), { headers });
      if (!respuesta.ok) throw new Error('No se pudo abrir la conversación.');
      const guardados = ((await respuesta.json()).mensajes ?? []) as MensajePersistido[];
      const recuperados: Message[] = guardados.map((mensaje) => {
        const visual = mensaje.rol === 'assistant' ? leerRespuestaVisual(mensaje.texto) : null;
        return {
          id: mensaje.id,
          role: mensaje.rol === 'assistant' ? 'bot' : 'user',
          text: visual?.texto ?? mensaje.texto,
          bloques: visual?.bloques,
          hallazgo: visual?.hallazgo,
          suggestions: visual?.seguimientos,
          provider: mensaje.proveedor ?? undefined,
        };
      });
      setMessages(recuperados.length > 0 ? recuperados : [MENSAJE_INICIAL]);
      const valorados = guardados.filter((mensaje) => typeof mensaje.util === 'boolean');
      setFeedback(new Map(valorados.map((mensaje) => [mensaje.id, mensaje.util ? 'like' : 'dislike'])));
      setReportesPrevios(new Map(valorados.filter((mensaje) => !mensaje.util).map((mensaje) => [mensaje.id, Boolean(mensaje.motivo_valoracion)])));
      idsGuardadosRef.current = new Map(guardados.map((mensaje) => [mensaje.id, Promise.resolve(mensaje.id)]));
      conversacionIdRef.current = conversacion.id;
      setConversacionId(conversacion.id);
      setRecordar(conversacion.recordar !== false);
      setContext({
        ultimoAsunto: null,
        ultimaFecha: null,
        conversacionDeuda: reconstruirConsultaDeuda(
          recuperados.filter((mensaje) => mensaje.role === 'user').map((mensaje) => mensaje.text),
          cajitas,
          cajitasBalances,
          transacciones,
        ),
      });
      if (cerrarHistorial) setHistorialAbierto(false);
    } catch {
      mostrarToast('No pudimos abrir esa conversación.');
    } finally {
      setCargandoConversacion(false);
    }
  };

  const nuevaConversacion = () => {
    conversacionIdRef.current = null;
    creandoConversacionRef.current = null;
    setConversacionId(null);
    setMessages([MENSAJE_INICIAL]);
    setContext({ ultimoAsunto: null, ultimaFecha: null });
    setInput('');
    setHistorialAbierto(false);
  };

  useEffect(() => {
    let activo = true;
    const cargarPersistencia = async () => {
      try {
        const headers = await cabecerasIA();
        const [memoriaRes, conversacionesRes] = await Promise.all([
          fetch(apiUrl('/api/asesor/memoria'), { headers }),
          fetch(apiUrl('/api/asesor/conversaciones'), { headers }),
        ]);
        if (!activo) return;
        if (memoriaRes.ok) setMemoria((await memoriaRes.json()).memoria ?? []);
        if (conversacionesRes.ok) {
          const conversacionesCargadas = ((await conversacionesRes.json()).conversaciones ?? []) as ConversacionIA[];
          setConversaciones(conversacionesCargadas);
          // El historial queda listo en segundo plano; cada entrada empieza limpia.
        }
      } catch {
        // El asesor conserva su funcionamiento local aunque no haya sesión o API.
      }
    };
    void cargarPersistencia();
    return () => { activo = false; };
  }, [cabecerasIA]);

  const guardarMensaje = (mensaje: Message): Promise<void> => {
    if (!recordar || !obtenerSupabase()) return Promise.resolve();
    const guardado = persistirMensaje(mensaje);
    idsGuardadosRef.current.set(mensaje.id, guardado);
    return guardado.then(() => undefined);
  };

  const persistirMensaje = async (mensaje: Message): Promise<string | null> => {
    try {
      const headers = await cabecerasIA();
      let id = conversacionIdRef.current;
      if (!id) {
        if (!creandoConversacionRef.current) {
          creandoConversacionRef.current = (async () => {
            const nueva = await fetch(apiUrl('/api/asesor/conversaciones'), { method: 'POST', headers, body: JSON.stringify({ titulo: mensaje.text.slice(0, 70) }) });
            if (!nueva.ok) return null;
            const creada = (await nueva.json()).conversacion as ConversacionIA | undefined;
            if (!creada?.id) return null;
            conversacionIdRef.current = creada.id;
            setConversacionId(creada.id);
            setConversaciones((actuales) => [creada, ...actuales.filter((item) => item.id !== creada.id)]);
            return creada.id;
          })().finally(() => {
            creandoConversacionRef.current = null;
          });
        }
        id = await creandoConversacionRef.current;
      }
      if (!id) return null;
      const guardado = await fetch(apiUrl('/api/asesor/mensajes'), { method: 'POST', headers, body: JSON.stringify({ conversacionId: id, rol: mensaje.role === 'bot' ? 'assistant' : 'user', texto: serializarRespuestaVisual({ texto: mensaje.text, bloques: mensaje.bloques ?? [], seguimientos: mensaje.role === 'bot' ? mensaje.suggestions : undefined, hallazgo: mensaje.hallazgo }), proveedor: mensaje.provider }) });
      if (guardado.ok) {
        const ahora = new Date().toISOString();
        setConversaciones((actuales) => actuales
          .map((item) => item.id === id ? { ...item, actualizado_en: ahora } : item)
          .sort((a, b) => b.actualizado_en.localeCompare(a.actualizado_en)));
        const idMensaje = (await guardado.json())?.id;
        return typeof idMensaje === 'string' ? idMensaje : null;
      }
    } catch {
      // La persistencia nunca debe bloquear una consulta.
    }
    return null;
  };

  const mostrarToast = (mensaje: string) => {
    setToast(mensaje);
    setTimeout(() => {
      setToast((prev) => (prev === mensaje ? null : prev));
    }, 3000);
  };

  const alternarDictado = () => {
    if (dictado.status === 'processing') return;
    if (!dictado.supported) {
      mostrarToast('El micrófono no está disponible en este dispositivo.');
      return;
    }
    haptic.trigger(dictado.status === 'listening' ? 'light' : 'heavy');
    audio.play(dictado.status === 'listening' ? 'click' : 'warning');
    if (dictado.status === 'listening') dictado.stop();
    else dictado.start();
  };

  // Detener voz si el componente se desmonta o cambia de pestaña
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      // Precargar voces del navegador (en Chrome/Brave cargan asíncronamente)
      window.speechSynthesis.getVoices();
      const onVoicesChanged = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);

      return () => {
        window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
        window.speechSynthesis.cancel();
      };
    }
  }, []);

  /** true solo si el servidor confirmó que lo guardó. */
  const enviarReporte = async (msgId: string, motivo: MotivoReporte): Promise<boolean> => {
    const i = messages.findIndex((m) => m.id === msgId);
    const respuesta = messages[i];
    if (!respuesta) return false;
    const pregunta = messages.slice(0, i).reverse().find((m) => m.role === 'user')?.text;
    try {
      // El 👎 pudo quedar en camino: su motivo tiene que llegar después.
      await colaValoracionesRef.current;
      const mensajeId = await idsGuardadosRef.current.get(msgId);
      const cliente = obtenerSupabase();
      const sesion = cliente ? (await cliente.auth.getSession()).data.session : null;
      const r = await fetch(apiUrl(RUTA_REPORTE_ASESOR), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(sesion ? { Authorization: `Bearer ${sesion.access_token}` } : {}) },
        body: JSON.stringify({ motivo, pregunta, respuesta: respuesta.text, ...(mensajeId ? { mensajeId } : {}) }),
      });
      return r.ok;
    } catch {
      return false;
    }
  };

  const handleFeedback = (msgId: string, tipo: 'like' | 'dislike') => {
    haptic.trigger('selection');
    audio.play('selection');
    const anterior = feedback.get(msgId);
    const nuevo = anterior === tipo ? undefined : tipo;
    const poner = (valor: 'like' | 'dislike' | undefined) => (prev: Map<string, 'like' | 'dislike'>) => {
      const next = new Map(prev);
      if (valor) next.set(msgId, valor);
      else next.delete(msgId);
      return next;
    };
    setFeedback(poner(nuevo));
    setReportesPrevios((prev) => {
      if (!prev.has(msgId)) return prev;
      const next = new Map(prev);
      next.delete(msgId);
      return next;
    });
    // El saludo, y todo lo que se habla sin cuenta, no está guardado: ahí la marca vive en pantalla.
    const guardado = idsGuardadosRef.current.get(msgId);
    if (!guardado) return;
    colaValoracionesRef.current = colaValoracionesRef.current.then(async () => {
      const id = await guardado;
      if (!id) return;
      const llego = await fetch(apiUrl(rutaValoracion(id)), {
        method: 'POST',
        headers: await cabecerasIA(),
        body: JSON.stringify({ util: nuevo ? nuevo === 'like' : null }),
      }).then((r) => r.ok, () => false);
      if (llego) return;
      // Si entretanto cambió de opinión, manda el último toque.
      setFeedback((prev) => (prev.get(msgId) === nuevo ? poner(anterior)(prev) : prev));
      mostrarToast('No se pudo guardar tu valoración.');
    }).catch(() => undefined);
  };

  const handleCopiar = async (msgId: string, texto: string) => {
    try {
      await navigator.clipboard.writeText(limpiarTextoChat(texto));
      setCopiadoId(msgId);
      mostrarToast('✓ Copiado al portapapeles');
      haptic.trigger('light');
      audio.play('click');
      setTimeout(() => {
        setCopiadoId((prev) => (prev === msgId ? null : prev));
      }, 2000);
    } catch {
      mostrarToast('No se pudo copiar el texto.');
    }
  };

  const handleLeerEnVozAlta = (msgId: string, texto: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      mostrarToast('Tu navegador no soporta lectura en voz alta');
      return;
    }

    if (hablandoId === msgId) {
      window.speechSynthesis.cancel();
      setHablandoId(null);
      mostrarToast('Lectura pausada');
      return;
    }

    // Cancelar cualquier audio anterior y reanudar estado
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    const clean = limpiarTextoChat(texto);
    if (!clean) return;

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'es-ES';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    const voces = window.speechSynthesis.getVoices();
    if (voces && voces.length > 0) {
      const vozEs = voces.find((v) => v.lang.toLowerCase().startsWith('es'));
      if (vozEs) utterance.voice = vozEs;
    }

    utterance.onstart = () => {
      setHablandoId(msgId);
      mostrarToast('Leyendo consejo…');
    };

    utterance.onend = () => {
      setHablandoId((prev) => (prev === msgId ? null : prev));
    };

    utterance.onerror = (e) => {
      console.warn('Speech error:', e);
      setHablandoId((prev) => (prev === msgId ? null : prev));
    };

    setHablandoId(msgId);
    window.speechSynthesis.speak(utterance);
    haptic.trigger('light');
    audio.play('click');
  };

  const handleCompartir = async (msgId: string, texto: string) => {
    haptic.trigger('medium');
    audio.play('click');
    const clean = limpiarTextoChat(texto);
    const textoCompartir = `💡 *Consejo de mi Asesor en LukApp*:\n\n"${clean}"\n\n━━━━━━━━━━━━━━━━━━━━\n🚀 Estoy gestionando mis finanzas con *LukApp* (control de gastos por voz, metas y asistente IA).\n👉 Pruébalo gratis en: https://lukapp.app`;

    // Intentar Web Share API nativo si está disponible
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Consejo Financiero · LukApp',
          text: textoCompartir,
          url: 'https://lukapp.app',
        });
        setCompartidoId(msgId);
        mostrarToast('Consejo compartido.');
        setTimeout(() => setCompartidoId((prev) => (prev === msgId ? null : prev)), 2500);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return; // Cancelado por usuario
      }
    }

    // Fallback para computadores o navegadores sin API de compartir
    try {
      await navigator.clipboard.writeText(textoCompartir);
      setCompartidoId(msgId);
      mostrarToast('Consejo copiado para compartir.');
      setTimeout(() => setCompartidoId((prev) => (prev === msgId ? null : prev)), 2500);
    } catch {
      mostrarToast('No se pudo copiar el texto');
    }
  };

  const handleRegenerar = (botMsgId: string) => {
    haptic.trigger('medium');
    audio.play('click');
    const idx = messages.findIndex((m) => m.id === botMsgId);
    if (idx === -1) return;
    for (let i = idx - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        void handleSend(messages[i].text);
        return;
      }
    }
    void handleSend('Dame un resumen de mis finanzas');
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pensando]);

  const handleSendRef = useRef<(texto?: string) => Promise<void>>(async () => {});

  // Si viene un prompt inicial desde un tip o enlace externo, enviarlo de inmediato
  useEffect(() => {
    if (promptInicial && promptInicial.trim()) {
      const texto = promptInicial.trim();
      onLimpiarPromptInicial?.();
      void handleSendRef.current(texto);
    }
  }, [promptInicial, onLimpiarPromptInicial]);

  /**
   * No basta con que una llave exista en Render: el indicador solo se vuelve
   * verde después de que un proveedor responde una comprobación real. El ping
   * ligero se dispara en paralelo para que un Render dormido empiece a arrancar
   * antes de que termine de validarse la sesión.
   */
  const verificarDisponibilidadIA = useCallback(async (
    controladorExterno?: AbortController,
    respetarEstadoPosterior = false,
  ) => {
    const controlador = controladorExterno ?? new AbortController();
    const limite = window.setTimeout(() => controlador.abort(), 60_000);
    setIntentandoDespertar(true);
    setConexion('despertando');
    void precalentarApi();

    try {
      const headers = await cabecerasIA();
      if (controlador.signal.aborted) return;
      const respuesta = await fetch(apiUrl('/api/asesor-ia/disponibilidad'), {
        headers,
        cache: 'no-store',
        signal: controlador.signal,
      });
      if (!respuesta.ok) {
        setConexion((estadoActual) => (
          respetarEstadoPosterior && estadoActual !== 'despertando' ? estadoActual : 'local'
        ));
        return;
      }
      const datos = await respuesta.json();
      setConexion((estadoActual) => (
        respetarEstadoPosterior && estadoActual !== 'despertando'
          ? estadoActual
          : datos?.ia === true ? 'en-linea' : 'local'
      ));
    } catch {
      // El respaldo local sigue siendo útil, pero nunca se presenta como IA.
      if (!controlador.signal.aborted) {
        setConexion((estadoActual) => (
          respetarEstadoPosterior && estadoActual !== 'despertando' ? estadoActual : 'local'
        ));
      }
    } finally {
      window.clearTimeout(limite);
      if (!controlador.signal.aborted) setIntentandoDespertar(false);
    }
  }, [cabecerasIA]);

  useEffect(() => {
    const controlador = new AbortController();
    void verificarDisponibilidadIA(controlador, true);
    return () => controlador.abort();
  }, [verificarDisponibilidadIA]);

  // `textoDirecto` deja que un chip de sugerencia envíe su propio texto sin
  // pasar por el campo de escritura: `setInput` es asíncrono, así que
  // `setInput(sug)` seguido de `handleSend()` vería el valor VIEJO de
  // `input` por el cierre de la función — antes esto se resolvía con
  // `setTimeout` adivinando cuánto tardaba React en re-renderizar, que es
  // frágil (¿400ms? ¿y si el dispositivo es más lento?). Pasar el texto
  // directo no depende de ningún tiempo de espera.
  const handleSend = async (textoDirecto?: string, esReintento = false) => {
    const textoUsuario = (textoDirecto ?? input).trim();
    if (!textoUsuario || pensando || peticionIARef.current) return;
    const propuestaFinanciera = detectarPropuestaAsesor(textoUsuario, categorias, lexico);
    // La pregunta de un hallazgo va siempre a la IA: el servidor la reconoce y
    // devuelve su propuesta lista. Un atajo local la contestaría sin ella.
    const esPreguntaDeHallazgo = [...resumenProactivo, ...messages.map((mensaje) => mensaje.hallazgo)]
      .some((hallazgo) => hallazgo?.pregunta === textoUsuario);
    const respuestaLocalDeAyuda = esPreguntaDeHallazgo ? null : responderAyudaLukApp(textoUsuario);

    const userMsg: Message = { id: nuevoId(), role: 'user', text: textoUsuario };
    let guardadoUsuario: Promise<void> | null = null;
    if (!esReintento) {
      setMessages((prev) => [...prev, userMsg]);
      guardadoUsuario = guardarMensaje(userMsg);
    } else {
      // El primer intento ya dejó la respuesta local como respaldo. Al
      // reintentar con IA se reemplaza ese respaldo para no mostrar dos
      // diagnósticos sobre la misma pregunta.
      setMessages((prev) => {
        const ultimo = prev[prev.length - 1];
        return ultimo?.role === 'bot' ? prev.slice(0, -1) : prev;
      });
    }
    if (respuestaLocalDeAyuda) {
      const mensajeAyuda: Message = { id: nuevoId(), role: 'bot', text: respuestaLocalDeAyuda, provider: 'Guía de LukApp' };
      setMessages((prev) => [...prev, mensajeAyuda]);
      void (guardadoUsuario ?? Promise.resolve()).then(() => guardarMensaje(mensajeAyuda));
      setInput('');
      setErrorIA(null);
      setTextoParaReintentar(null);
      return;
    }
    // Mientras la consulta guiada espera un dato, la respuesta es para ella:
    // ni la simulación ni la IA deben contestar por encima y dejarla colgada.
    const consultaGuiadaActiva = Boolean(context.conversacionDeuda?.pendiente) && !esPreguntaDeHallazgo;
    const simulacionLocal = entradaFinanciera && !esPreguntaDeHallazgo && !consultaGuiadaActiva ? simularPregunta(textoUsuario, entradaFinanciera) : null;
    if (simulacionLocal) {
      const mensajeSimulacion: Message = { id: nuevoId(), role: 'bot', text: simulacionLocal.respuesta, provider: 'Luki' };
      setMessages((prev) => [...prev, mensajeSimulacion]);
      void (guardadoUsuario ?? Promise.resolve()).then(() => guardarMensaje(mensajeSimulacion));
      setInput('');
      setErrorIA(null);
      setTextoParaReintentar(null);
      return;
    }
    const contextoVivo: AsesorContext = {
      ...context,
      ultimaConsulta: consultaPrevia(
        messages.filter(({ role }) => role === 'user').map(({ text }) => text),
        libroDeConsulta(transacciones, cajitas, categorias),
        bogotaDate(),
      ),
    };
    // Una respuesta instantánea no dice nada sobre la IA: por eso ya no cambia
    // el indicador a "IA no disponible", que confundía al ver que sí lo estaba.
    if (!esReintento && (consultaGuiadaActiva || (!propuestaFinanciera && !esPreguntaDeHallazgo && !PIDE_ANALISIS_IA.test(normalizarPregunta(textoUsuario))))) {
      const respuestaInstantanea = responderAsesor(
        textoUsuario, transacciones, cajitas, cajitasBalances, categorias, lexico, contextoVivo, disponibleDiarioCop,
      );
      if (!esRespuestaFallbackAsesor(respuestaInstantanea)) {
        const mensajeInstantaneo: Message = {
          id: nuevoId(),
          role: 'bot',
          text: respuestaInstantanea.text,
          provider: 'Luki',
          action: respuestaInstantanea.action,
          actions: respuestaInstantanea.actions,
          suggestions: respuestaInstantanea.suggestions,
        };
        setMessages((prev) => [...prev, mensajeInstantaneo]);
        setContext(respuestaInstantanea.newContext);
        void (guardadoUsuario ?? Promise.resolve()).then(() => guardarMensaje(mensajeInstantaneo));
        setInput('');
        setErrorIA(null);
        setTextoParaReintentar(null);
        return;
      }
    }
    setInput('');
    setPensando(true);
    setErrorIA(null);
    setTextoParaReintentar(null);

    const controlador = new AbortController();
    peticionIARef.current = controlador;
    cancelacionIARef.current = null;
    // Una misma pregunta conserva su identidad aunque la respuesta remota se
    // pierda. Eso permite que el respaldo local quede auditado sin duplicarla
    // si Render termina la petición unos segundos después.
    const idConsulta = `asesor-${Date.now()}-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
    let encabezadosTelemetria: Record<string, string> = { 'Content-Type': 'application/json' };

    const usarRespaldoLocal = (mensajeError: string) => {
      setConexion('local');
      setErrorIA(mensajeError);
      setTextoParaReintentar(textoUsuario);
      const { text, newContext, action, actions, suggestions } = responderAsesor(
        textoUsuario, transacciones, cajitas, cajitasBalances, categorias, lexico, contextoVivo, disponibleDiarioCop,
      );
      setContext(newContext);
      const respuestaLocal: Message = {
        id: nuevoId(), role: 'bot', text,
        action: propuestaFinanciera ? undefined : action,
        actions: propuestaFinanciera ? undefined : actions,
        suggestions,
        propuesta: propuestaFinanciera ?? undefined,
      };
      setMessages((prev) => [...prev, respuestaLocal]);
      void guardarMensaje(respuestaLocal);
      // Guarda la respuesta visible para que el historial de Superadmin
      // explique qué recibió la persona cuando el proveedor no estuvo disponible.
      void fetch(apiUrl('/api/asesor-ia/respaldo-local'), {
        method: 'POST',
        headers: encabezadosTelemetria,
        keepalive: true,
        body: JSON.stringify({
          idConsulta,
          prompt: textoUsuario,
          respuestaTexto: text,
          motivo: mensajeError,
        }),
      }).catch((error) => console.warn('[asesor] No se pudo enviar la telemetría del respaldo local:', error));
    };

    try {
      // 1. Intentar llamar al Asesor con Inteligencia Artificial (LLM)
      const mesActual = bogotaDate().slice(0, 7);
      const txMes = transacciones.filter((t) => t.occurredOn.startsWith(mesActual));
      const gastosMes = txMes
        .filter((t) => t.kind === 'gasto')
        .reduce((acc, t) => acc + t.amountCop, 0);
      const ingresosMes = txMes
        .filter((t) => t.kind === 'ingreso')
        .reduce((acc, t) => acc + t.amountCop, 0);

      const legacyFinanzasContext = {
        mes: mesActual,
        gastosEsteMesCop: gastosMes,
        ingresosEsteMesCop: ingresosMes,
        balanceMesCop: ingresosMes - gastosMes,
        cuentas: cajitas
          .filter((c) => !c.archivedAt && !ES_PASIVO[c.tipo])
          .map((c) => ({
            nombre: c.nombre,
            saldoCop: cajitasBalances[c.id] ?? 0,
          })),
        deudas: cajitas
          .filter((c) => !c.archivedAt && ES_PASIVO[c.tipo])
          .map((c) => ({
            nombre: c.nombre,
            deudaCop: cajitasBalances[c.id] ?? 0,
          })),
        topCategoriasGasto: Array.from(
          txMes
            .filter((t) => t.kind === 'gasto')
            .reduce((map, t) => {
              const nombre = hacerCatalogo(categorias).de(t.category).nombre;
              map.set(nombre, (map.get(nombre) || 0) + t.amountCop);
              return map;
            }, new Map<string, number>())
            .entries(),
        )
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([cat, total]) => ({ categoria: cat, totalCop: total })),
      };

      const finanzasContext = contextoParaAsesor ?? legacyFinanzasContext;
      try {
        const esperarConsulta = <T,>(promesa: Promise<T>) => new Promise<T>((resolve, reject) => {
          const timeoutId = window.setTimeout(() => {
          cancelacionIARef.current = 'tiempo';
          controlador.abort();
            reject(new Error('La consulta tardó demasiado.'));
          }, 60_000);
          void promesa.then(resolve, reject).finally(() => window.clearTimeout(timeoutId));
        });

        const cliente = obtenerSupabase();
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (cliente) {
          setValidandoSesion(true);
          const sesion = await new Promise<Awaited<ReturnType<typeof cliente.auth.getSession>>>((resolve, reject) => {
            const timeoutId = window.setTimeout(() => reject(new Error('No se pudo validar tu sesión.')), 8_000);
            void cliente.auth.getSession().then(resolve, reject).finally(() => window.clearTimeout(timeoutId));
          });
          if (sesion.data.session?.access_token) headers.Authorization = `Bearer ${sesion.data.session.access_token}`;
          setValidandoSesion(false);
        }
        encabezadosTelemetria = headers;

        const res = await esperarConsulta(fetch(apiUrl('/api/asesor-ia'), {
          method: 'POST',
          headers,
          signal: controlador.signal,
          body: JSON.stringify({
            prompt: textoUsuario,
            // Solo el texto: los bloques ya resueltos no le aportan al modelo.
            history: messages.slice(-5).map(({ role, text }) => ({ role, text })),
            finanzasContext,
            memoriaUsuario: recordar ? memoria.map((dato) => `${dato.clave}: ${dato.valor}`) : [],
            idConsulta,
            // Esta versión sabe pintar la tarjeta de saldos; a las viejas les llegan escritos.
            tarjetaSaldos: true,
            // Así Luki no repite en la misma conversación algo que ya señaló.
            hallazgosVistos: [...resumenProactivo, ...messages.map((mensaje) => mensaje.hallazgo)].flatMap((hallazgo) => (hallazgo ? [hallazgo.id] : [])),
          }),
        }));
        const data = typeof res.json === 'function' ? await esperarConsulta(res.json()).catch(() => null) : null;
        if (res.ok) {
          const textoRespuesta = extraerRespuestaIA(data);
          if (textoRespuesta) {
              // El modelo redacta la respuesta, pero nunca decide qué se
              // guarda: se le pasa lo que la persona dictó por la MISMA
              // puerta que usa el motor local (detectarMovimiento), que corre
              // parseTransaction de forma determinista. Si el modelo se
              // inventa un monto que no dijiste, no hay botón de confirmar —
              // solo aparece cuando el parser, no el LLM, confirma que hay un
              // movimiento real ahí.
              const deteccion = detectarMovimiento(
                textoUsuario,
                transacciones,
                cajitas,
                categorias,
                lexico,
                context,
              );
              setContext(deteccion.newContext);

              const proveedor = data && typeof data === 'object' && typeof (data as { provider?: unknown }).provider === 'string'
                ? (data as { provider: string }).provider
                : undefined;
              const botMsg: Message = {
                id: nuevoId(),
                role: 'bot',
                text: textoRespuesta,
                bloques: extraerBloquesIA(data),
                hallazgo: extraerHallazgoIA(data),
                // Si la IA contestó algo aparte en medio de la consulta de
                // deudas, la consulta sigue esperando: se ofrece volver a ella.
                suggestions: deteccion.newContext.conversacionDeuda?.pendiente
                  ? ['Seguir con mi consulta', ...extraerSeguimientosIA(data)]
                  : extraerSeguimientosIA(data),
                provider: proveedor,
                action: propuestaFinanciera ? undefined : deteccion.propuesta?.action,
                actions: propuestaFinanciera ? undefined : deteccion.propuesta?.actions,
                // Lo que la persona escribió manda sobre lo que Luki propone.
                propuesta: propuestaFinanciera ?? convertirPropuesta(extraerPropuestaIA(data)) ?? undefined,
              };
              setEscribiendoId(botMsg.id);
              setMessages((prev) => [...prev, botMsg]);
              void guardarMensaje(botMsg);
            setConexion('en-linea');
          } else {
            usarRespaldoLocal('No encontramos ningún proveedor de IA disponible.');
          }
        } else {
          const mensajeApi = data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
            ? (data as { error: string }).error
            : null;
          const mensaje = res.status === 401
            ? 'Tu sesión venció. Entra de nuevo para consultar la IA.'
            : res.status === 403
              ? mensajeApi || 'Tu plan actual no incluye esta función de IA.'
              : res.status === 429
                ? mensajeApi || 'Alcanzaste el límite de solicitudes. Intenta de nuevo en un momento.'
                : res.status >= 500
                  ? mensajeApi || 'La IA no pudo preparar tu consulta. Intenta de nuevo en unos minutos.'
                  : mensajeApi || `La IA respondió con un error (${res.status}).`;
          usarRespaldoLocal(mensaje);
        }
      } catch (error) {
          if (controlador.signal.aborted && cancelacionIARef.current !== 'tiempo') return;
          const mensaje = error instanceof Error && error.message === 'No se pudo validar tu sesión.'
            ? error.message
            : cancelacionIARef.current === 'tiempo'
              ? 'La IA tardó demasiado en responder. Puedes reintentarlo.'
              : 'No pudimos conectar con la IA. El motor local sigue disponible.';
          usarRespaldoLocal(mensaje);
        }
    } finally {
      if (peticionIARef.current === controlador) peticionIARef.current = null;
      setValidandoSesion(false);
      setPensando(false);
    }
  };
  handleSendRef.current = handleSend;

  /**
   * La IA nombra la categoría como la ve la persona ("Salud"); la app guarda
   * presupuestos por clave. Si no hay una categoría que coincida, la
   * propuesta se descarta: un tope sobre una categoría inexistente no sirve.
   */
  function convertirPropuesta(sugerida: PropuestaSugeridaAsesor | null): PropuestaAsesor | null {
    if (!sugerida) return null;
    if (sugerida.tipo === 'meta') return sugerida;
    const buscada = normalizarPregunta(sugerida.categoria).trim();
    const categoria = hacerCatalogo(categorias).lista.find((item) =>
      normalizarPregunta(item.nombre).trim() === buscada || normalizarPregunta(String(item.clave)).trim() === buscada);
    return categoria ? { tipo: 'presupuesto', categoria: categoria.clave, montoCop: sugerida.montoCop } : null;
  }

  /** Abre la propuesta editable. Desde un mensaje se pega a él; desde el
   * resumen inicial llega como una respuesta nueva de Luki. */
  const usarPropuesta = (sugerida: PropuestaSugeridaAsesor, mensajeId?: string) => {
    const propuesta = convertirPropuesta(sugerida);
    if (!propuesta) {
      mostrarToast('No encontré esa categoría en tu lista. Puedes crear el tope desde Dinero.');
      return;
    }
    if (mensajeId) {
      setMessages((actuales) => actuales.map((mensaje) => mensaje.id === mensajeId
        ? { ...mensaje, propuesta, propuestaConfirmada: false, propuestaError: undefined }
        : mensaje));
      return;
    }
    const texto = propuesta.tipo === 'presupuesto'
      ? 'Te dejo este tope listo. Ajusta el monto si quieres y confírmalo. 👇'
      : 'Te dejo esta meta lista. Cambia el nombre o el objetivo si quieres y confírmala. 👇';
    setMessages((actuales) => [...actuales, { id: nuevoId(), role: 'bot', text: texto, provider: 'Luki', propuesta }]);
  };
  // Solo la última respuesta ofrece cómo seguir: si el usuario ya escribió
  // después, esas sugerencias quedaron viejas.
  const ultimoMensaje = messages[messages.length - 1];
  const idUltimaRespuesta = ultimoMensaje?.role === 'bot' ? ultimoMensaje.id : null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // El estado se dice tal cual es: en línea con IA, despertando, o respondiendo
  // en local. Fingir "en línea" mientras contesta el motor de reglas sería
  // mentirle a quien pregunta.
  const colorConexion =
    conexion === 'en-linea'
      ? 'var(--fin-accent)'
      : conexion === 'despertando'
        ? 'var(--fin-warn)'
        : 'var(--fin-ink-faint)';

  const catalogoCategorias = hacerCatalogo(categorias);

  const actualizarPropuesta = (id: string, cambio: (propuesta: PropuestaAsesor) => PropuestaAsesor) => {
    setMessages((actuales) => actuales.map((mensaje) => mensaje.id === id && mensaje.propuesta
      ? { ...mensaje, propuesta: cambio(mensaje.propuesta), propuestaConfirmada: false }
      : mensaje));
  };

  const confirmarPropuesta = async (mensaje: Message) => {
    const propuesta = mensaje.propuesta;
    if (!propuesta) return;
    setMessages((actuales) => actuales.map((actual) => actual.id === mensaje.id
      ? { ...actual, propuestaGuardando: true, propuestaError: undefined }
      : actual));
    try {
      const resultado = propuesta.tipo === 'presupuesto'
        ? await onFijarPresupuesto?.(propuesta.categoria, propuesta.montoCop)
        : await onCrearMeta?.({
          nombre: propuesta.nombre,
          icon: 'Target',
          objetivoCop: propuesta.objetivoCop,
          fechaObjetivo: propuesta.fechaObjetivo,
          cajitaId: null,
          ahorradoCop: 0,
        });
      if (resultado === false) {
        setMessages((actuales) => actuales.map((actual) => actual.id === mensaje.id
          ? { ...actual, propuestaError: 'No se pudo guardar; revisa tu conexión e inténtalo otra vez.' }
          : actual));
        return;
      }
      setMessages((actuales) => actuales.map((actual) => actual.id === mensaje.id
        ? { ...actual, propuestaConfirmada: true }
        : actual));
    } catch {
      setMessages((actuales) => actuales.map((actual) => actual.id === mensaje.id
        ? { ...actual, propuestaError: 'No se pudo guardar; revisa tu conexión e inténtalo otra vez.' }
        : actual));
    } finally {
      setMessages((actuales) => actuales.map((actual) => actual.id === mensaje.id
        ? { ...actual, propuestaGuardando: false }
        : actual));
    }
  };

  const efectoMovimiento = (accion: ParsedTransaction) => {
    const monto = accion.amount ?? 0;
    const cuenta = cajitas.find((item) => item.id === accion.cuentaId);
    const saldo = accion.cuentaId ? cajitasBalances[accion.cuentaId] : undefined;
    const cambio = accion.kind === 'ingreso' ? monto : accion.kind === 'gasto' ? -monto : 0;
    const presupuesto = entradaFinanciera?.presupuestos.find((item) => item.categoria === accion.category);
    const categoriaLabel = categorias.find((item) => item.id === accion.category)?.nombre
      ?? CATEGORY_LABELS[accion.category as keyof typeof CATEGORY_LABELS]
      ?? accion.category;
    const gasto = entradaFinanciera && accion.kind === 'gasto'
      ? gastadoEnCategoria(transacciones, claveDePeriodo(entradaFinanciera.hoy, entradaFinanciera.periodo), entradaFinanciera.periodo, accion.category)
      : null;
    return (
      <div className="mt-2 rounded-[var(--fin-r-control)] bg-[var(--fin-bg)] p-3 text-[13px] text-[var(--fin-ink-soft)]">
        <p>🧾 <strong>{accion.description || categoriaLabel}</strong> · {categoriaLabel} · {monto.toLocaleString('es-CO')} COP</p>
        {cuenta && saldo !== undefined ? <p className="mt-1">Si confirmas, {cuenta.nombre} pasaría de {saldo.toLocaleString('es-CO')} a {(saldo + cambio).toLocaleString('es-CO')} COP.</p> : null}
        {presupuesto && gasto !== null ? <p className="mt-1">En {categoriaLabel} llevas {gasto.toLocaleString('es-CO')} de {presupuesto.montoCop.toLocaleString('es-CO')} COP; con este movimiento serían {(gasto + (accion.kind === 'gasto' ? monto : 0)).toLocaleString('es-CO')} COP.</p> : null}
        <p className="mt-1">Puedes revisar y editar los datos antes de guardarlo.</p>
      </div>
    );
  };

  return (
    <div className="fin-asesor relative flex min-h-[60dvh] w-full min-w-0 flex-col">
      {/* Sin cabecera propia: esta vista se abre dentro de una hoja que ya pone
          el título "Preguntar" arriba. Antes ponía otra encima que decía "Tu
          Asesor Financiero", así que se veían dos títulos seguidos diciendo casi
          lo mismo. Aquí solo queda la línea de estado, que sí aporta algo que el
          título no puede decir. */}
      <div className="sticky top-0 z-20 -mx-1 flex flex-nowrap items-center justify-between gap-1.5 border-b border-[var(--fin-line)] bg-[var(--fin-bg)] px-1 pb-4 pt-1">
        <button
          type="button"
          onClick={() => void verificarDisponibilidadIA()}
          disabled={intentandoDespertar}
          aria-label="Verificar disponibilidad de IA"
          title={conexion === 'en-linea' ? 'La IA respondió y está disponible. Pulsa para verificar de nuevo.' : 'Verificar disponibilidad de IA'}
          className={`flex max-w-full items-center gap-2 rounded-[var(--fin-r-pill)] px-3 py-1 text-[13px] transition-colors disabled:cursor-wait ${
            conexion === 'en-linea'
              ? 'bg-[var(--fin-soft)] font-semibold text-[var(--fin-ink)]'
              : 'text-[var(--fin-ink-soft)] hover:bg-[var(--fin-soft)]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-2 w-2 shrink-0 rounded-[var(--fin-r-pill)] ${
              conexion === 'despertando' ? 'animate-pulse' : ''
            }`}
            style={{ backgroundColor: colorConexion }}
          />
          <span className="truncate">{etiquetaConexion(conexion)}</span>
        </button>
        {mostrarMarcaPremium ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--fin-accent)]/20 bg-[var(--fin-accent)]/10 px-2 py-1 text-[10px] font-bold text-[var(--fin-accent)]">
            <Sparkles className="h-3 w-3" aria-hidden="true" /> Premium
          </span>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-nowrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setHistorialAbierto(true)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[var(--fin-ink-soft)] transition-colors hover:bg-[var(--fin-card-hover)] hover:text-[var(--fin-ink)]"
            title="Ver conversaciones anteriores"
            aria-label="Ver conversaciones anteriores"
          >
            <History className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={nuevaConversacion}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[var(--fin-ink-soft)] transition-colors hover:bg-[var(--fin-card-hover)] hover:text-[var(--fin-ink)]"
            title="Nueva conversación"
            aria-label="Nueva conversación"
          >
            <Plus className="h-4 w-4" />
          </button>

        </div>
      </div>

      {historialAbierto && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45" role="dialog" aria-modal="true" aria-labelledby="historial-asesor-titulo">
          <button
            type="button"
            className="min-w-0 flex-1 cursor-default"
            onClick={() => setHistorialAbierto(false)}
            aria-label="Cerrar historial"
          />
          <section ref={historialRef} className="flex h-full w-[min(88vw,22rem)] flex-col border-l border-[var(--fin-line)] bg-[var(--fin-bg)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--fin-line)] px-4 py-4">
              <div>
                <h2 id="historial-asesor-titulo" className="text-[17px] font-semibold text-[var(--fin-ink)]">Conversaciones</h2>
                <p className="mt-1 text-[13px] text-[var(--fin-ink-faint)]">Tus chats guardados con el asesor</p>
              </div>
              <button
                type="button"
                onClick={() => setHistorialAbierto(false)}
                className="flex h-9 w-9 items-center justify-center rounded-[var(--fin-r-pill)] text-[var(--fin-ink-soft)] hover:bg-[var(--fin-soft)]"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-3">
              <button
                type="button"
                onClick={nuevaConversacion}
                className="flex w-full items-center justify-center gap-2 rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-4 py-3 text-[13px] font-semibold text-[var(--fin-on-accent)]"
              >
                <Plus className="h-4 w-4" />
                Nueva conversación
              </button>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
              {conversaciones.length === 0 ? (
                <div className="flex flex-col items-center px-5 py-12 text-center text-[var(--fin-ink-faint)]">
                  <MessageSquareText className="mb-3 h-8 w-8" />
                  <p className="text-[13px]">Todavía no tienes conversaciones guardadas.</p>
                </div>
              ) : conversaciones.map((conversacion) => (
                <button
                  type="button"
                  key={conversacion.id}
                  onClick={() => void cargarConversacion(conversacion)}
                  disabled={cargandoConversacion}
                  className={`w-full rounded-[var(--fin-r-control)] px-3 py-3 text-left transition-colors disabled:opacity-60 ${
                    conversacion.id === conversacionId
                      ? 'bg-[var(--fin-soft)] text-[var(--fin-ink)]'
                      : 'text-[var(--fin-ink-soft)] hover:bg-[var(--fin-soft)]'
                  }`}
                >
                  <span className="block truncate text-[13px] font-semibold">{conversacion.titulo || 'Conversación sin título'}</span>
                  <span className="mt-1 block text-[13px] text-[var(--fin-ink-faint)]">
                    {new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(conversacion.actualizado_en))}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Messages */}
      <div className="min-w-0 flex-1 px-1 py-4 sm:p-5">
        {/* Antes de que exista una conversación real (solo el saludo inicial),
 un único globo de chat flotando en una pantalla ancha se ve como un
 vacío negro con una frase perdida en la esquina — es justo lo que
 se veía "muy feo". En vez de eso, un punto de partida real: el
 saludo centrado como intro, no como burbuja, y chips que arrancan
 la conversación con un clic en lugar de tener que pensar qué
 escribir primero. */}
        {messages.length === 1 ? (
          <div className="mx-auto flex max-w-lg flex-col items-center gap-3 py-4 text-center">
            {/* El personaje entero, no un icono: es la única pantalla con
                sitio para que se le vean las piernas, y es la primera vez que
                el usuario se encuentra con la IA. */}
            <MascotaLuki
              className={resumenProactivo.length > 0
                ? 'h-24 w-24 shrink-0 object-contain sm:h-28 sm:w-28'
                : 'h-36 w-36 shrink-0 object-contain sm:h-40 sm:w-40 md:h-44 md:w-44 lg:h-48 lg:w-48'}
              src={imagenLuki.src}
              alt={imagenLuki.alt}
              prioridad="alta"
            />
            <p className="text-[15px] leading-snug text-[var(--fin-ink-soft)]">
              {messages[0].text}
            </p>
            {resumenProactivo.length > 0 && (
              <div className="w-full min-w-0 px-2">
                <ResumenProactivo
                  hallazgos={resumenProactivo}
                  onPreguntar={(pregunta) => void handleSend(pregunta)}
                  onUsarPropuesta={(propuesta) => usarPropuesta(propuesta)}
                  deshabilitado={pensando}
                />
              </div>
            )}
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 w-full min-w-0 px-2">
              {/* Con el resumen arriba, cuatro atajos bastan: seis empujaban la
                  pantalla debajo de la caja de texto. */}
              {(resumenProactivo.length > 0 ? SUGERENCIAS_INICIALES.slice(0, 4) : SUGERENCIAS_INICIALES).map((sug) => (
                <button
                  key={sug}
                  onClick={() => handleSend(sug)}
                  disabled={pensando}
                  className="rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] px-3 py-2 text-[13px] font-semibold text-[var(--fin-ink)] transition-colors hover:bg-[var(--fin-card-hover)] disabled:opacity-50"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-6" aria-live="polite" aria-label="Conversación con el asesor">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex min-w-0 items-end gap-2 sm:gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
              >
                {/* La pastilla gris identifica al usuario; Luki acompaña las
                    respuestas del asesor como en el dashboard. */}
                {msg.role === 'user' ? (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] text-[var(--fin-ink-soft)]">
                    <User className="h-4 w-4" strokeWidth={2.5} />
                  </div>
                ) : (
                  <MascotaLuki
                    className="h-10 w-10 shrink-0 object-contain"
                    alt="Luki, mascota del asesor"
                  />
                )}
                <div
                  className={`min-w-0 max-w-[calc(100%-3rem)] rounded-[var(--fin-r-card)] px-3 py-3 text-[15px] sm:px-4 sm:text-[17px] leading-relaxed break-words ${
                    msg.role === 'user'
                      ? 'rounded-br-none bg-[var(--fin-accent)] text-[var(--fin-on-accent)] font-medium'
                      : 'rounded-bl-none bg-[var(--fin-soft)] text-[var(--fin-ink)]'
                  }`}
                >
                  <RespuestaAsesor
                    texto={msg.text}
                    bloques={msg.bloques}
                    hallazgo={msg.hallazgo}
                    onIrASeccion={onIrASeccion}
                    onPreguntar={(pregunta) => void handleSend(pregunta)}
                    onUsarPropuesta={(propuesta) => usarPropuesta(propuesta, msg.id)}
                    deshabilitado={pensando}
                    escribiendo={msg.id === escribiendoId}
                    onTerminoEscritura={() => setEscribiendoId((actual) => (actual === msg.id ? null : actual))}
                  />
                  {msg.action && onCrearTransaccion && (
                    <div className="mt-3 border-t border-[var(--fin-line)] pt-3">
                      {efectoMovimiento(msg.action)}
                      <button
                        onClick={() => onCrearTransaccion(msg.action!)}
                        className="mt-2 w-full rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-3 py-2 text-[13px] font-semibold text-[var(--fin-on-accent)] transition-opacity hover:opacity-90"
                      >
                        Revisar y editar movimiento
                      </button>
                    </div>
                  )}
                  {msg.actions && msg.actions.length > 0 && onCrearTransaccion && (
                    <div className="mt-3 border-t border-[var(--fin-line)] pt-3 flex flex-col gap-2">
                      {msg.actions.map((act, idx) => (
                        <div key={idx}>
                          {efectoMovimiento(act)}
                          <button
                            onClick={() => onCrearTransaccion(act)}
                            className="mt-2 w-full rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-3 py-2 text-[13px] font-semibold text-[var(--fin-on-accent)] transition-opacity hover:opacity-90"
                          >
                            Revisar y editar movimiento {idx + 1}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {msg.propuesta && msg.id !== escribiendoId && (
                    <section className="asesor-resumen-proactivo mt-3 rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-bg)] p-3" aria-label="Propuesta editable del asesor">
                      <h3 className="text-[14px] font-semibold text-[var(--fin-ink)]">💡 Propuesta para revisar</h3>
                      {msg.propuesta.tipo === 'presupuesto' ? (() => {
                        const propuesta = msg.propuesta;
                        const categoriaNombre = catalogoCategorias.de(propuesta.categoria).nombre;
                        const periodo = entradaFinanciera?.periodo;
                        const clave = periodo && entradaFinanciera ? claveDePeriodo(entradaFinanciera.hoy, periodo) : '';
                        const gastado = periodo ? gastadoEnCategoria(transacciones, clave, periodo, propuesta.categoria) : 0;
                        const actual = entradaFinanciera?.presupuestos.find((item) => item.categoria === propuesta.categoria)?.montoCop;
                        return (
                          <div className="mt-2 space-y-2">
                            <p className="text-[13px] text-[var(--fin-ink-soft)]">Tope de {categoriaNombre}{actual ? ` · hoy ${actual.toLocaleString('es-CO')} COP` : ''}; en el período llevas {gastado.toLocaleString('es-CO')} COP.</p>
                            <label className="block text-[12px] font-semibold text-[var(--fin-ink-faint)]">Categoría
                              <SelectorApp aria-label="Categoría del presupuesto" disabled={msg.propuestaConfirmada} value={propuesta.categoria} onChange={(evento) => actualizarPropuesta(msg.id, (p) => p.tipo === 'presupuesto' ? { ...p, categoria: evento.target.value } : p)} className="mt-1 w-full rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-card)] px-3 py-3 text-[17px] text-[var(--fin-ink)] disabled:opacity-60">
                                {catalogoCategorias.lista.map((categoria) => <option key={categoria.clave} value={categoria.clave}>{categoria.emoji} {categoria.nombre}</option>)}
                              </SelectorApp>
                            </label>
                            <label className="block text-[12px] font-semibold text-[var(--fin-ink-faint)]">Nuevo tope mensual (COP)
                            <input aria-label="Nuevo tope mensual en COP" type="number" min="1" step="1000" disabled={msg.propuestaConfirmada} value={propuesta.montoCop} onChange={(evento) => actualizarPropuesta(msg.id, (p) => p.tipo === 'presupuesto' ? { ...p, montoCop: Math.max(1, Number(evento.target.value) || 1) } : p)} className="mt-1 w-full rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-card)] px-3 py-2 text-[17px] text-[var(--fin-ink)] disabled:opacity-60" />
                            </label>
                            <p className="text-[13px] text-[var(--fin-ink-soft)]">Con ese tope, quedarían {(propuesta.montoCop - gastado).toLocaleString('es-CO')} COP disponibles en el período.</p>
                          </div>
                        );
                      })() : (
                        <div className="mt-2 space-y-2">
                          <label className="block text-[12px] font-semibold text-[var(--fin-ink-faint)]">Nombre de la meta
                            <input aria-label="Nombre de la meta" disabled={msg.propuestaConfirmada} value={msg.propuesta.nombre} onChange={(evento) => actualizarPropuesta(msg.id, (p) => p.tipo === 'meta' ? { ...p, nombre: evento.target.value } : p)} className="mt-1 w-full rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-card)] px-3 py-2 text-[17px] text-[var(--fin-ink)] disabled:opacity-60" />
                          </label>
                          <label className="block text-[12px] font-semibold text-[var(--fin-ink-faint)]">Objetivo total (COP)
                            <input aria-label="Objetivo total de la meta en COP" type="number" min="1" step="1000" disabled={msg.propuestaConfirmada} value={msg.propuesta.objetivoCop} onChange={(evento) => actualizarPropuesta(msg.id, (p) => p.tipo === 'meta' ? { ...p, objetivoCop: Math.max(1, Number(evento.target.value) || 1) } : p)} className="mt-1 w-full rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-card)] px-3 py-2 text-[17px] text-[var(--fin-ink)] disabled:opacity-60" />
                          </label>
                          <label className="block text-[12px] font-semibold text-[var(--fin-ink-faint)]">Fecha objetivo (opcional)
                            <SelectorFechaApp aria-label="Fecha objetivo de la meta" disabled={msg.propuestaConfirmada} value={msg.propuesta.fechaObjetivo ?? ''} onChange={(evento) => actualizarPropuesta(msg.id, (p) => p.tipo === 'meta' ? { ...p, fechaObjetivo: evento.target.value || null } : p)} className="mt-1 w-full rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-card)] px-3 py-2 text-[17px] text-[var(--fin-ink)] disabled:opacity-60" />
                          </label>
                          <p className="text-[13px] text-[var(--fin-ink-soft)]">La meta empezará con $0 ahorrados; el objetivo será {msg.propuesta.objetivoCop.toLocaleString('es-CO')} COP.</p>
                          {msg.propuesta.fechaObjetivo && entradaFinanciera ? (() => {
                            const dias = daysBetween(entradaFinanciera.hoy, msg.propuesta.fechaObjetivo!);
                            return <p className="text-[13px] text-[var(--fin-ink-soft)]">{dias > 0 ? `Para llegar a tiempo, necesitarías ahorrar cerca de ${Math.ceil(msg.propuesta.objetivoCop / (dias / 30.44)).toLocaleString('es-CO')} COP al mes.` : 'La fecha debe estar en el futuro para calcular un aporte.'}</p>;
                          })() : null}
                        </div>
                      )}
                      {msg.propuestaError ? <p role="alert" className="mt-2 text-[13px] text-[var(--fin-out)]">{msg.propuestaError}</p> : null}
                      {msg.propuestaConfirmada ? (
                        <p role="status" className="mt-2 text-[13px] font-semibold text-[var(--fin-in)]">✅ Guardado. Puedes verlo en {msg.propuesta.tipo === 'presupuesto' ? 'Mes → Topes de gasto' : 'Dinero → Metas de ahorro'}.</p>
                      ) : (
                        <button type="button" disabled={msg.propuestaGuardando || (msg.propuesta.tipo === 'presupuesto' ? !onFijarPresupuesto : !onCrearMeta)} onClick={() => void confirmarPropuesta(msg)} className="mt-3 min-h-11 w-full rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-3 py-2 text-[13px] font-semibold text-[var(--fin-on-accent)] disabled:opacity-50">
                          {msg.propuestaGuardando ? 'Guardando…' : `Confirmar ${msg.propuesta.tipo === 'presupuesto' ? 'presupuesto' : 'meta'}`}
                        </button>
                      )}
                    </section>
                  )}
                  {msg.role === 'bot' && (
                    <div className="mt-3 flex items-center gap-1 border-t border-[var(--fin-line)] pt-2 text-[var(--fin-ink-faint)]">
                      {/* Copiar texto */}
                      <button
                        type="button"
                        onClick={() => handleCopiar(msg.id, msg.text)}
                        className="flex h-7 w-7 items-center justify-center rounded-[var(--fin-r-control)] transition-colors hover:bg-[var(--fin-card-hover)] hover:text-[var(--fin-ink)] active:scale-95"
                        title={copiadoId === msg.id ? 'Copiado al portapapeles' : 'Copiar respuesta'}
                        aria-label="Copiar"
                      >
                        {copiadoId === msg.id ? (
                          <Check className="h-3.5 w-3.5 text-[var(--fin-in)]" strokeWidth={2.5} />
                        ) : (
                          <Copy className="h-3.5 w-3.5" strokeWidth={2} />
                        )}
                      </button>

                      {/* Me gusta */}
                      <button
                        type="button"
                        onClick={() => handleFeedback(msg.id, 'like')}
                        className={`flex h-7 w-7 items-center justify-center rounded-[var(--fin-r-control)] transition-colors active:scale-95 ${
                          feedback.get(msg.id) === 'like'
                            ? 'bg-[var(--fin-soft)] text-[var(--fin-ink)] ring-1 ring-[var(--fin-ink)]'
                            : 'hover:bg-[var(--fin-card-hover)] hover:text-[var(--fin-ink)]'
                        }`}
                        title="Buena respuesta"
                        aria-label="Útil"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>

                      {/* No me gusta */}
                      <button
                        type="button"
                        onClick={() => handleFeedback(msg.id, 'dislike')}
                        className={`flex h-7 w-7 items-center justify-center rounded-[var(--fin-r-control)] transition-colors active:scale-95 ${
                          feedback.get(msg.id) === 'dislike'
                            ? 'bg-[var(--fin-soft)] text-[var(--fin-ink)] ring-1 ring-[var(--fin-ink)]'
                            : 'hover:bg-[var(--fin-card-hover)] hover:text-[var(--fin-ink)]'
                        }`}
                        title="Mala respuesta"
                        aria-label="No fue útil"
                      >
                        <ThumbsDown className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>

                      {/* Leer en voz alta */}
                      <button
                        type="button"
                        onClick={() => handleLeerEnVozAlta(msg.id, msg.text)}
                        className={`flex h-7 w-7 items-center justify-center rounded-[var(--fin-r-control)] transition-colors active:scale-95 ${
                          hablandoId === msg.id
                            ? 'bg-blue-500/20 text-blue-500 animate-pulse'
                            : 'hover:bg-[var(--fin-card-hover)] hover:text-[var(--fin-ink)]'
                        }`}
                        title={hablandoId === msg.id ? 'Detener lectura' : 'Leer en voz alta'}
                        aria-label={hablandoId === msg.id ? 'Detener lectura' : 'Leer en voz alta'}
                      >
                        {hablandoId === msg.id ? (
                          <VolumeX className="h-3.5 w-3.5" strokeWidth={2} />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" strokeWidth={2} />
                        )}
                      </button>

                      {/* Compartir */}
                      <button
                        type="button"
                        onClick={() => handleCompartir(msg.id, msg.text)}
                        className="flex h-7 w-7 items-center justify-center rounded-[var(--fin-r-control)] transition-colors hover:bg-[var(--fin-card-hover)] hover:text-[var(--fin-ink)] active:scale-95"
                        title={compartidoId === msg.id ? '¡Consejo copiado con formato de LukApp!' : 'Compartir consejo de LukApp'}
                        aria-label="Compartir"
                      >
                        {compartidoId === msg.id ? (
                          <Check className="h-3.5 w-3.5 text-[var(--fin-in)]" strokeWidth={2.5} />
                        ) : (
                          <Share2 className="h-3.5 w-3.5" strokeWidth={2} />
                        )}
                      </button>

                      {/* Regenerar respuesta */}
                      <button
                        type="button"
                        onClick={() => handleRegenerar(msg.id)}
                        disabled={pensando}
                        className="flex h-7 w-7 items-center justify-center rounded-[var(--fin-r-control)] transition-colors hover:bg-[var(--fin-card-hover)] hover:text-[var(--fin-ink)] active:scale-95 disabled:opacity-40"
                        title="Regenerar respuesta"
                        aria-label="Regenerar"
                      >
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>
                    </div>
                  )}
                  {msg.role === 'bot' && feedback.get(msg.id) === 'dislike' && (
                    <ReporteRespuesta
                      onEnviar={(motivo) => enviarReporte(msg.id, motivo)}
                      motivoGuardado={reportesPrevios.get(msg.id) === true}
                      bajar={!reportesPrevios.has(msg.id)}
                    />
                  )}
                  {msg.role === 'bot' && msg.id === idUltimaRespuesta && !pensando && msg.id !== escribiendoId && msg.suggestions && msg.suggestions.length > 0 && (
                    <SeguimientosAsesor seguimientos={msg.suggestions} onElegir={(texto) => void handleSend(texto)} deshabilitado={pensando} />
                  )}
                </div>
              </div>
            ))}
            {pensando && (
              <div className="flex items-end gap-3">
                <MascotaLuki
                  className="h-10 w-10 shrink-0 object-contain"
                  src="/brand/luki-pensando-transparente.webp"
                  alt="Luki, pensando"
                  prioridad="alta"
                />
                <div className="flex items-center gap-2 rounded-[var(--fin-r-card)] rounded-bl-sm bg-[var(--fin-card)] px-4 py-3 text-[13px] text-[var(--fin-ink-soft)]">
                  <span className="flex gap-1">
                    <span
                      className="h-1.5 w-1.5 animate-bounce rounded-[var(--fin-r-pill)] bg-[var(--fin-ink-faint)]"
                      style={{ animationDelay: '0ms' }}
                    />
                    <span
                      className="h-1.5 w-1.5 animate-bounce rounded-[var(--fin-r-pill)] bg-[var(--fin-ink-faint)]"
                      style={{ animationDelay: '150ms' }}
                    />
                    <span
                      className="h-1.5 w-1.5 animate-bounce rounded-[var(--fin-r-pill)] bg-[var(--fin-ink-faint)]"
                      style={{ animationDelay: '300ms' }}
                    />
                  </span>
                  <span key={validandoSesion ? 'sesion' : pasoPensando} className="asesor-pensando-paso">
                    {validandoSesion ? 'Validando tu sesión…' : PASOS_PENSANDO[pasoPensando]}
                  </span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Input */}
      {errorIA && textoParaReintentar ? (
        <div className="mx-auto mb-3 flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-soft)] px-3 py-2 text-[13px]" role="status" aria-live="polite">
          <span className="text-[var(--fin-ink-soft)]">{errorIA}</span>
          <button
            type="button"
            className="shrink-0 rounded-[var(--fin-r-pill)] bg-[var(--fin-accent)] px-3 py-2 font-semibold text-[var(--fin-on-accent)]"
            onClick={() => void handleSend(textoParaReintentar, true)}
            disabled={pensando}
          >
            Reintentar con IA
          </button>
        </div>
      ) : null}
      <div className="sticky bottom-[var(--fin-nav-h)] z-10 w-full min-w-0 bg-[var(--fin-bg)] pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {(dictado.status === 'listening' || dictado.status === 'processing' || dictado.error) && (
          <p
            className={`mx-auto mb-2 max-w-2xl px-3 text-center text-[13px] font-medium ${
              dictado.error ? 'text-[var(--fin-out)]' : 'text-[var(--fin-ink-soft)]'
            }`}
            aria-live="polite"
          >
            {dictado.error
              ? dictado.error
              : dictado.status === 'processing'
                ? 'Transcribiendo tu pregunta…'
                : dictado.interim || 'Te escucho… toca el botón para terminar'}
          </p>
        )}
        <div data-guia="asesor-pregunta" className="mx-auto flex max-w-2xl items-center gap-2 rounded-[var(--fin-r-pill)] bg-[var(--fin-soft)] p-2">
          <input
            type="text"
            className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[17px] text-[var(--fin-ink)] border-none shadow-none !outline-none focus:!border-transparent focus:!outline-none focus:!ring-0 focus-visible:!outline-none placeholder:text-[var(--fin-ink-faint)]"
            placeholder={dictado.status === 'listening' ? 'Te escucho…' : 'Pregúntale a tu asesor...'}
            value={
              (dictado.status === 'listening' || dictado.status === 'processing') && dictado.interim
                ? dictado.interim
                : input
            }
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={dictado.status === 'listening' || dictado.status === 'processing'}
          />
          <button
            type="button"
            onClick={alternarDictado}
            disabled={dictado.status === 'processing'}
            aria-pressed={dictado.status === 'listening'}
            aria-label={
              dictado.status === 'processing'
                ? 'Transcribiendo'
                : dictado.status === 'listening'
                  ? 'Dejar de escuchar'
                  : 'Dictar una pregunta'
            }
            title={dictado.status === 'listening' ? 'Terminar dictado' : 'Dictar una pregunta'}
            className={`relative flex h-10 w-10 shrink-0 items-center justify-center overflow-visible rounded-[var(--fin-r-pill)] transition-all disabled:opacity-50 ${
              dictado.status === 'listening'
                ? 'bg-[var(--fin-out)] text-[var(--fin-on-out)]'
                : 'text-[var(--fin-ink-soft)] hover:bg-[var(--fin-card-hover)] hover:text-[var(--fin-ink)]'
            }`}
          >
            {dictado.status === 'listening' && (
              <span
                aria-hidden="true"
                className="absolute inset-0 -z-10 rounded-[var(--fin-r-pill)] bg-[var(--fin-out)] opacity-25"
                style={{ transform: `scale(${1.15 + dictado.level * 0.35})` }}
              />
            )}
            {dictado.status === 'processing' ? (
              <Loader2 className="h-4.5 w-4.5 animate-spin" strokeWidth={2.5} />
            ) : dictado.status === 'listening' ? (
              <Square className="h-4 w-4" fill="currentColor" strokeWidth={2.5} />
            ) : (
              <Mic className="h-5 w-5" strokeWidth={2.5} />
            )}
          </button>
          <button
            type="button"
            onClick={() => handleSend()}
            disabled={
              !input.trim() || dictado.status === 'listening' || dictado.status === 'processing'
            }
            aria-label="Enviar pregunta"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fin-r-pill)] bg-[var(--fin-accent)] text-[var(--fin-on-accent)] transition-opacity hover:opacity-90 disabled:opacity-30"
          >
            <Send className="mr-1 h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>
        <p className="mt-2 text-center text-[13px] text-[var(--fin-ink-faint)]">
          LukApp es una IA y puede cometer errores. Verifica cualquier consejo sobre dinero antes de actuar.
        </p>
      </div>

      {/* Notificación Toast flotante */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-[var(--fin-r-pill)] bg-[var(--fin-card)] border border-[var(--fin-line)] px-4 py-2 text-[13px] font-semibold text-[var(--fin-ink)] shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <span>{toast}</span>
        </div>
      )}

      {/* Modal de Vaquitas & Gastos Compartidos */}
      <VaquitasModal
        isOpen={modalVaquitasAbierto}
        onClose={() => setModalVaquitasAbierto(false)}
      />
    </div>
  );
};
