import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { obtenerSupabase } from './supabase';
import { marcarPreferenciasSinDueno, preferenciasSonDe, sincronizarDesdeSupabase } from './usePreferencias';
import { apiUrl, precalentarApi } from '../../../lib/api';

export type EstadoSesion =
  | { modo: 'local'; userId: string; email: string }
  | { modo: 'cargando' }
  | { modo: 'anonimo' }
  | { modo: 'autenticado'; userId: string; email: string };

export interface Sesion {
  estado: EstadoSesion;
  error: string | null;
  ocupado: boolean;
  enRecuperacion: boolean;
  finalizarRecuperacion: () => void;
  entrar: (email: string, password: string) => Promise<void>;
  entrarConGoogle: () => Promise<void>;
  registrarse: (email: string, password: string, usuario?: string) => Promise<void>;
  /** Confirma la cuenta nueva con el código del correo. La sesión queda en espera: ver `soltarSesion`. */
  verificarCodigo: (email: string, codigo: string) => Promise<ResultadoCodigo>;
  /** Devuelve el error en español, o null si el correo salió. */
  reenviarCodigo: (email: string) => Promise<string | null>;
  /** Deja entrar a la app con la sesión que abrió `verificarCodigo`. */
  soltarSesion: () => void;
  recuperarPassword: (email: string) => Promise<boolean>;
  actualizarPassword: (nuevaPassword: string) => Promise<boolean>;
  /** True cuando el apodo está libre. Ver la implementación para el caso de fallo. */
  usuarioDisponible: (usuario: string) => Promise<boolean>;
  salir: () => Promise<void>;
  limpiarError: () => void;
}

export type ResultadoCodigo =
  | { ok: true }
  | { ok: false; motivo: 'codigo' | 'otro'; mensaje: string };

const aEstado = (sesion: Session | null): EstadoSesion =>
  sesion?.user
    ? { modo: 'autenticado', userId: sesion.user.id, email: sesion.user.email ?? '' }
    : { modo: 'anonimo' };

const mismoEstado = (a: EstadoSesion, b: EstadoSesion): boolean =>
  a.modo === b.modo &&
  (a.modo !== 'autenticado' || (b.modo === 'autenticado' && a.userId === b.userId && a.email === b.email));

/**
 * La sesión que dejó guardada Supabase en este navegador, sin confirmar todavía.
 *
 * Pasada una hora el token vence y `getSession` espera a renovarlo por la red.
 * Abrir con esta mientras tanto deja ver de una los datos que ya están en el
 * aparato; toda petición a Supabase sigue esperando el token nuevo.
 *
 * Solo sirve si es de la última cuenta que entró aquí: con otra, se verían un
 * instante las preferencias ajenas. Y no aplica si la dirección trae un acceso
 * nuevo (Google, recuperar la contraseña), que puede ser de otra persona.
 */
