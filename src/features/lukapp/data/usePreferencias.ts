import { useCallback, useEffect, useState } from 'react';
import { UVT_POR_DEFECTO } from '../lib/gmf';
import type { RegimenGmf, ValorUvt } from '../lib/gmf';
import { PERIODO_POR_DEFECTO } from '../lib/periodo';
import type { ConfigPeriodo, FrecuenciaPeriodo } from '../lib/periodo';
import { bogotaDate } from '../lib/localDate';
// La versión sale de version.ts y no del historial de novedades: ese archivo pesa
// más de 100 kB y no tiene por qué bajarse al abrir la app. version.test.ts
// garantiza que la primera novedad y VERSION coinciden.
import { VERSION as VERSION_ACTUAL } from '../../../version';
import { obtenerSupabase } from './supabase';
import { CLAVE_NOMBRE_PERSONA as CLAVE_NOMBRE, nombreDeMetadatos } from '../../../lib/datosPersonales';
import { activarNotificacionesPush, desactivarNotificacionesPush } from '../lib/notificacionesPush';

/**
 * Display preferences, kept beside the theme rather than in the ledger.
 *
 * These live in localStorage, per device, for the same reason `useTema` does:
 * they say how this screen should look, not what is true about the money. A
 * phone left on the kitchen table and a laptop at work can reasonably want
 * different answers, and nothing here needs to survive a reinstall.
 */
const CLAVE_AHORRO = 'finanzas:resumen:ahorro';
const CLAVE_EFECTIVO_SEPARADO = 'finanzas:resumen:efectivo-separado';
const CLAVE_DECISIONES = 'finanzas:resumen:decisiones';
const CLAVE_PROXIMOS_PAGOS_INICIO = 'finanzas:inicio:proximos-pagos';
const CLAVE_MODO_PRIVACIDAD = 'finanzas:modo-privacidad';
const CLAVE_RECORDATORIO_ACTIVO = 'finanzas:recordatorio-racha:activo';
const CLAVE_RECORDATORIO_HORA = 'finanzas:recordatorio-racha:hora';
const CLAVE_ONBOARDING = 'finanzas:onboarding:terminado';
const CLAVE_GUIA_BASICA = 'finanzas:guia:basica';
const CLAVE_GUIA_SECCIONES = 'finanzas:guia:secciones';
const CLAVE_UVT = 'finanzas:gmf:uvt';

const CLAVE_CUENTAS_GMF = 'finanzas:gmf:cuentas';
const CLAVE_REGIMEN = 'finanzas:gmf:regimen';
const CLAVE_CUENTA_EXENTA = 'finanzas:gmf:cuenta-exenta';

const CLAVE_PERIODO = 'finanzas:periodo';
const CLAVE_NOVEDAD_VISTA = 'finanzas:novedades:version-vista';
const CLAVE_PRESUPUESTO_ALERTAS = 'finanzas:presupuestos:alertas-activas';
const CLAVE_PRESUPUESTO_UMBRAL = 'finanzas:presupuestos:umbral-alerta';
const CLAVE_CUENTA_FAVORITA = 'finanzas:cuenta-favorita';

const leerBooleano = (clave: string, porDefecto: boolean): boolean => {
  if (typeof window === 'undefined') return porDefecto;
  try {
    const guardado = localStorage.getItem(clave);
    if (guardado === 'si') return true;
    if (guardado === 'no') return false;
  } catch {
    // Safari in private mode throws rather than returning null.
  }
  return porDefecto;
};

const guardarBooleano = (clave: string, valor: boolean): void => {
  try {
    localStorage.setItem(clave, valor ? 'si' : 'no');
    guardarEnSupabase(clave, valor);
  } catch {
    // The switch still works, it just will not be remembered.
  }
};

/**
 * De qué cuenta son las preferencias que hay en este aparato. Cerrar sesión no
 * las borra, así que sin esta marca la siguiente persona que entraba heredaba
 * las de la anterior: se saltaba la bienvenida y nunca se le pedían sus datos.
 */
const CLAVE_DUENO = 'finanzas:preferencias:dueno';
const SIN_DUENO = 'nadie';

