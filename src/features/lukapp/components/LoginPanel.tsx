import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import type { Sesion } from '../data/useSesion';
import type { Tema } from '../data/useTema';
import { BrandMark } from './BrandMark';
import { TemaToggle } from './TemaToggle';
import { ChecklistContrasena } from './ChecklistContrasena';
import { BotonGoogle } from './BotonGoogle';
import { LARGO_MINIMO_CONTRASENA, validarContrasenaSegura } from '../../../lib/seguridad';
import { useMovimientoReducido } from '../lib/useMovimientoReducido';
import { APODO_MAXIMO, APODO_MINIMO, validarApodo } from '../../../lib/apodo';
import { esDominioAppPrincipal } from '../lib/dominios';

interface LoginPanelProps {
  sesion: Sesion;
  tema: Tema;
  onCambiarTema: (tema: Tema) => void;
  permitirRegistro?: boolean;
  modoInicial?: Modo;
}

type Modo = 'entrar' | 'registrarse' | 'recuperar' | 'actualizar';
type EstadoApodo = 'vacio' | 'corto' | 'invalido' | 'comprobando' | 'libre' | 'cogido';
const MINIMO_PASSWORD = LARGO_MINIMO_CONTRASENA;

export const LoginPanel: React.FC<LoginPanelProps> = ({
  sesion,
  tema,
  onCambiarTema,
  permitirRegistro = true,
  modoInicial,
}) => {
  const movimientoReducido = useMovimientoReducido();
  const ocultarRegresoPortada = esDominioAppPrincipal();
  const [modo, setModo] = useState<Modo>(() => modoInicial ?? (sesion.enRecuperacion ? 'actualizar' : 'entrar'));
  const [recordarme, setRecordarme] = useState(() => {
    try {
      return localStorage.getItem('lukapp_recordar_usuario') !== 'false';
    } catch {
      return true;
    }
  });
  const [identidad, setIdentidad] = useState(() => {
    try {
      return localStorage.getItem('lukapp_correo_guardado') || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [usuario, setUsuario] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [recuperadoEnviado, setRecuperadoEnviado] = useState(false);
  const [passwordActualizada, setPasswordActualizada] = useState(false);
  const [apodo, setApodo] = useState<EstadoApodo>('vacio');

  useEffect(() => {
    // Detectar si el usuario llega desde un enlace de recuperación de contraseña
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      const params = new URLSearchParams(window.location.search);
      if (hash.includes('type=recovery') || params.get('type') === 'recovery' || sesion.enRecuperacion) {
        setModo('actualizar');
      }
    }
  }, [sesion.enRecuperacion]);

  const peticion = useRef(0);
  useEffect(() => {
    if (modo !== 'registrarse') return;
    // Cada tecla invalida la comprobación anterior, aunque ahora no toque
    // preguntar: si no, su respuesta tardía daba por libre un apodo reservado.
    const mia = ++peticion.current;
    const limpio = usuario.trim();
    if (limpio === '') {
      setApodo('vacio');
      return;
    }
    if (limpio.length < APODO_MINIMO) {
      setApodo('corto');
      return;
    }
    // Las mismas reglas que al cambiar el nombre (src/lib/apodo.ts): el apodo se
    // ve en el ranking y no puede hacerse pasar por el equipo de LukApp.
    if (!validarApodo(limpio).ok) {
      setApodo('invalido');
      return;
    }

    setApodo('comprobando');
    const id = setTimeout(async () => {
      const libre = await sesion.usuarioDisponible(limpio);
      if (mia === peticion.current) setApodo(libre ? 'libre' : 'cogido');
    }, 450);

    return () => clearTimeout(id);
  }, [usuario, sesion, modo]);

  const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identidad.trim());
  const errorPassword =
    modo === 'registrarse'
      ? validarContrasenaSegura(password, [usuario, identidad])
      : modo === 'actualizar'
        ? validarContrasenaSegura(password)
        : null;
  const listo =
    modo === 'entrar'
      ? identidad.trim() !== '' && password.length > 0
      : modo === 'registrarse'
      ? correoValido && !errorPassword && apodo === 'libre' && !sesion.ocupado
      : modo === 'recuperar'
      ? correoValido && !sesion.ocupado
      : !errorPassword && !sesion.ocupado;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    if (modo === 'entrar') {
      try {
        if (recordarme && identidad.trim()) {
          localStorage.setItem('lukapp_correo_guardado', identidad.trim());
          localStorage.setItem('lukapp_recordar_usuario', 'true');
        } else {
          localStorage.removeItem('lukapp_correo_guardado');
          localStorage.setItem('lukapp_recordar_usuario', 'false');
        }
      } catch {
        // Ignorar si localStorage no está disponible
      }
      await sesion.entrar(identidad.trim(), password);
    } else if (modo === 'registrarse') {
      await sesion.registrarse(identidad.trim(), password, usuario.trim());
      setEnviado(true);
    } else if (modo === 'recuperar') {
      const ok = await sesion.recuperarPassword(identidad.trim());
      if (ok) setRecuperadoEnviado(true);
    } else if (modo === 'actualizar') {
      const ok = await sesion.actualizarPassword(password);
      if (ok) setPasswordActualizada(true);
    }
  };

  const cambiarModo = (siguiente: Modo) => {
    setModo(siguiente);
    sesion.limpiarError();
    setEnviado(false);
    setRecuperadoEnviado(false);
    setPasswordActualizada(false);
  };

  const campo =
    'w-full rounded-[var(--fin-r-card)] border border-[var(--fin-line)]/60 bg-[var(--fin-bg)]/80 pl-10 pr-4 py-4 text-[17px] font-normal text-[var(--fin-ink)] placeholder:text-[var(--fin-ink-ghost)] transition-all duration-200 focus:border-[var(--fin-accent)] focus:bg-[var(--fin-card)] focus:outline-none focus:ring-2 focus:ring-[var(--fin-accent)]/25';

  const marca = (
    <>
      <span className="login-nativo-marca-brillo absolute -inset-2.5 rounded-[var(--fin-r-card)] bg-gradient-to-r from-violet-500/30 via-purple-500/20 to-lime-400/30 blur-xl animate-pulse" />
      <span className="relative flex h-16 w-16 items-center justify-center rounded-[1.4rem] border border-[var(--fin-line)] bg-[var(--fin-card)] shadow-[0_4px_20px_-2px_rgb(0_0_0/0.15)]">
        <span
          className="absolute inset-0 rounded-[1.4rem] opacity-80"
          style={{
            background:
              'radial-gradient(120% 120% at 15% 15%, #7c3aed35, transparent 55%), radial-gradient(120% 120% at 85% 30%, #a3e63535, transparent 55%), radial-gradient(120% 120% at 50% 100%, #6d28d935, transparent 55%)',
          }}
          aria-hidden
        />
        <BrandMark className="relative h-8 w-8" />
      </span>
    </>
  );

  const exito = modo === 'registrarse' && enviado && !sesion.error && !sesion.ocupado;

  return (
    <div className="login-nativo-fondo relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[var(--fin-bg)] px-5 py-10 selection:bg-[var(--fin-accent)] selection:text-[var(--fin-on-accent)]">
      {/* Dynamic Background Grid Pattern */}
      <div
        className="login-nativo-puntos pointer-events-none absolute inset-0 bg-[radial-gradient(var(--fin-line)_1px,transparent_1px)] [background-size:28px_28px] opacity-30 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_45%,#000_60%,transparent_100%)]"
        aria-hidden="true"
      />

      {/* Aurora Ambient Background Glowing Spheres */}
      <div className="fin-aurora" aria-hidden="true" />

      <motion.div
        animate={movimientoReducido ? { scale: 1, rotate: 0, opacity: 0.35 } : {
          scale: [1, 1.2, 1],
          rotate: [0, 90, 0],
          opacity: [0.35, 0.6, 0.35],
        }}
        transition={{ duration: 16, repeat: movimientoReducido ? 0 : Infinity, ease: 'easeInOut' }}
        className="login-nativo-halo pointer-events-none absolute -left-40 -top-40 h-[500px] w-[500px] rounded-[var(--fin-r-pill)] bg-gradient-to-br from-amber-500/25 via-sky-500/15 to-transparent blur-[120px]"
        aria-hidden="true"
      />
      <motion.div
        animate={movimientoReducido ? { scale: 1, rotate: 0, opacity: 0.3 } : {
          scale: [1, 1.25, 1],
          rotate: [0, -90, 0],
          opacity: [0.3, 0.55, 0.3],
        }}
        transition={{ duration: 18, repeat: movimientoReducido ? 0 : Infinity, ease: 'easeInOut', delay: 2 }}
        className="login-nativo-halo pointer-events-none absolute -bottom-40 -right-40 h-[550px] w-[550px] rounded-[var(--fin-r-pill)] bg-gradient-to-tl from-emerald-500/25 via-amber-500/15 to-transparent blur-[130px]"
        aria-hidden="true"
      />

      <div className="absolute right-5 top-5 z-20">
        <TemaToggle tema={tema} onCambiar={onCambiarTema} />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-[27rem]"
      >
        {/* Brand Header */}
        <div className="mb-7 flex flex-col items-center text-center">
          {ocultarRegresoPortada ? (
            <div className="relative mb-4 flex items-center justify-center" aria-hidden="true">
              {marca}
            </div>
          ) : (
            <div className="relative mb-4 flex items-center justify-center">{marca}</div>
          )}

          <h1 className="text-[28px] font-bold tracking-tight text-[var(--fin-ink)]">
            LukApp
          </h1>
          <p className="mt-1 text-[15px] leading-relaxed text-[var(--fin-ink-soft)]">
            {modo === 'entrar'
              ? 'Tu plata tiene historia. Aquí la entiendes.'
              : 'Crea tu cuenta y dale contexto a cada peso.'}
          </p>
        </div>

        {/* Form Card Container */}
        <div className="login-nativo-tarjeta relative overflow-hidden rounded-[var(--fin-r-sheet)] border border-[var(--fin-line)]/90 bg-[var(--fin-card)]/90 p-6 shadow-[0_8px_32px_-4px_rgb(0_0_0/0.16),0_24px_64px_-16px_rgb(0_0_0/0.3)] backdrop-blur-2xl sm:p-8 before:absolute before:inset-x-0 before:top-0 before:h-[1px] before:bg-gradient-to-r before:from-transparent before:via-amber-400/40 before:to-transparent">
          {exito ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center py-2 text-center"
            >
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[var(--fin-r-card)] bg-[var(--fin-in-bg)] text-[var(--fin-in)] shadow-inner">
                <MailCheck size={32} strokeWidth={2} />
              </div>
              <h2 className="text-[20px] font-bold text-[var(--fin-ink)]">¡Revisa tu correo!</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[var(--fin-ink-soft)]">
                Te enviamos un enlace de confirmación a{' '}
                <strong className="text-[var(--fin-ink)]">{identidad.trim()}</strong>. Ábrelo para
                activar tu cuenta y empezar.
              </p>
              <button
                type="button"
                onClick={() => cambiarModo('entrar')}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-[var(--fin-r-card)] bg-[var(--fin-accent)] px-6 py-4 text-[15px] font-bold text-[var(--fin-on-accent)] shadow-lg shadow-amber-500/20 transition-all hover:bg-[var(--fin-accent-hover)]"
              >
                Ya lo confirmé, quiero entrar
                <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
              </button>
            </motion.div>
          ) : modo === 'recuperar' && recuperadoEnviado && !sesion.error && !sesion.ocupado ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center py-2 text-center"
            >
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[var(--fin-r-card)] bg-[var(--fin-warn-bg)] text-[var(--fin-warn-ink)] shadow-inner">
                <MailCheck size={32} strokeWidth={2} />
              </div>
              <h2 className="text-[20px] font-bold text-[var(--fin-ink)]">¡Enlace enviado!</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[var(--fin-ink-soft)]">
                Te enviamos un enlace para restaurar tu contraseña a{' '}
                <strong className="text-[var(--fin-ink)]">{identidad.trim()}</strong>. Ábrelo para ingresar tu nueva contraseña. Si no lo ves en unos minutos, revisa tu carpeta de spam.
              </p>
              <button
                type="button"
                onClick={() => cambiarModo('entrar')}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-[var(--fin-r-card)] bg-[var(--fin-accent)] px-6 py-4 text-[15px] font-bold text-[var(--fin-on-accent)] shadow-lg shadow-amber-500/20 transition-all hover:bg-[var(--fin-accent-hover)]"
              >
                Volver a Iniciar sesión
                <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
              </button>
            </motion.div>
          ) : modo === 'actualizar' && passwordActualizada && !sesion.error && !sesion.ocupado ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center py-2 text-center"
            >
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[var(--fin-r-card)] bg-[var(--fin-in-bg)] text-[var(--fin-in)] shadow-inner">
                <Check size={32} strokeWidth={2.5} />
              </div>
              <h2 className="text-[20px] font-bold text-[var(--fin-ink)]">¡Contraseña actualizada!</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[var(--fin-ink-soft)]">
                Tu contraseña ha sido cambiada correctamente. Ya puedes acceder con tus nuevas credenciales.
              </p>
              <button
                type="button"
                onClick={() => {
                  sesion.finalizarRecuperacion();
                  cambiarModo('entrar');
                }}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-[var(--fin-r-card)] bg-[var(--fin-accent)] px-6 py-4 text-[15px] font-bold text-[var(--fin-on-accent)] shadow-lg shadow-amber-500/20 transition-all hover:bg-[var(--fin-accent-hover)]"
              >
                Entrar a LukApp
                <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
              </button>
            </motion.div>
          ) : (
            <form onSubmit={enviar} noValidate>
              {permitirRegistro && (modo === 'entrar' || modo === 'registrarse') ? (
                <div className="mb-6 grid grid-cols-2 gap-1 rounded-[var(--fin-r-card)] border border-[var(--fin-line)]/50 bg-[var(--fin-soft)] p-1">
                  {(
                    [
                      { id: 'entrar', label: 'Entrar' },
                      { id: 'registrarse', label: 'Crear cuenta' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => cambiarModo(item.id)}
                      aria-pressed={modo === item.id}
                      className="relative rounded-[var(--fin-r-control)] px-4 py-3 text-[13px] font-bold transition-colors"
                    >
                      {modo === item.id ? (
                        <motion.span
                          layoutId="fin-login-pastilla"
                          transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                          className="absolute inset-0 rounded-[var(--fin-r-control)] bg-[var(--fin-card)] shadow-sm"
                        />
                      ) : null}
                      <span
                        className={`relative z-10 ${
                          modo === item.id ? 'text-[var(--fin-ink)]' : 'text-[var(--fin-ink-soft)]'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}

              {modo === 'entrar' || modo === 'registrarse' ? (
                permitirRegistro ? (
                  <BotonGoogle onClick={sesion.entrarConGoogle} deshabilitado={sesion.ocupado} />
                ) : (
                  <p className="mb-5 text-center text-[13px] text-[var(--fin-ink-faint)]">
                    Accede con tu correo electrónico.
                  </p>
                )
              ) : null}

              {modo === 'recuperar' ? (
                <div className="mb-5 flex items-center justify-between border-b border-[var(--fin-line)]/50 pb-3">
                  <div className="flex items-center gap-2 text-[15px] font-bold text-[var(--fin-ink)]">
                    <KeyRound className="h-4 w-4 text-[var(--fin-warn-ink)]" />
                    Restaurar contraseña
                  </div>
                  <button
                    type="button"
                    onClick={() => cambiarModo('entrar')}
                    className="flex items-center gap-1 text-[13px] font-semibold text-[var(--fin-ink-faint)] transition-colors hover:text-[var(--fin-ink)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Volver
                  </button>
                </div>
              ) : modo === 'actualizar' ? (
                <div className="mb-5 flex items-center gap-2 border-b border-[var(--fin-line)]/50 pb-3 text-[15px] font-bold text-[var(--fin-ink)]">
                  <Lock className="h-4 w-4 text-[var(--fin-warn-ink)]" />
                  Ingresa tu nueva contraseña
                </div>
              ) : null}

              <AnimatePresence mode="wait">
                <motion.div
                  key={modo}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22 }}
                  className="flex flex-col gap-4.5"
                >
                  {/* Field: Tu Nombre / Apodo (Registration Only) */}
                  {modo === 'registrarse' ? (
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <label
                          htmlFor="login-usuario"
                          className="block text-[13px] font-bold uppercase tracking-wider text-[var(--fin-ink-faint)]"
                        >
                          Tu nombre / apodo
                        </label>
                        <ApodoAviso estado={apodo} valor={usuario} />
                      </div>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fin-ink-faint)]" />
                        <input
                          id="login-usuario"
                          type="text"
                          value={usuario}
                          onChange={(e) => setUsuario(e.target.value)}
                          placeholder="Ej. Julián"
                          maxLength={APODO_MAXIMO}
                          autoComplete="nickname"
                          spellCheck={false}
                          required
                          className={campo}
                        />
                      </div>
                    </div>
                  ) : null}

                  {/* Field: Tu Correo (Not needed in 'actualizar') */}
                  {modo !== 'actualizar' ? (
                    <div>
                      <label
                        htmlFor="login-identidad"
                        className="mb-2 block text-[13px] font-bold uppercase tracking-wider text-[var(--fin-ink-faint)]"
                      >
                        Tu correo
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fin-ink-faint)]" />
                        <input
                          id="login-identidad"
                          type={modo === 'entrar' ? 'text' : 'email'}
                          value={identidad}
                          onChange={(e) => setIdentidad(e.target.value)}
                          placeholder="tu@correo.com"
                          // Se entra con el correo: es lo que el gestor de contraseñas debe
                          // guardar como usuario, no el apodo.
                          autoComplete={modo === 'recuperar' ? 'email' : 'username'}
                          inputMode="email"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          required
                          className={campo}
                        />
                      </div>
                    </div>
                  ) : null}

                  {/* Field: Contraseña (Not needed in 'recuperar') */}
                  {modo !== 'recuperar' ? (
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <label
                          htmlFor="login-password"
                          className="block text-[13px] font-bold uppercase tracking-wider text-[var(--fin-ink-faint)]"
                        >
                          {modo === 'actualizar' ? 'Nueva contraseña' : 'Contraseña'}
                        </label>
                        {modo === 'entrar' ? (
                          <button
                            type="button"
                            onClick={() => cambiarModo('recuperar')}
                            className="text-[13px] font-semibold text-[var(--fin-warn-ink)] transition-colors hover:text-[var(--fin-warn-ink)]"
                          >
                            ¿Olvidaste tu contraseña?
                          </button>
                        ) : null}
                      </div>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fin-ink-faint)]" />
                        <input
                          id="login-password"
                          type={verPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
                          required
                          minLength={modo === 'entrar' ? 1 : MINIMO_PASSWORD}
                          aria-describedby={modo === 'entrar' ? undefined : 'login-requisitos-clave'}
                          className={`${campo} pr-12`}
                        />
                        <button
                          type="button"
                          onClick={() => setVerPassword((v) => !v)}
                          aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                          aria-pressed={verPassword}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-[var(--fin-r-control)] p-3 text-[var(--fin-ink-faint)] transition-colors hover:text-[var(--fin-ink)]"
                        >
                          {verPassword ? (
                            <EyeOff className="h-4 w-4" strokeWidth={2.25} />
                          ) : (
                            <Eye className="h-4 w-4" strokeWidth={2.25} />
                          )}
                        </button>
                      </div>
                      {modo !== 'entrar' ? (
                        <ChecklistContrasena
                          id="login-requisitos-clave"
                          contrasena={password}
                          identificadores={modo === 'registrarse' ? [usuario, identidad] : []}
                        />
                      ) : null}
                    </div>
                  ) : null}

                  {/* Recuérdame (solo al entrar) */}
                  {modo === 'entrar' ? (
                    <div className="flex items-center justify-between pt-0.5">
                      <label className="group flex cursor-pointer select-none items-center gap-2 text-[13px] text-[var(--fin-ink-soft)] transition-colors hover:text-[var(--fin-ink)]">
                        <input
                          type="checkbox"
                          checked={recordarme}
                          onChange={(e) => setRecordarme(e.target.checked)}
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`flex h-[18px] w-[18px] items-center justify-center rounded-[var(--fin-r-control)] border shadow-sm transition-[background-color,border-color,color,transform] duration-150 group-hover:border-[var(--fin-accent)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--fin-accent)]/40 peer-active:scale-95 ${
                            recordarme
                              ? 'border-[var(--fin-accent)] bg-[var(--fin-accent)] text-[var(--fin-on-accent)]'
                              : 'border-[var(--fin-line)] bg-transparent text-transparent'
                          }`}
                        >
                          {recordarme ? <Check className="h-3.5 w-3.5" strokeWidth={3.5} /> : null}
                        </span>
                        <span>Recuérdame</span>
                      </label>
                    </div>
                  ) : null}
                </motion.div>
              </AnimatePresence>

              {/* Error Message Alert */}
              <AnimatePresence>
                {sesion.error ? (
                  <motion.p
                    role="alert"
                    initial={{ opacity: 0, height: 0, marginTop: 0 }}
                    animate={{ opacity: 1, height: 'auto', marginTop: 18 }}
                    exit={{ opacity: 0, height: 0, marginTop: 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex items-start gap-3 overflow-hidden rounded-[var(--fin-r-card)] border border-[var(--fin-out)]/30 bg-[var(--fin-out-bg)] px-4 py-3 text-[15px] leading-relaxed text-[var(--fin-out)]"
                  >
                    <AlertTriangle className="mt-1 h-4 w-4 shrink-0" strokeWidth={2.5} />
                    {sesion.error}
                  </motion.p>
                ) : null}
              </AnimatePresence>

              {/* Submit CTA Button */}
              <motion.button
                type="submit"
                disabled={sesion.ocupado || !listo}
                whileHover={listo && !sesion.ocupado ? { scale: 1.015 } : undefined}
                whileTap={listo && !sesion.ocupado ? { scale: 0.985 } : undefined}
                className="group relative mt-6 flex w-full items-center justify-center gap-3 rounded-[var(--fin-r-card)] bg-[var(--fin-accent)] px-6 py-4 text-[17px] font-bold text-[var(--fin-on-accent)] shadow-lg transition-all duration-300 hover:bg-[var(--fin-accent-hover)] disabled:cursor-not-allowed disabled:opacity-30 disabled:shadow-none"
              >
                {sesion.ocupado ? (
                  <>
                    <Loader2 className="h-4.5 w-4.5 animate-spin" strokeWidth={2.5} />
                    {modo === 'entrar'
                      ? 'Entrando…'
                      : modo === 'registrarse'
                      ? 'Creando tu cuenta…'
                      : modo === 'recuperar'
                      ? 'Enviando enlace…'
                      : 'Guardando nueva contraseña…'}
                  </>
                ) : (
                  <>
                    {modo === 'entrar'
                      ? 'Entrar'
                      : modo === 'registrarse'
                      ? 'Crear mi cuenta'
                      : modo === 'recuperar'
                      ? 'Restaurar contraseña'
                      : 'Guardar contraseña'}
                    <ArrowRight
                      className="h-4.5 w-4.5 transition-transform group-hover:translate-x-1"
                      strokeWidth={2.5}
                    />
                  </>
                )}
              </motion.button>

              {/* Switch Mode Toggle Link */}
              {modo === 'recuperar' ? (
                <div className="mt-5 text-center">
                  <button
                    type="button"
                    onClick={() => cambiarModo('entrar')}
                    className="text-[13px] font-semibold text-[var(--fin-ink-soft)] transition-colors hover:text-[var(--fin-ink)]"
                  >
                    ¿Recordaste tu contraseña?{' '}
                    <span className="text-[var(--fin-warn-ink)] underline underline-offset-2 hover:text-[var(--fin-warn-ink)]">
                      Iniciar sesión
                    </span>
                  </button>
                </div>
              ) : permitirRegistro && (modo === 'entrar' || modo === 'registrarse') ? (
                <div className="mt-5 text-center">
                  <button
                    type="button"
                    onClick={() => cambiarModo(modo === 'entrar' ? 'registrarse' : 'entrar')}
                    className="text-[13px] font-semibold text-[var(--fin-ink-soft)] transition-colors hover:text-[var(--fin-ink)]"
                  >
                    {modo === 'entrar' ? (
                      <>
                        ¿No tienes cuenta?{' '}
                        <span className="text-[var(--fin-warn-ink)] underline underline-offset-2 hover:text-[var(--fin-warn-ink)]">
                          Crear cuenta
                        </span>
                      </>
                    ) : (
                      <>
                        ¿Ya tienes cuenta?{' '}
                        <span className="text-[var(--fin-warn-ink)] underline underline-offset-2 hover:text-[var(--fin-warn-ink)]">
                          Iniciar sesión
                        </span>
                      </>
                    )}
                  </button>
                </div>
              ) : null}
            </form>
          )}

          {/* Footer Features / Trust Highlights */}
          <div className="mt-7 flex items-center justify-center gap-6 border-t border-[var(--fin-line)]/50 pt-5 text-[13px] font-medium text-[var(--fin-ink-faint)]">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--fin-in)]" />
              Tus datos son privados
            </span>
            <span className="flex items-center gap-2">
              <Smartphone className="h-3.5 w-3.5 text-sky-400" />
              Integración con iOS
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

const ApodoAviso: React.FC<{ estado: EstadoApodo; valor: string }> = ({ estado, valor }) => {
  if (estado === 'vacio') return null;

  if (estado === 'invalido') {
    const reglas = validarApodo(valor);
    return reglas.ok ? null : <span role="alert" className="text-right text-[13px] font-medium text-[var(--fin-warn-ink)]">{reglas.error}</span>;
  }
  if (estado === 'corto') {
    return <span className="text-[13px] font-medium text-[var(--fin-warn-ink)]">mín. {APODO_MINIMO} letras</span>;
  }

  if (estado === 'comprobando') {
    return (
      <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--fin-ink-faint)]">
        <Loader2 className="h-3 w-3 animate-spin" />
        comprobando
      </span>
    );
  }

  if (estado === 'libre') {
    return (
      <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[var(--fin-in)]">
        <Check className="h-3 w-3" strokeWidth={3} />
        disponible
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[var(--fin-out)]">
      <X className="h-3 w-3" strokeWidth={3} />
      ya tomado
    </span>
  );
};