const leerSesionGuardada = (): EstadoSesion | null => {
  try {
    if (/[#?&](access_token|code|type|error)=/.test(window.location.hash + window.location.search)) return null;
    const claves = Object.keys(localStorage).filter((clave) => /^sb-.+-auth-token$/.test(clave));
    if (claves.length !== 1) return null;
    const sesion = JSON.parse(localStorage.getItem(claves[0]) ?? 'null') as Session | null;
    if (!sesion?.refresh_token || !sesion.user?.id || !preferenciasSonDe(sesion.user.id)) return null;
    return aEstado(sesion);
  } catch {
    // Sin almacenamiento, o con algo ilegible, se espera a Supabase como siempre.
    return null;
  }
};

const esEntornoLocal = (): boolean =>
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
  window.location.port === '5173';

const SESION_LOCAL: EstadoSesion = {
  modo: 'local',
  userId: 'usuario-local-pruebas',
  email: 'pruebas@localhost',
};

/**
 * En desarrollo local se usa una identidad fija y el repositorio local. Así se
 * puede probar la aplicación sin crear cuentas ni enviar datos a Supabase.
 */
export const useSesion = (): Sesion => {
  const cliente = obtenerSupabase();
  const [estado, ponerEstado] = useState<EstadoSesion>(() =>
    esEntornoLocal() ? SESION_LOCAL : (cliente && leerSesionGuardada()) || { modo: 'cargando' },
  );
  // Confirmar la misma sesión no es un cambio: sin esto se repetía todo lo que
  // depende de ella cada vez que Supabase renovaba el token.
  const setEstado = useCallback((nuevo: EstadoSesion) => {
    ponerEstado((anterior) => (mismoEstado(anterior, nuevo) ? anterior : nuevo));
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Al acertar el código Supabase abre la sesión en el acto, y eso desmontaría
  // la pantalla de verificación antes de que se vea el chulo. Mientras `retener`
  // está activo, la sesión nueva espera aquí hasta que la persona toque «Entrar».
  const retener = useRef(false);
  const pendiente = useRef<Session | null>(null);
  const [enRecuperacion, setEnRecuperacion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const hash = window.location.hash;
    const search = window.location.search;
    return hash.includes('type=recovery') || search.includes('type=recovery');
  });

  useEffect(() => {
    if (esEntornoLocal()) {
      setEstado(SESION_LOCAL);
      return;
    }
    if (!cliente) {
      setEstado({ modo: 'anonimo' });
      return;
    }

    let cancelado = false;
    cliente.auth.getSession().then(async ({ data, error: fallo }) => {
      if (cancelado) return;

      // Un refresh token revocado, ya usado o vencido no puede recuperarse. Si
      // se conserva, cada apertura vuelve a generar el mismo 400 de `/token`.
      // Se descarta sólo esta sesión local; la cuenta y los demás dispositivos
      // permanecen intactos.
      if (!data.session && (esLimiteDeRenovacion(fallo) || esSesionGuardadaInvalida(fallo))) {
        await cliente.auth.signOut({ scope: 'local' });
        if (!cancelado) {
          setEstado({ modo: 'anonimo' });
          setError(
            esLimiteDeRenovacion(fallo)
              ? 'Tu sesión guardada se cerró para evitar más intentos automáticos. Vuelve a entrar.'
              : 'Tu sesión guardada venció. Vuelve a entrar para cargar tus datos.',
          );
        }
        return;
      }

      // Con un fallo de red la sesión sigue guardada y va a volver: no es de nadie más.
      if (!data.session && !fallo) marcarPreferenciasSinDueno();
      // Sin señal no se pudo renovar, pero la sesión sigue ahí: se queda con los
      // datos de este aparato en vez de mandar a la persona a la entrada.
      if (!data.session && fallo && leerSesionGuardada()) {
        setEstado(leerSesionGuardada()!);
        return;
      }
      if (data.session?.user) void precalentarApi();
      setEstado(aEstado(data.session));
      if (data.session?.user?.user_metadata) {
        sincronizarDesdeSupabase(data.session.user.user_metadata, data.session.user.id);
      }
    });

    // Covers token refresh and sign-out from another tab, so a session that
    // expires elsewhere does not leave this tab writing into a dead client.
    const { data: sub } = cliente.auth.onAuthStateChange((evento, sesion) => {
      if (sesion?.user) void precalentarApi();
      if (retener.current && sesion?.user) {
        pendiente.current = sesion;
        return;
      }
      // El primer aviso llega vacío si no se pudo renovar el token. Mientras la
      // sesión siga guardada decide `getSession`, que sí dice por qué falló.
      if (evento === 'INITIAL_SESSION' && !sesion && leerSesionGuardada()) return;
      setEstado(aEstado(sesion));
      if (evento === 'PASSWORD_RECOVERY') {
        setEnRecuperacion(true);
      }
      if (sesion?.user?.user_metadata) {
        sincronizarDesdeSupabase(sesion.user.user_metadata, sesion.user.id);
      }
    });

    return () => {
      cancelado = true;
      sub.subscription.unsubscribe();
    };
  }, [cliente]);

  const ejecutar = useCallback(
    async (accion: () => Promise<{ error: { message: string } | null }>) => {
      if (!cliente) return;
      setOcupado(true);
      setError(null);
      try {
        const { error: fallo } = await conTiempoLimite(accion());
        if (fallo) setError(traducir(fallo.message));
      } catch (e) {
        setError(traducir(e instanceof Error ? e.message : ''));
      } finally {
        setOcupado(false);
      }
    },
    [cliente],
  );

  return {
    estado,
    error,
    ocupado,
    enRecuperacion,
    finalizarRecuperacion: useCallback(() => setEnRecuperacion(false), []),
    limpiarError: useCallback(() => setError(null), []),

    // El alias público demo corresponde únicamente a la cuenta de demostración.
    entrar: useCallback(
      (email, password) =>
        ejecutar(() => cliente!.auth.signInWithPassword({ email: email.trim().toLowerCase() === 'demo' ? 'demofestech@lukapp.app' : email.trim(), password })),
      [cliente, ejecutar],
    ),

    /**
     * Supabase recibe el callback de Google y devuelve la sesión al área
     * privada. El origen se calcula en el navegador para que el mismo flujo
     * funcione en producción, previews y desarrollo local; cada origen debe
     * estar permitido también en Auth → URL Configuration.
     *
     * Dentro de la app Android la web vive en un WebView, y Google rechaza
     * iniciar sesión ahí (`disallowed_useragent`). En ese caso se le pasa el
     * enlace a la app nativa, que lo abre en el navegador del sistema y
     * devuelve los tokens al WebView por `lukapp://auth/callback`.
     */
    entrarConGoogle: useCallback(
      () =>
        ejecutar(async () => {
          const puente = puenteNativo();
          if (puente === 'sin-google') return { error: { message: GOOGLE_APP_VIEJA } };
          if (!puente) {
            return cliente!.auth.signInWithOAuth({
              provider: 'google',
              options: {
                redirectTo:
                  typeof window !== 'undefined' ? `${window.location.origin}/app` : undefined,
              },
            });
          }
          const { data, error: fallo } = await cliente!.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: REDIRECCION_NATIVA, skipBrowserRedirect: true },
          });
          if (fallo) return { error: fallo };
          if (!data?.url) return { error: { message: 'google sin enlace' } };
          puente.postMessage(JSON.stringify({ tipo: 'lukapp:google', url: data.url }));
          return { error: null };
        }),
      [cliente, ejecutar],
    ),

    /**
     * El apodo viaja en la metadata porque el trigger `crear_perfil` lo lee de
     * ahí para escribir la fila de `perfiles`: es el único momento en que se
     * puede poner sin darle permiso de escritura al navegador.
     */
    registrarse: useCallback(
      (email, password, usuario) =>
        ejecutar(() =>
          cliente!.auth.signUp({
            email: email.trim(),
            password,
            options: usuario ? { data: { usuario: usuario.trim() } } : undefined,
          }),
        ),
      [cliente, ejecutar],
    ),

    verificarCodigo: useCallback(
      async (email: string, codigo: string): Promise<ResultadoCodigo> => {
        if (!cliente) return { ok: false, motivo: 'otro', mensaje: traducir('failed to fetch') };
        retener.current = true;
        try {
          const { data, error: fallo } = await conTiempoLimite(
            cliente.auth.verifyOtp({ email: email.trim(), token: codigo, type: 'signup' }),
          );
          if (fallo) {
            retener.current = false;
            return { ok: false, motivo: esCodigoInvalido(fallo) ? 'codigo' : 'otro', mensaje: traducir(fallo.message) };
          }
          if (data.session) pendiente.current = data.session;
          return { ok: true };
        } catch (e) {
          retener.current = false;
          return { ok: false, motivo: 'otro', mensaje: traducir(e instanceof Error ? e.message : '') };
        }
      },
      [cliente],
    ),

    reenviarCodigo: useCallback(
      async (email: string) => {
        if (!cliente) return traducir('failed to fetch');
        try {
          const { error: fallo } = await conTiempoLimite(
            cliente.auth.resend({ type: 'signup', email: email.trim() }),
          );
          return fallo ? traducir(fallo.message) : null;
        } catch (e) {
          return traducir(e instanceof Error ? e.message : '');
        }
      },
      [cliente],
    ),

    soltarSesion: useCallback(() => {
      retener.current = false;
      const sesion = pendiente.current;
      pendiente.current = null;
      const aplicar = (s: Session | null) => {
        setEstado(aEstado(s));
        if (s?.user?.user_metadata) sincronizarDesdeSupabase(s.user.user_metadata, s.user.id);
      };
      if (sesion) aplicar(sesion);
      else void cliente?.auth.getSession().then(({ data }) => aplicar(data.session));
    }, [cliente]),

    recuperarPassword: useCallback(
      async (email: string) => {
        if (!cliente) return false;
        setOcupado(true);
        setError(null);
        try {
          const redirectTo =
            typeof window !== 'undefined' ? `${window.location.origin}/entrar` : undefined;
          const { error: fallo } = await conTiempoLimite(
            cliente.auth.resetPasswordForEmail(email.trim(), { redirectTo }),
          );
          if (fallo) {
            setError(traducir(fallo.message));
            return false;
          }
          const { data } = await cliente.auth.getSession();
          if (data.session?.access_token) {
            await fetch(apiUrl('/api/mi-cuenta/contrasena-cambiada'), {
              method: 'POST',
              headers: { Authorization: `Bearer ${data.session.access_token}` },
            }).catch(() => {});
          }
          return true;
        } catch (e) {
          setError(traducir(e instanceof Error ? e.message : ''));
          return false;
        } finally {
          setOcupado(false);
        }
      },
      [cliente],
    ),

    actualizarPassword: useCallback(
      async (nuevaPassword: string) => {
        if (!cliente) return false;
        setOcupado(true);
        setError(null);
        try {
          const { error: fallo } = await conTiempoLimite(
            cliente.auth.updateUser({ password: nuevaPassword }),
          );
          if (fallo) {
            setError(traducir(fallo.message));
            return false;
          }
          return true;
        } catch (e) {
          setError(traducir(e instanceof Error ? e.message : ''));
          return false;
        } finally {
          setOcupado(false);
        }
      },
      [cliente],
    ),

    /**
     * True cuando el apodo está libre. Ante un fallo de red devuelve `true`:
     * bloquear el registro por no haber podido comprobarlo es peor que dejar
     * que lo rechace el índice único, que es de todos modos quien manda.
     */
    usuarioDisponible: useCallback(
      async (usuario: string) => {
        if (!cliente) return true;
        const { data, error: fallo } = await cliente.rpc('usuario_disponible', {
          nombre: usuario.trim(),
        });
        return fallo ? true : Boolean(data);
      },
      [cliente],
    ),

    /**
     * Durante una suplantación, cerrar sesión solo termina esa sesión en este
     * navegador. Un cierre global revocaría todas las sesiones del usuario
     * asesorado, en todos sus dispositivos. Además se borra el respaldo de la
     * sesión del superadmin: no debe quedar en sessionStorage.
     */
    salir: useCallback(
      () =>
        ejecutar(async () => {
          const suplantando = sessionStorage.getItem(CLAVE_RESPALDO_ADMIN) !== null;
          if (!suplantando) return cliente!.auth.signOut();
          sessionStorage.removeItem(CLAVE_RESPALDO_ADMIN);
          sessionStorage.removeItem(CLAVE_USUARIO_SUPLANTADO);
          return cliente!.auth.signOut({ scope: 'local' });
        }),
      [cliente, ejecutar],
    ),
  };
};