const CLAVES_DE_LA_CUENTA = [
  CLAVE_AHORRO,
  CLAVE_EFECTIVO_SEPARADO,
  CLAVE_DECISIONES,
  CLAVE_PROXIMOS_PAGOS_INICIO,
  CLAVE_MODO_PRIVACIDAD,
  CLAVE_RECORDATORIO_ACTIVO,
  CLAVE_RECORDATORIO_HORA,
  CLAVE_ONBOARDING,
  CLAVE_NOMBRE,
  CLAVE_GUIA_BASICA,
  CLAVE_GUIA_SECCIONES,
  CLAVE_UVT,
  CLAVE_CUENTAS_GMF,
  CLAVE_REGIMEN,
  CLAVE_CUENTA_EXENTA,
  CLAVE_PERIODO,
  CLAVE_NOVEDAD_VISTA,
  CLAVE_PRESUPUESTO_ALERTAS,
  CLAVE_PRESUPUESTO_UMBRAL,
  CLAVE_CUENTA_FAVORITA,
] as const;

/**
 * La app abrió sin sesión y hay preferencias de antes de que existiera la marca
 * de dueño: no se sabe de quién son, así que no se le regalan a quien entre.
 */
export const marcarPreferenciasSinDueno = (): void => {
  try {
    if (localStorage.getItem(CLAVE_DUENO) === null) localStorage.setItem(CLAVE_DUENO, SIN_DUENO);
  } catch {
    // Sin almacenamiento tampoco hay nada que heredar.
  }
};

/**
 * Devuelve si hubo cambio de cuenta. Sin marca, quien ya tenía la sesión abierta
 * al actualizar se queda con lo suyo.
 */
const estrenarSiEsOtraCuenta = (userId: string): boolean => {
  const dueno = localStorage.getItem(CLAVE_DUENO);
  if (dueno === userId) return false;
  const esOtra = dueno !== null;
  if (esOtra) for (const clave of CLAVES_DE_LA_CUENTA) localStorage.removeItem(clave);
  localStorage.setItem(CLAVE_DUENO, userId);
  return esOtra;
};

/** Si las preferencias guardadas en este aparato son las de esa cuenta. */
export const preferenciasSonDe = (userId: string): boolean => localStorage.getItem(CLAVE_DUENO) === userId;

export const sincronizarDesdeSupabase = (metadata: Record<string, any>, userId: string) => {
  if (typeof window === 'undefined') return;
  const esOtraCuenta = estrenarSiEsOtraCuenta(userId);
  let cambio = esOtraCuenta;

  const setIf = (k: string, v: string | null) => {
    if (v === null) {
      if (localStorage.getItem(k) !== null) {
        localStorage.removeItem(k);
        cambio = true;
      }
    } else {
      if (localStorage.getItem(k) !== v) {
        localStorage.setItem(k, v);
        cambio = true;
      }
    }
  };

  if (metadata[CLAVE_AHORRO] !== undefined)
    setIf(CLAVE_AHORRO, metadata[CLAVE_AHORRO] ? 'si' : 'no');
  if (metadata[CLAVE_EFECTIVO_SEPARADO] !== undefined)
    setIf(CLAVE_EFECTIVO_SEPARADO, metadata[CLAVE_EFECTIVO_SEPARADO] ? 'si' : 'no');
  if (metadata[CLAVE_PROXIMOS_PAGOS_INICIO] !== undefined)
    setIf(CLAVE_PROXIMOS_PAGOS_INICIO, metadata[CLAVE_PROXIMOS_PAGOS_INICIO] ? 'si' : 'no');
  // Google manda el nombre con sus propias claves y nadie lo leía. Sin nombre en
  // la cuenta se borra el local: sería el de quien usó antes este aparato.
  setIf(CLAVE_NOMBRE, nombreDeMetadatos(metadata) || null);
  // Nunca se baja a 'no' desde la nube: si en cualquier dispositivo ya se
  // terminó la bienvenida, se terminó en todos.
  if (metadata[CLAVE_ONBOARDING]) setIf(CLAVE_ONBOARDING, 'si');
  // La guía baja en los dos sentidos, al revés que la bienvenida: si pides
  // volver a verla desde el portátil, la quieres también en el teléfono.
  if (metadata[CLAVE_GUIA_BASICA] !== undefined)
    setIf(CLAVE_GUIA_BASICA, metadata[CLAVE_GUIA_BASICA] ? 'si' : 'no');
  if (metadata[CLAVE_GUIA_SECCIONES] !== undefined)
    setIf(CLAVE_GUIA_SECCIONES, JSON.stringify(metadata[CLAVE_GUIA_SECCIONES]));
  if (metadata[CLAVE_UVT] !== undefined) setIf(CLAVE_UVT, JSON.stringify(metadata[CLAVE_UVT]));
  if (metadata[CLAVE_CUENTAS_GMF] !== undefined)
    setIf(CLAVE_CUENTAS_GMF, JSON.stringify(metadata[CLAVE_CUENTAS_GMF]));
  if (metadata[CLAVE_REGIMEN] !== undefined) setIf(CLAVE_REGIMEN, metadata[CLAVE_REGIMEN]);
  if (metadata[CLAVE_CUENTA_EXENTA] !== undefined)
    setIf(CLAVE_CUENTA_EXENTA, metadata[CLAVE_CUENTA_EXENTA]);
  if (metadata[CLAVE_PERIODO] !== undefined)
    setIf(CLAVE_PERIODO, JSON.stringify(metadata[CLAVE_PERIODO]));
  if (metadata[CLAVE_PRESUPUESTO_ALERTAS] !== undefined)
    setIf(CLAVE_PRESUPUESTO_ALERTAS, metadata[CLAVE_PRESUPUESTO_ALERTAS] ? 'si' : 'no');
  if (metadata[CLAVE_PRESUPUESTO_UMBRAL] !== undefined)
    setIf(CLAVE_PRESUPUESTO_UMBRAL, String(metadata[CLAVE_PRESUPUESTO_UMBRAL]));
  if (metadata[CLAVE_NOVEDAD_VISTA] !== undefined)
    setIf(CLAVE_NOVEDAD_VISTA, String(metadata[CLAVE_NOVEDAD_VISTA]));
  if (metadata[CLAVE_CUENTA_FAVORITA] !== undefined)
    setIf(CLAVE_CUENTA_FAVORITA, metadata[CLAVE_CUENTA_FAVORITA] ? String(metadata[CLAVE_CUENTA_FAVORITA]) : null);

  // Estas mandan desde el aparato y normalmente no se bajan. Pero al cambiar de
  // cuenta se acaban de borrar, y la copia de la nube es la única que queda.
  if (esOtraCuenta) {
    for (const clave of [CLAVE_DECISIONES, CLAVE_MODO_PRIVACIDAD, CLAVE_RECORDATORIO_ACTIVO]) {
      if (metadata[clave] !== undefined) setIf(clave, metadata[clave] ? 'si' : 'no');
    }
    if (metadata[CLAVE_RECORDATORIO_HORA]) setIf(CLAVE_RECORDATORIO_HORA, String(metadata[CLAVE_RECORDATORIO_HORA]));
  }

  // Si hubo algún cambio desde la nube, forzamos que todos los hooks locales se recarguen.
  if (cambio) {
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
  }
};

