import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

/**
 * The Supabase client is a double. Nothing here talks to a network — what is
 * under test is the decisions this hook makes around the call: which address it
 * signs in with, what it says when the call fails, and what it refuses to leak.
 */
interface Fallo {
  message: string;
  status?: number;
  code?: string;
}
type Aviso = (evento: string, sesion: unknown) => void;

const auth = {
  getSession: vi.fn<() => Promise<{ data: { session: unknown }; error?: Fallo | null }>>(),
  onAuthStateChange:
    vi.fn<(cb: Aviso) => { data: { subscription: { unsubscribe: () => void } } }>(),
  signInWithPassword: vi.fn<(datos: unknown) => Promise<{ error: Fallo | null }>>(),
  signInWithOAuth:
    vi.fn<(datos: unknown) => Promise<{ data?: { url: string | null }; error: Fallo | null }>>(),
  signUp: vi.fn<(datos: unknown) => Promise<{ error: Fallo | null }>>(),
  signOut: vi.fn<(opciones?: { scope?: string }) => Promise<{ error: Fallo | null }>>(),
  verifyOtp:
    vi.fn<(datos: unknown) => Promise<{ data: { session: unknown }; error: Fallo | null }>>(),
  resend: vi.fn<(datos: unknown) => Promise<{ error: Fallo | null }>>(),
};
const rpc =
  vi.fn<(nombre: string, args: unknown) => Promise<{ data: unknown; error: Fallo | null }>>();
let configurado = true;

// One object, not a fresh one per call — the real `obtenerSupabase` caches a
// singleton, and the hook's effect depends on that identity. A double that
// returns a new client each render re-runs the effect forever.
const CLIENTE = { auth, rpc };

vi.mock('./supabase', () => ({
  obtenerSupabase: () => (configurado ? CLIENTE : null),
  supabaseConfigurado: () => configurado,
}));

const { useSesion } = await import('./useSesion');

const montar = async () => {
  const vista = renderHook(() => useSesion());
  await waitFor(() => expect(vista.result.current.estado.modo).not.toBe('cargando'));
  return vista;
};

beforeEach(() => {
  configurado = true;
  vi.clearAllMocks();
  // Re-declared rather than relying on the factory implementations surviving:
  // one test overrides onAuthStateChange, and a leaked override leaves the hook
  // waiting on a subscription that never arrives.
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.onAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: vi.fn() } },
  });
  auth.signInWithPassword.mockResolvedValue({ error: null });
  auth.signInWithOAuth.mockResolvedValue({ error: null });
  auth.signUp.mockResolvedValue({ error: null });
  auth.signOut.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: null });
  auth.resend.mockResolvedValue({ error: null });
  rpc.mockResolvedValue({ data: null, error: null });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useSesion — sin backend', () => {
  it('muestra el muro de login si no hay backend configurado', async () => {
    configurado = false;
    const { result } = renderHook(() => useSesion());

    expect(result.current.estado.modo).toBe('anonimo');
  });

  it('no intenta autenticar contra un cliente que no existe', async () => {
    configurado = false;
    const { result } = renderHook(() => useSesion());

    await act(async () => {
      await result.current.entrar('quien@sea.com', 'x');
    });

    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
});