const CLAVE_RESPALDO_ADMIN = '__admin_session_backup__';
const CLAVE_USUARIO_SUPLANTADO = '__impersonated_user__';

const LIMITE_MS = 12_000;
const TIEMPO_AGOTADO = 'tiempo-agotado';

/**
 * Caps how long a sign-in can hang.
 *
 * An unreachable project (wrong URL, no signal, project paused) takes the fetch
 * layer the better part of twenty seconds to give up on, and until it does the
 * button just spins with nothing said. Racing it turns that into a real answer.
 * The losing request is left to settle on its own — there is nothing to cancel
 * that would change what the user sees.
 */
const conTiempoLimite = <T>(promesa: Promise<T>): Promise<T> =>
  Promise.race([
    promesa,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(TIEMPO_AGOTADO)), LIMITE_MS)),
  ]);

/** El 429 de /token durante getSession representa una renovación, no un login. */
const esLimiteDeRenovacion = (fallo: unknown): boolean => {
  if (!fallo || typeof fallo !== 'object') return false;
  const { status, message } = fallo as { status?: unknown; message?: unknown };
  return status === 429 || (typeof message === 'string' && /too many|rate limit/i.test(message));
};

/** Errores definitivos que Supabase devuelve al renovar una sesión antigua. */
const esSesionGuardadaInvalida = (fallo: unknown): boolean => {
  if (!fallo || typeof fallo !== 'object') return false;
  const { code, message } = fallo as { code?: unknown; message?: unknown };
  if (
    code === 'refresh_token_not_found' ||
    code === 'refresh_token_already_used' ||
    code === 'session_expired' ||
    code === 'session_not_found'
  ) {
    return true;
  }
  return typeof message === 'string' &&
    /(invalid refresh token|refresh token.*(?:not found|already used|revoked|expired)|session.*expired)/i.test(message);
};