const guardarEnSupabase = async (clave: string, valor: any) => {
  if (typeof window === 'undefined') return;
  const supabase = obtenerSupabase();
  if (supabase) {
    supabase.auth.updateUser({ data: { [clave]: valor } }).catch(() => {});
  }
};

/**
 * Whether savings count toward the summary.
 *
 * On by default: the summary is meant to answer "how much do I have", and
 * leaving savings out of that by default would understate it for everyone who
 * never finds this switch.
 */
export const useMostrarAhorro = () => {
  const [mostrarAhorro, setEstado] = useState(() => leerBooleano(CLAVE_AHORRO, true));

  const setMostrarAhorro = useCallback((valor: boolean) => {
    setEstado(valor);
    guardarBooleano(CLAVE_AHORRO, valor);
  }, []);

  // `storage` fires in the OTHER tabs, never the one that wrote. Without it two
  // open tabs drift apart and disagree about the same total until one reloads —
  // and one of them is showing a figure nobody chose.
  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key !== null && e.key !== CLAVE_AHORRO) return;
      setEstado(leerBooleano(CLAVE_AHORRO, true));
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return { mostrarAhorro, setMostrarAhorro };
};

export const useMostrarEfectivoSeparado = () => {
  const [mostrarEfectivoSeparado, setEstado] = useState(() =>
    leerBooleano(CLAVE_EFECTIVO_SEPARADO, false),
  );

  const setMostrarEfectivoSeparado = useCallback((valor: boolean) => {
    setEstado(valor);
    guardarBooleano(CLAVE_EFECTIVO_SEPARADO, valor);
  }, []);

  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key !== null && e.key !== CLAVE_EFECTIVO_SEPARADO) return;
      setEstado(leerBooleano(CLAVE_EFECTIVO_SEPARADO, false));
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return { mostrarEfectivoSeparado, setMostrarEfectivoSeparado };
};

export const useMostrarDecisiones = () => {
  const [mostrarDecisiones, setEstado] = useState(() => leerBooleano(CLAVE_DECISIONES, true));
  const setMostrarDecisiones = useCallback((valor: boolean) => {
    setEstado(valor);
    guardarBooleano(CLAVE_DECISIONES, valor);
  }, []);
  return { mostrarDecisiones, setMostrarDecisiones };
};