describe('useSesion — entrar', () => {
  it('inicia Google y vuelve al área privada del mismo origen', async () => {
    const { result } = await montar();

    await act(async () => {
      await result.current.entrarConGoogle();
    });

    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/app` },
    });
  });

  it('muestra en español un fallo al iniciar con Google', async () => {
    auth.signInWithOAuth.mockResolvedValueOnce({
      error: { message: 'Unsupported provider: provider is not enabled' },
    });
    const { result } = await montar();

    await act(async () => {
      await result.current.entrarConGoogle();
    });

    expect(result.current.error).toBe(
      'El acceso con Google todavía no está habilitado. Inténtalo con tu correo.',
    );
  });

  it('dentro de la app Android le pasa el enlace de Google a la app nativa', async () => {
    const postMessage = vi.fn();
    const w = window as Window & {
      __LUKAPP_NATIVE__?: boolean;
      __LUKAPP_GOOGLE_NATIVO__?: boolean;
      ReactNativeWebView?: unknown;
    };
    w.__LUKAPP_NATIVE__ = true;
    w.__LUKAPP_GOOGLE_NATIVO__ = true;
    w.ReactNativeWebView = { postMessage };
    auth.signInWithOAuth.mockResolvedValueOnce({
      data: { url: 'https://proyecto.supabase.co/auth/v1/authorize?provider=google' },
      error: null,
    });
    try {
      const { result } = await montar();

      await act(async () => {
        await result.current.entrarConGoogle();
      });

      expect(auth.signInWithOAuth).toHaveBeenCalledWith({
        provider: 'google',
        options: { redirectTo: 'lukapp://auth/callback', skipBrowserRedirect: true },
      });
      expect(JSON.parse(postMessage.mock.calls[0][0])).toEqual({
        tipo: 'lukapp:google',
        url: 'https://proyecto.supabase.co/auth/v1/authorize?provider=google',
      });
      expect(result.current.error).toBeNull();
    } finally {
      delete w.__LUKAPP_NATIVE__;
      delete w.__LUKAPP_GOOGLE_NATIVO__;
      delete w.ReactNativeWebView;
    }
  });

  it('en una app Android sin el puente de Google pide actualizarla', async () => {
    const postMessage = vi.fn();
    const w = window as Window & { __LUKAPP_NATIVE__?: boolean; ReactNativeWebView?: unknown };
    w.__LUKAPP_NATIVE__ = true;
    w.ReactNativeWebView = { postMessage };
    try {
      const { result } = await montar();

      await act(async () => {
        await result.current.entrarConGoogle();
      });

      expect(auth.signInWithOAuth).not.toHaveBeenCalled();
      expect(postMessage).not.toHaveBeenCalled();
      expect(result.current.error).toBe(
        'Para entrar con Google actualiza LukApp desde Google Play. Mientras tanto, entra con tu correo.',
      );
    } finally {
      delete w.__LUKAPP_NATIVE__;
      delete w.ReactNativeWebView;
    }
  });

  it('usa el correo tal cual cuando le dan uno', async () => {
    const { result } = await montar();

    await act(async () => {
      await result.current.entrar('yo@correo.com', 'clave');
    });

    expect(rpc).not.toHaveBeenCalled();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'yo@correo.com',
      password: 'clave',
    });
  });

  it('nunca resuelve nombres de usuario contra la base', async () => {
    // La 0017 borró `correo_de_usuario`: entregaba el correo de cualquiera que
    // acertara un nombre, y eso solo se sostenía mientras no hubiera registro
    // público. Un valor sin arroba ya no dispara ninguna consulta — se manda tal
    // cual y lo rechaza Supabase.
    const { result } = await montar();

    await act(async () => {
      await result.current.entrar('miusuario', 'clave');
    });

    expect(rpc).not.toHaveBeenCalled();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'miusuario',
      password: 'clave',
    });
  });

  it('le quita los espacios al correo antes de entrar', async () => {
    const { result } = await montar();

    await act(async () => {
      await result.current.entrar('  yo@correo.com  ', 'clave');
    });

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'yo@correo.com',
      password: 'clave',
    });
  });

  it('manda el apodo en la metadata al registrarse', async () => {
    // Es el único momento en que se puede escribir: `perfiles` no tiene permiso
    // de inserción desde el navegador, así que la fila la crea el trigger
    // leyendo esta metadata.
    const { result } = await montar();

    await act(async () => {
      await result.current.registrarse(' yo@correo.com ', 'clave', ' juli ');
    });

    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'yo@correo.com',
      password: 'clave',
      options: { data: { usuario: 'juli' } },
    });
  });

  it('registra sin metadata cuando no se dio apodo', async () => {
    const { result } = await montar();

    await act(async () => {
      await result.current.registrarse('yo@correo.com', 'clave');
    });

    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'yo@correo.com',
      password: 'clave',
      options: undefined,
    });
  });

  it('dice si un apodo está libre', async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { result } = await montar();

    await expect(result.current.usuarioDisponible(' juli ')).resolves.toBe(false);
    expect(rpc).toHaveBeenCalledWith('usuario_disponible', { nombre: 'juli' });
  });

  it('da el apodo por libre si la comprobación falla', async () => {
    // Bloquear el registro por no haber podido comprobarlo es peor que dejar que
    // lo rechace el índice único, que es de todos modos quien manda.
    rpc.mockResolvedValue({ data: null, error: { message: 'network' } });
    const { result } = await montar();

    await expect(result.current.usuarioDisponible('juli')).resolves.toBe(true);
  });

  it('traduce el fallo al español', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({
      error: { message: 'Invalid login credentials' },
    });
    const { result } = await montar();

    await act(async () => {
      await result.current.entrar('yo@correo.com', 'mala');
    });

    expect(result.current.error).toBeTruthy();
    expect(result.current.error).not.toMatch(/invalid login credentials/i);
  });

  it('deja de estar ocupado aunque la llamada falle', async () => {
    // Si no, el botón se queda girando para siempre y no hay forma de reintentar.
    auth.signInWithPassword.mockRejectedValueOnce(new Error('se cayó la red'));
    const { result } = await montar();

    await act(async () => {
      await result.current.entrar('yo@correo.com', 'clave');
    });

    expect(result.current.ocupado).toBe(false);
    expect(result.current.error).toBeTruthy();
  });

  it('limpia el error anterior al reintentar', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({
      error: { message: 'Invalid login credentials' },
    });
    const { result } = await montar();

    await act(async () => {
      await result.current.entrar('yo@correo.com', 'mala');
    });
    expect(result.current.error).toBeTruthy();

    await act(async () => {
      await result.current.entrar('yo@correo.com', 'buena');
    });
    expect(result.current.error).toBeNull();
  });

  it('limpiarError borra el mensaje', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({
      error: { message: 'Invalid login credentials' },
    });
    const { result } = await montar();

    await act(async () => {
      await result.current.entrar('yo@correo.com', 'mala');
    });
    act(() => result.current.limpiarError());

    expect(result.current.error).toBeNull();
  });
});

describe('useSesion — estado', () => {
  it('reconoce una sesión ya abierta', async () => {
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'u1', email: 'yo@correo.com' } } },
    });

    const { result } = await montar();

    expect(result.current.estado).toEqual({
      modo: 'autenticado',
      userId: 'u1',
      email: 'yo@correo.com',
    });
  });

  it('descarta sólo la sesión local si Supabase limita su renovación', async () => {
    auth.getSession.mockResolvedValue({
      data: { session: null },
      error: { message: 'Too Many Requests', status: 429 },
    });

    const { result } = await montar();

    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(result.current.estado.modo).toBe('anonimo');
    expect(result.current.error).toMatch(/sesión guardada/i);
  });

  it('elimina un refresh token inválido para no repetir el 400 en cada apertura', async () => {
    auth.getSession.mockResolvedValue({
      data: { session: null },
      error: {
        message: 'Invalid Refresh Token: Refresh Token Not Found',
        status: 400,
        code: 'refresh_token_not_found',
      },
    });

    const { result } = await montar();

    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(result.current.estado.modo).toBe('anonimo');
    expect(result.current.error).toMatch(/venció.*vuelve a entrar/i);
  });

  it('no cierra una sesión todavía válida por un fallo de renovación anticipada', async () => {
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'u1', email: 'yo@correo.com' } } },
      error: {
        message: 'Invalid Refresh Token: Refresh Token Not Found',
        status: 400,
        code: 'refresh_token_not_found',
      },
    });

    const { result } = await montar();

    expect(auth.signOut).not.toHaveBeenCalled();
    expect(result.current.estado.modo).toBe('autenticado');
  });

  it('sigue el cierre de sesión hecho en otra pestaña', async () => {
    // Sin esto, esta pestaña se queda escribiendo contra un cliente muerto.
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'u1', email: 'yo@correo.com' } } },
    });
    const { result } = await montar();

    const avisar = auth.onAuthStateChange.mock.calls[0][0];
    act(() => avisar('SIGNED_OUT', null));

    expect(result.current.estado.modo).toBe('anonimo');
  });

  it('se da de baja del listener al desmontarse', async () => {
    const unsubscribe = vi.fn();
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe } } });

    const { unmount } = await montar();
    unmount();

    expect(unsubscribe).toHaveBeenCalled();
  });
});

describe('useSesion — abrir con la sesión guardada', () => {
  const guardar = (id: string, dueno = id) => {
    localStorage.setItem('sb-proyecto-auth-token', JSON.stringify({
      access_token: 'vencido', refresh_token: 'r1', user: { id, email: `${id}@correo.com` },
    }));
    localStorage.setItem('finanzas:preferencias:dueno', dueno);
  };
  const SIN_SENAL = { data: { session: null }, error: { message: 'Failed to fetch' } };

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('entra de una mientras Supabase renueva el token', () => {
    guardar('ana');
    auth.getSession.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useSesion());
    expect(result.current.estado).toEqual({ modo: 'autenticado', userId: 'ana', email: 'ana@correo.com' });
  });

  it('espera si la sesión no es de la última cuenta que usó este aparato', () => {
    guardar('ana', 'beto');
    auth.getSession.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useSesion());
    expect(result.current.estado.modo).toBe('cargando');
  });

  it('espera si la dirección trae un acceso nuevo', () => {
    guardar('ana');
    window.history.replaceState(null, '', '/app#access_token=otro');
    auth.getSession.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useSesion());
    expect(result.current.estado.modo).toBe('cargando');
  });

  it('sale a la entrada si Supabase dice que esa sesión ya no vale', async () => {
    guardar('ana');
    auth.getSession.mockResolvedValue({
      data: { session: null },
      error: { message: 'Invalid Refresh Token', code: 'refresh_token_not_found', status: 400 },
    });
    const { result } = renderHook(() => useSesion());
    await waitFor(() => expect(result.current.estado.modo).toBe('anonimo'));
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('sin señal sigue dentro, aunque el primer aviso llegue vacío', async () => {
    guardar('ana');
    auth.getSession.mockResolvedValue(SIN_SENAL);
    const { result } = renderHook(() => useSesion());
    await act(async () => { auth.onAuthStateChange.mock.calls[0][0]('INITIAL_SESSION', null); });
    expect(result.current.estado.modo).toBe('autenticado');
  });

  it('confirmar la misma sesión no cambia el estado', async () => {
    guardar('ana');
    const sesion = { user: { id: 'ana', email: 'ana@correo.com' } };
    auth.getSession.mockResolvedValue({ data: { session: sesion } });
    const { result } = renderHook(() => useSesion());
    const antes = result.current.estado;
    await act(async () => { auth.onAuthStateChange.mock.calls[0][0]('TOKEN_REFRESHED', sesion); });
    expect(result.current.estado).toBe(antes);
  });
});

describe('useSesion — código de verificación del registro', () => {
  const SESION_NUEVA = { user: { id: 'nuevo', email: 'ana@correo.com', user_metadata: {} } };

  it('confirma la cuenta con el correo y el código que escribió la persona', async () => {
    const { result } = await montar();

    await act(() => result.current.verificarCodigo(' ana@correo.com ', '482916'));

    expect(auth.verifyOtp).toHaveBeenCalledWith({
      email: 'ana@correo.com',
      token: '482916',
      type: 'signup',
    });
  });

  it('retiene la sesión nueva hasta que la persona toca «Entrar»', async () => {
    // Si la sesión pasara en el acto, la app desmontaría la pantalla antes del chulo.
    auth.verifyOtp.mockImplementation(async () => {
      avisar('SIGNED_IN', SESION_NUEVA);
      return { data: { session: SESION_NUEVA }, error: null };
    });
    const { result } = await montar();
    const avisar = auth.onAuthStateChange.mock.calls[0][0];

    let resultado: Awaited<ReturnType<typeof result.current.verificarCodigo>> | undefined;
    await act(async () => {
      resultado = await result.current.verificarCodigo('ana@correo.com', '482916');
    });

    expect(resultado).toEqual({ ok: true });
    expect(result.current.estado.modo).toBe('anonimo');

    act(() => result.current.soltarSesion());

    expect(result.current.estado).toEqual({
      modo: 'autenticado',
      userId: 'nuevo',
      email: 'ana@correo.com',
    });
  });

  it('distingue un código equivocado de un fallo de red', async () => {
    const { result } = await montar();

    auth.verifyOtp.mockResolvedValueOnce({
      data: { session: null },
      error: { message: 'Token has expired or is invalid', status: 403, code: 'otp_expired' },
    });
    const malo = await result.current.verificarCodigo('ana@correo.com', '111111');
    expect(malo).toEqual({ ok: false, motivo: 'codigo', mensaje: 'Ese código no coincide o ya venció.' });

    auth.verifyOtp.mockRejectedValueOnce(new Error('Failed to fetch'));
    const sinRed = await result.current.verificarCodigo('ana@correo.com', '111111');
    expect(sinRed).toMatchObject({ ok: false, motivo: 'otro' });
  });

  it('tras un código equivocado deja de retener: un inicio de sesión normal entra directo', async () => {
    auth.verifyOtp.mockResolvedValue({
      data: { session: null },
      error: { message: 'Token has expired or is invalid', code: 'otp_expired' },
    });
    const { result } = await montar();
    const avisar = auth.onAuthStateChange.mock.calls[0][0];

    await act(() => result.current.verificarCodigo('ana@correo.com', '111111'));
    act(() => avisar('SIGNED_IN', SESION_NUEVA));

    expect(result.current.estado.modo).toBe('autenticado');
  });

  it('reenvía el código del registro y traduce la espera obligatoria', async () => {
    const { result } = await montar();

    expect(await result.current.reenviarCodigo('ana@correo.com')).toBeNull();
    expect(auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'ana@correo.com' });

    auth.resend.mockResolvedValueOnce({
      error: { message: 'For security purposes, you can only request this after 42 seconds.', status: 429 },
    });
    expect(await result.current.reenviarCodigo('ana@correo.com')).toBe(
      'Por seguridad, espera un minuto antes de pedir otro código.',
    );
  });
});

describe('useSesion — un celular compartido por varias cuentas', () => {
  const BIENVENIDA = 'finanzas:onboarding:terminado';
  const GUIA = 'finanzas:guia:basica';
  const PRIVACIDAD = 'finanzas:modo-privacidad';
  const FAVORITA = 'finanzas:cuenta-favorita';
  const sesionDe = (id: string, user_metadata: Record<string, unknown> = {}) => ({
    user: { id, email: `${id}@correo.com`, user_metadata },
  });

  /** Lo que deja en el aparato alguien que ya usó la app. */
  const dejarRastro = () => {
    localStorage.setItem(BIENVENIDA, 'si');
    localStorage.setItem(GUIA, 'si');
    localStorage.setItem(PRIVACIDAD, 'si');
    localStorage.setItem(FAVORITA, 'cuenta-de-ana');
  };

  beforeEach(() => localStorage.clear());

  it('la cuenta nueva ve la bienvenida aunque otra persona ya la hubiera terminado ahí', async () => {
    auth.getSession.mockResolvedValue({ data: { session: sesionDe('ana', { [BIENVENIDA]: true }) } });
    await montar();
    const avisar = auth.onAuthStateChange.mock.calls[0][0];
    dejarRastro();

    act(() => avisar('SIGNED_OUT', null));
    act(() => avisar('SIGNED_IN', sesionDe('beto')));

    for (const clave of [BIENVENIDA, GUIA, PRIVACIDAD, FAVORITA]) {
      expect(localStorage.getItem(clave), clave).toBeNull();
    }
  });

  it('también cuando la cuenta se confirma con el código del correo', async () => {
    auth.getSession.mockResolvedValue({ data: { session: sesionDe('ana') } });
    const { result } = await montar();
    const avisar = auth.onAuthStateChange.mock.calls[0][0];
    dejarRastro();
    act(() => avisar('SIGNED_OUT', null));

    auth.verifyOtp.mockResolvedValue({ data: { session: sesionDe('beto') }, error: null });
    await act(async () => { await result.current.verificarCodigo('beto@correo.com', '482916'); });
    act(() => result.current.soltarSesion());

    expect(localStorage.getItem(BIENVENIDA)).toBeNull();
  });

  it('cubre los celulares que ya traían marcas sin dueño y estaban con la sesión cerrada', async () => {
    dejarRastro();
    const primera = await montar();
    primera.unmount();

    // Google recarga la página: la cuenta nueva aparece ya en getSession.
    auth.getSession.mockResolvedValue({ data: { session: sesionDe('beto') } });
    await montar();

    expect(localStorage.getItem(BIENVENIDA)).toBeNull();
  });

  it('no le repite la bienvenida a quien ya tenía la sesión abierta al actualizar', async () => {
    dejarRastro();
    auth.getSession.mockResolvedValue({ data: { session: sesionDe('ana') } });
    await montar();

    expect(localStorage.getItem(BIENVENIDA)).toBe('si');
    expect(localStorage.getItem(PRIVACIDAD)).toBe('si');
  });

  it('no da por cerrada la sesión cuando solo falló la red', async () => {
    dejarRastro();
    auth.getSession.mockResolvedValue({ data: { session: null }, error: { message: 'Failed to fetch' } });
    const primera = await montar();
    primera.unmount();

    auth.getSession.mockResolvedValue({ data: { session: sesionDe('ana') } });
    await montar();

    expect(localStorage.getItem(BIENVENIDA)).toBe('si');
  });

  it('a la misma persona no le borra nada al salir y volver a entrar', async () => {
    auth.getSession.mockResolvedValue({ data: { session: sesionDe('ana') } });
    await montar();
    const avisar = auth.onAuthStateChange.mock.calls[0][0];
    dejarRastro();

    act(() => avisar('SIGNED_OUT', null));
    act(() => avisar('SIGNED_IN', sesionDe('ana')));

    expect(localStorage.getItem(BIENVENIDA)).toBe('si');
    expect(localStorage.getItem(FAVORITA)).toBe('cuenta-de-ana');
  });

  it('quien vuelve después de otra persona recupera sus ajustes desde su cuenta', async () => {
    auth.getSession.mockResolvedValue({ data: { session: sesionDe('beto') } });
    await montar();
    const avisar = auth.onAuthStateChange.mock.calls[0][0];

    act(() => avisar('SIGNED_OUT', null));
    act(() => avisar('SIGNED_IN', sesionDe('ana', {
      [BIENVENIDA]: true,
      [GUIA]: true,
      [PRIVACIDAD]: true,
      'finanzas:resumen:decisiones': false,
      'finanzas:recordatorio-racha:activo': true,
      'finanzas:recordatorio-racha:hora': '21:00',
    })));

    expect(localStorage.getItem(BIENVENIDA)).toBe('si');
    expect(localStorage.getItem(GUIA)).toBe('si');
    expect(localStorage.getItem(PRIVACIDAD)).toBe('si');
    expect(localStorage.getItem('finanzas:resumen:decisiones')).toBe('no');
    expect(localStorage.getItem('finanzas:recordatorio-racha:activo')).toBe('si');
    expect(localStorage.getItem('finanzas:recordatorio-racha:hora')).toBe('21:00');
  });
});