/** Supabase usa el mismo error para un código equivocado y uno vencido. */
const esCodigoInvalido = (fallo: { message: string; code?: string; status?: number }): boolean =>
  fallo.code === 'otp_expired' || /token has expired or is invalid/i.test(fallo.message);

/** Adonde vuelve Google cuando el acceso empezó dentro de la app Android. */
export const REDIRECCION_NATIVA = 'lukapp://auth/callback';

const GOOGLE_APP_VIEJA = 'google app vieja';

type Puente = { postMessage: (texto: string) => void };

/**
 * El canal con la app Android, si la web está corriendo dentro de su WebView.
 * La web se actualiza sola pero el APK no: las instalaciones anteriores a
 * v10.14.0 no saben abrir Google y dejarían el botón sin respuesta, así que
 * solo se usa el puente si la app anuncia `__LUKAPP_GOOGLE_NATIVO__`.
 */
const puenteNativo = (): Puente | 'sin-google' | null => {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    __LUKAPP_NATIVE__?: boolean;
    __LUKAPP_GOOGLE_NATIVO__?: boolean;
    ReactNativeWebView?: Puente;
  };
  if (!w.__LUKAPP_NATIVE__ || !w.ReactNativeWebView) return null;
  return w.__LUKAPP_GOOGLE_NATIVO__ ? w.ReactNativeWebView : 'sin-google';
};