export const useMostrarProximosPagosInicio = () => {
  const [mostrarProximosPagos, setEstado] = useState(() =>
    leerBooleano(CLAVE_PROXIMOS_PAGOS_INICIO, true),
  );
  const setMostrarProximosPagos = useCallback((valor: boolean) => {
    setEstado(valor);
    guardarBooleano(CLAVE_PROXIMOS_PAGOS_INICIO, valor);
  }, []);
  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key !== null && e.key !== CLAVE_PROXIMOS_PAGOS_INICIO) return;
      setEstado(leerBooleano(CLAVE_PROXIMOS_PAGOS_INICIO, true));
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);
  return { mostrarProximosPagos, setMostrarProximosPagos };
};

/**
 * Modo Privacidad: Oculta los saldos y cifras numéricas en pantalla con "$ ••••••"
 * para usar la app cómodamente en lugares públicos o transporte.
 */
export const useModoPrivacidad = () => {
  const [modoPrivacidad, setEstado] = useState(() =>
    leerBooleano(CLAVE_MODO_PRIVACIDAD, false),
  );

  const setModoPrivacidad = useCallback((valor: boolean) => {
    setEstado(valor);
    guardarBooleano(CLAVE_MODO_PRIVACIDAD, valor);
  }, []);

  const alternarPrivacidad = useCallback(() => {
    setEstado((prev) => {
      const nuevo = !prev;
      guardarBooleano(CLAVE_MODO_PRIVACIDAD, nuevo);
      return nuevo;
    });
  }, []);

  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key !== null && e.key !== CLAVE_MODO_PRIVACIDAD) return;
      setEstado(leerBooleano(CLAVE_MODO_PRIVACIDAD, false));
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return { modoPrivacidad, setModoPrivacidad, alternarPrivacidad };
};

/**
 * Recordatorio de Racha: Envía una notificación diaria si el usuario aún no ha anotado gastos hoy.
 */
export const useRecordatorioRacha = () => {
  const [activo, setActivoState] = useState(() => leerBooleano(CLAVE_RECORDATORIO_ACTIVO, false));
  const [hora, setHoraState] = useState(() => leerTexto(CLAVE_RECORDATORIO_HORA) ?? '20:30');
  const [permiso, setPermiso] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'denied';
    return Notification.permission;
  });

  const refrescarPermiso = useCallback(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermiso(Notification.permission);
    }
  }, []);

  const activarRecordatorio = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }
    try {
      const res = await Notification.requestPermission();
      setPermiso(res);
      if (res === 'granted') {
        setActivoState(true);
        guardarBooleano(CLAVE_RECORDATORIO_ACTIVO, true);
        void activarNotificacionesPush();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const desactivarRecordatorio = useCallback(() => {
    setActivoState(false);
    guardarBooleano(CLAVE_RECORDATORIO_ACTIVO, false);
    void desactivarNotificacionesPush();
  }, []);

  // Quien ya tenía el recordatorio activo se suscribe de nuevo al abrir la app:
  // así le llega el push aunque lo haya activado cuando el servidor aún no
  // tenía llaves, o si el navegador renovó su suscripción.
  useEffect(() => {
    if (activo && permiso === 'granted') void activarNotificacionesPush();
  }, [activo, permiso]);

  const cambiarHora = useCallback((nuevaHora: string) => {
    setHoraState(nuevaHora);
    try {
      localStorage.setItem(CLAVE_RECORDATORIO_HORA, nuevaHora);
      guardarEnSupabase(CLAVE_RECORDATORIO_HORA, nuevaHora);
    } catch {}
  }, []);

  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (
        e.key !== null &&
        e.key !== CLAVE_RECORDATORIO_ACTIVO &&
        e.key !== CLAVE_RECORDATORIO_HORA
      )
        return;
      setActivoState(leerBooleano(CLAVE_RECORDATORIO_ACTIVO, false));
      setHoraState(leerTexto(CLAVE_RECORDATORIO_HORA) ?? '20:30');
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return {
    activo,
    hora,
    permiso,
    activarRecordatorio,
    desactivarRecordatorio,
    cambiarHora,
    refrescarPermiso,
  };
};

/**
 * Si la persona ya pasó por la bienvenida, y cómo se llama.
 *
 * Esto tiene que guardarse de verdad, y aquí está el porqué: antes la
 * bienvenida se decidía con `transacciones.length === 0`. O sea que se calculaba
 * sola a partir de los datos, y eso tenía dos efectos raros:
 *
 *   - guardabas UN movimiento y la bienvenida desaparecía, aunque no hubieras
 *     puesto ni un saldo real ni una categoría;
 *   - borrabas ese movimiento y la bienvenida VOLVÍA, como si fueras nuevo otra
 *     vez después de llevar meses usando la app.
 *
 * `terminado` se queda pegado: una vez está en verdadero, no vuelve a falso
 * nunca, pase lo que pase con los datos. Haber pasado por la bienvenida es un
 * hecho sobre la persona, no sobre su plata.
 */
export const useOnboarding = () => {
  const [terminado, setEstado] = useState(() => leerBooleano(CLAVE_ONBOARDING, false));
  const [nombre, setEstadoNombre] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return localStorage.getItem(CLAVE_NOMBRE) ?? '';
    } catch {
      return '';
    }
  });

  const terminar = useCallback(() => {
    setEstado(true);
    guardarBooleano(CLAVE_ONBOARDING, true);
  }, []);

  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key !== null && e.key !== CLAVE_ONBOARDING && e.key !== CLAVE_NOMBRE) return;
      setEstado(leerBooleano(CLAVE_ONBOARDING, false));
      try {
        setEstadoNombre(localStorage.getItem(CLAVE_NOMBRE) ?? '');
      } catch {
        // Nada que hacer.
      }
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return { terminado, nombre, terminar };
};

/**
 * La guía de la app: los globos que señalan la interfaz de verdad.
 *
 * Son dos cosas distintas guardadas aparte, y separarlas importa:
 *
 *   - `basica` es el recorrido que sale una sola vez al terminar la bienvenida
 *     — el saldo, el micrófono y la barra de abajo. Es el mapa.
 *   - `secciones` es la lista de sitios cuya explicación ya se enseñó. Cada
 *     globo de estos sale solo la primera vez que se entra a Dinero, a Mes o al
 *     Asesor, y no antes: explicar las tres el primer día es pedirle a alguien
 *     que recuerde un sitio al que todavía no ha ido.
 *
 * Ninguna de las dos se calcula a partir de los datos, por lo mismo que
 * `useOnboarding` no se calcula con `transacciones.length`: haber visto una
 * explicación es un hecho sobre la persona, no sobre su plata.
 */
export const useGuiaApp = () => {
  const [basicaVista, setBasicaVista] = useState(() => leerBooleano(CLAVE_GUIA_BASICA, false));
  const [seccionesVistas, setSeccionesVistas] = useState<string[]>(() =>
    leerLista(CLAVE_GUIA_SECCIONES),
  );

  const terminarBasica = useCallback(() => {
    setBasicaVista(true);
    guardarBooleano(CLAVE_GUIA_BASICA, true);
  }, []);

  const marcarSeccion = useCallback((id: string) => {
    setSeccionesVistas((previas) => {
      if (previas.includes(id)) return previas;
      const lista = [...previas, id];
      try {
        localStorage.setItem(CLAVE_GUIA_SECCIONES, JSON.stringify(lista));
        guardarEnSupabase(CLAVE_GUIA_SECCIONES, lista);
      } catch {
        // La guía sigue funcionando; solo volverá a salir en otra visita.
      }
      return lista;
    });
  }, []);

  /* "Ver la guía otra vez", desde Ajustes. Borra las dos marcas: quien la pide
     quiere el recorrido entero, no la mitad que le quede pendiente. */
  const reiniciar = useCallback(() => {
    setBasicaVista(false);
    guardarBooleano(CLAVE_GUIA_BASICA, false);
    setSeccionesVistas([]);
    try {
      localStorage.setItem(CLAVE_GUIA_SECCIONES, JSON.stringify([]));
      guardarEnSupabase(CLAVE_GUIA_SECCIONES, []);
    } catch {
      // Igual que arriba.
    }
  }, []);

  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key === null || e.key === CLAVE_GUIA_BASICA)
        setBasicaVista(leerBooleano(CLAVE_GUIA_BASICA, false));
      if (e.key === null || e.key === CLAVE_GUIA_SECCIONES)
        setSeccionesVistas(leerLista(CLAVE_GUIA_SECCIONES));
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return { basicaVista, seccionesVistas, terminarBasica, marcarSeccion, reiniciar };
};

/**
 * Si a alguien le falta la bienvenida o el recorrido básico.
 *
 * Lo consulta lo que vive fuera de LukApp y se pinta encima de todo, como el
 * aviso de instalar: salía a los seis segundos de entrar, tapaba la bienvenida,
 * la barra que la guía estaba señalando y hasta el botón de «Siguiente».
 *
 * Se lee del almacenamiento y no de los hooks porque cada uno guarda su propio
 * estado y no se enteran entre sí dentro de la misma pestaña.
 */