/** Supabase reports auth failures in English; this is a Spanish-only tool. */

const traducir = (mensaje: string): string => {
  const m = mensaje.toLowerCase();
  if (m === TIEMPO_AGOTADO) {
    return 'El servidor no respondió. Revisa tu conexión e inténtalo de nuevo.';
  }
  // Every browser words a failed fetch differently: Chrome "Failed to fetch",
  // Firefox "NetworkError when attempting to fetch resource", Safari "Load
  // failed". All three mean the same thing to the person reading it.
  if (
    m.includes('failed to fetch') ||
    m.includes('networkerror') ||
    m.includes('load failed') ||
    m.includes('network request failed')
  ) {
    return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  }
  if (m.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.';
  if (m.includes('email not confirmed')) return 'Confirma tu correo antes de entrar.';
  if (m === GOOGLE_APP_VIEJA) {
    return 'Para entrar con Google actualiza LukApp desde Google Play. Mientras tanto, entra con tu correo.';
  }
  if (m === 'google sin enlace') return 'Google no devolvió el enlace de acceso. Inténtalo de nuevo.';
  if (m.includes('unsupported provider') || m.includes('provider is not enabled')) {
    return 'El acceso con Google todavía no está habilitado. Inténtalo con tu correo.';
  }
  if (m.includes('user already registered')) return 'Ese correo ya tiene una cuenta.';
  if (m.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (m.includes('unable to validate email address')) return 'Ese correo no parece válido.';
  if (m.includes('token has expired or is invalid')) return 'Ese código no coincide o ya venció.';
  if (m.includes('for security purposes')) {
    return 'Por seguridad, espera un minuto antes de pedir otro código.';
  }
  if (m.includes('rate limit') || m.includes('too many')) {
    return 'Demasiados intentos. Espera un momento.';
  }
  return mensaje || 'No se pudo completar la operación.';
};