export const aprendiendoLaApp = (): boolean =>
  !leerBooleano(CLAVE_ONBOARDING, false) || !leerBooleano(CLAVE_GUIA_BASICA, false);

/**
 * "Qué cambió" -- la tarjeta descartable que avisa de una versión nueva.
 *
 * La primera vez que se lee esta clave (`versionVista === null`, nadie la ha
 * escrito nunca) se marca la versión actual como vista SIN mostrar nada: ni
 * un usuario que se acaba de instalar la app ni uno que ya la usaba antes de
 * que existiera esta función deberían ver un anuncio de "novedades" de algo
 * que para ellos siempre fue así. La tarjeta solo aparece de ahí en
 * adelante, cuando `VERSION_ACTUAL` (lib/novedades.ts) cambia de verdad con
 * un lanzamiento nuevo.
 */
export const useNovedades = () => {
  const [versionVista, setVersionVista] = useState<string | null>(() => leerTexto(CLAVE_NOVEDAD_VISTA));

  const marcarVista = useCallback((version: string = VERSION_ACTUAL) => {
    setVersionVista(version);
    try {
      localStorage.setItem(CLAVE_NOVEDAD_VISTA, version);
      guardarEnSupabase(CLAVE_NOVEDAD_VISTA, version);
    } catch {
      // La tarjeta se cierra igual; solo puede volver a aparecer.
    }
  }, []);

  useEffect(() => {
    if (versionVista === null) marcarVista(VERSION_ACTUAL);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versionVista]);

  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key === null || e.key === CLAVE_NOVEDAD_VISTA) setVersionVista(leerTexto(CLAVE_NOVEDAD_VISTA));
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return {
    /** True solo cuando de verdad hay algo nuevo que esta persona no ha visto. */
    hayNovedad: versionVista !== null && versionVista !== VERSION_ACTUAL,
    marcarVista,
  };
};

/**
 * Ajustes del 4x1000.
 *
 * Viven aquí y no en el libro por dos razones distintas. La UVT es un dato
 * público que cambia cada año por resolución de la DIAN — no es un hecho sobre
 * la plata del usuario, es una constante del país que él puede corregir. Y qué
 * cuentas están en una entidad financiera es una anotación sobre la realidad,
 * no un movimiento: cambiarla no reescribe nada de lo ya registrado.
 */
export const useAjustesGmf = () => {
  const [uvt, setEstadoUvt] = useState<ValorUvt>(() => leerUvt());
  const [cuentasGmf, setEstadoCuentas] = useState<string[] | null>(() => leerListaOpcional(CLAVE_CUENTAS_GMF));
  const [regimen, setEstadoRegimen] = useState<RegimenGmf>(() => leerRegimen());
  const [cuentaExentaId, setEstadoExenta] = useState<string | null>(() =>
    leerTexto(CLAVE_CUENTA_EXENTA),
  );

  const setUvt = useCallback((valor: ValorUvt) => {
    setEstadoUvt(valor);
    try {
      localStorage.setItem(CLAVE_UVT, JSON.stringify(valor));
      guardarEnSupabase(CLAVE_UVT, valor);
    } catch {
      // El cambio funciona igual; solo no se recordará.
    }
  }, []);

  const setCuentasGmf = useCallback((ids: readonly string[]) => {
    const lista = [...new Set(ids)];
    setEstadoCuentas(lista);
    try {
      localStorage.setItem(CLAVE_CUENTAS_GMF, JSON.stringify(lista));
      guardarEnSupabase(CLAVE_CUENTAS_GMF, lista);
    } catch {
      // Igual que arriba.
    }
  }, []);

  const setRegimen = useCallback((valor: RegimenGmf) => {
    setEstadoRegimen(valor);
    try {
      localStorage.setItem(CLAVE_REGIMEN, valor);
      guardarEnSupabase(CLAVE_REGIMEN, valor);
    } catch {
      // Igual.
    }
  }, []);

  const setCuentaExentaId = useCallback((id: string | null) => {
    setEstadoExenta(id);
    try {
      if (id === null) {
        localStorage.removeItem(CLAVE_CUENTA_EXENTA);
        guardarEnSupabase(CLAVE_CUENTA_EXENTA, null);
      } else {
        localStorage.setItem(CLAVE_CUENTA_EXENTA, id);
        guardarEnSupabase(CLAVE_CUENTA_EXENTA, id);
      }
    } catch {
      // Igual.
    }
  }, []);

  // `storage` fires in the OTHER tabs, so multiple tabs keep in sync when the user changes a preference.
  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      // When synced from Supabase, key is passed as null to force a full re-read.
      if (e.key === null || e.key === CLAVE_UVT) setEstadoUvt(leerUvt());
      if (e.key === null || e.key === CLAVE_CUENTAS_GMF)
        setEstadoCuentas(leerListaOpcional(CLAVE_CUENTAS_GMF));
      if (e.key === null || e.key === CLAVE_REGIMEN) setEstadoRegimen(leerRegimen());
      if (e.key === null || e.key === CLAVE_CUENTA_EXENTA)
        setEstadoExenta(leerTexto(CLAVE_CUENTA_EXENTA));
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return {
    uvt,
    setUvt,
    cuentasGmf,
    setCuentasGmf,
    regimen,
    setRegimen,
    cuentaExentaId,
    setCuentaExentaId,
  };
};

/**
 * El período con el que se calcula todo lo que antes siempre era "el mes":
 * Inicio, Mes, Presupuestos y las recomendaciones del Asesor. Mensual sin
 * desfase (el valor por defecto de `PERIODO_POR_DEFECTO`) es exactamente lo
 * que la app hacía antes de que este ajuste existiera -- quien nunca lo toca
 * no nota ningún cambio. Vive aparte de `useAjustesPresupuesto` porque este
 * afecta a toda la app, no solo a la pantalla de Presupuestos.
 */
export const useAjustesPeriodo = () => {
  const [periodo, setEstadoPeriodo] = useState<ConfigPeriodo>(() => leerPeriodo());

  const setPeriodo = useCallback((valor: ConfigPeriodo) => {
    setEstadoPeriodo(valor);
    try {
      localStorage.setItem(CLAVE_PERIODO, JSON.stringify(valor));
      guardarEnSupabase(CLAVE_PERIODO, valor);
    } catch {
      // El cambio funciona igual; solo no se recordará.
    }
  }, []);

  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key === null || e.key === CLAVE_PERIODO) setEstadoPeriodo(leerPeriodo());
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return { periodo, setPeriodo };
};

/**
 * Si los presupuestos avisan cuando se acercan al tope, y a partir de qué
 * porcentaje. 80% es el umbral que este código siempre tuvo fijo antes de
 * que existiera este ajuste -- ese sigue siendo el valor por defecto.
 */
export const useAjustesPresupuesto = () => {
  const [alertasActivas, setEstadoAlertas] = useState(() =>
    leerBooleano(CLAVE_PRESUPUESTO_ALERTAS, true),
  );
  const [umbralAlertaPct, setEstadoUmbral] = useState(() => leerUmbralPresupuesto());

  const setAlertasActivas = useCallback((valor: boolean) => {
    setEstadoAlertas(valor);
    guardarBooleano(CLAVE_PRESUPUESTO_ALERTAS, valor);
  }, []);

  const setUmbralAlertaPct = useCallback((valor: number) => {
    const acotado = Math.min(100, Math.max(1, Math.round(valor)));
    setEstadoUmbral(acotado);
    try {
      localStorage.setItem(CLAVE_PRESUPUESTO_UMBRAL, String(acotado));
      guardarEnSupabase(CLAVE_PRESUPUESTO_UMBRAL, acotado);
    } catch {
      // Igual que arriba.
    }
  }, []);

  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key === null || e.key === CLAVE_PRESUPUESTO_ALERTAS)
        setEstadoAlertas(leerBooleano(CLAVE_PRESUPUESTO_ALERTAS, true));
      if (e.key === null || e.key === CLAVE_PRESUPUESTO_UMBRAL) setEstadoUmbral(leerUmbralPresupuesto());
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return { alertasActivas, setAlertasActivas, umbralAlertaPct, setUmbralAlertaPct };
};

const FRECUENCIAS_VALIDAS: readonly FrecuenciaPeriodo[] = [
  'semanal',
  'quincenal',
  'quincenas-mes',
  'mensual',
  'personalizado',
  'todo-el-tiempo',
];

const esFechaIsoValida = (valor: unknown): valor is string => {
  if (typeof valor !== 'string') return false;
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!partes) return false;
  const fecha = new Date(Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3])));
  return fecha.toISOString().slice(0, 10) === valor;
};

const leerPeriodo = (): ConfigPeriodo => {
  if (typeof window === 'undefined') return PERIODO_POR_DEFECTO;
  try {
    const crudo = localStorage.getItem(CLAVE_PERIODO);
    if (crudo) {
      const leido = JSON.parse(crudo) as Partial<ConfigPeriodo>;
      if (
        typeof leido.frecuencia === 'string' &&
        (FRECUENCIAS_VALIDAS as readonly string[]).includes(leido.frecuencia) &&
        typeof leido.desfaseDiasMensual === 'number' &&
        Number.isFinite(leido.desfaseDiasMensual) &&
        leido.desfaseDiasMensual >= 0 &&
        leido.desfaseDiasMensual <= 27
      ) {
        const periodo: ConfigPeriodo = {
          frecuencia: leido.frecuencia as FrecuenciaPeriodo,
          desfaseDiasMensual: leido.desfaseDiasMensual,
        };
        const dias = leido.diasPersonalizados;
        if (typeof dias === 'number' && Number.isFinite(dias))
          periodo.diasPersonalizados = Math.min(90, Math.max(1, Math.round(dias)));
        if (esFechaIsoValida(leido.fechaAnclaPersonalizada))
          periodo.fechaAnclaPersonalizada = leido.fechaAnclaPersonalizada;
        else if (periodo.frecuencia === 'personalizado') periodo.fechaAnclaPersonalizada = bogotaDate();
        return periodo;
      }
    }
  } catch {
    // Clave pisada o almacenamiento cerrado.
  }
  return PERIODO_POR_DEFECTO;
};

const leerUmbralPresupuesto = (): number => {
  if (typeof window === 'undefined') return 80;
  try {
    const crudo = localStorage.getItem(CLAVE_PRESUPUESTO_UMBRAL);
    if (crudo) {
      const n = Number(crudo);
      if (Number.isFinite(n) && n >= 1 && n <= 100) return n;
    }
  } catch {
    // Igual.
  }
  return 80;
};

const leerRegimen = (): RegimenGmf => {
  if (typeof window === 'undefined') return 'distribuido';
  try {
    const v = localStorage.getItem(CLAVE_REGIMEN);
    if (v === 'marcada' || v === 'distribuido') return v;
  } catch {
    // Igual.
  }
  // Por defecto el vigente desde el 13 de diciembre de 2024.
  return 'distribuido';
};

const leerTexto = (clave: string): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
};

const leerUvt = (): ValorUvt => {
  if (typeof window === 'undefined') return UVT_POR_DEFECTO;
  try {
    const crudo = localStorage.getItem(CLAVE_UVT);
    if (crudo) {
      const leido = JSON.parse(crudo) as Partial<ValorUvt>;
      // Un valor guardado a mano puede venir roto. Se valida antes de usarlo
      // porque con esto se calcula un tope en pesos.
      if (
        typeof leido.anio === 'number' &&
        typeof leido.pesos === 'number' &&
        leido.pesos > 0 &&
        Number.isFinite(leido.pesos)
      ) {
        return { anio: leido.anio, pesos: leido.pesos, fuente: leido.fuente ?? '' };
      }
    }
  } catch {
    // Clave pisada o almacenamiento cerrado.
  }
  return UVT_POR_DEFECTO;
};

const leerLista = (clave: string): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const crudo = localStorage.getItem(clave);
    if (crudo) {
      const leido = JSON.parse(crudo) as unknown;
      if (Array.isArray(leido)) return leido.filter((x): x is string => typeof x === 'string');
    }
  } catch {
    // Igual.
  }
  return [];
};

/** `null` distingue la configuración nueva por defecto de haber desmarcado todo. */
const leerListaOpcional = (clave: string): string[] | null => {
  if (typeof window === 'undefined') return null;
  try {
    const crudo = localStorage.getItem(clave);
    if (crudo === null) return null;
    const leido = JSON.parse(crudo) as unknown;
    if (Array.isArray(leido)) return leido.filter((x): x is string => typeof x === 'string');
  } catch {
    // Preferencia dañada: dejar que la app use su selección automática.
  }
  return null;
};

/**
 * Hook para obtener y configurar la cuenta o banco favorito del usuario.
 * Se preselecciona automáticamente al registrar nuevos movimientos.
 */
export const useCuentaFavorita = () => {
  const [cuentaFavoritaId, setEstado] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem(CLAVE_CUENTA_FAVORITA);
    } catch {
      return null;
    }
  });

  const setCuentaFavorita = useCallback((id: string | null) => {
    setEstado(id);
    try {
      if (id) {
        localStorage.setItem(CLAVE_CUENTA_FAVORITA, id);
        guardarEnSupabase(CLAVE_CUENTA_FAVORITA, id);
      } else {
        localStorage.removeItem(CLAVE_CUENTA_FAVORITA);
        guardarEnSupabase(CLAVE_CUENTA_FAVORITA, null);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key !== null && e.key !== CLAVE_CUENTA_FAVORITA) return;
      try {
        setEstado(localStorage.getItem(CLAVE_CUENTA_FAVORITA));
      } catch {}
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);

  return { cuentaFavoritaId, setCuentaFavorita };
};
