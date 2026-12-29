import React, { useEffect, useState } from 'react';
import { Loader2, Pencil } from 'lucide-react';
import { NOMBRE_MAXIMO, telefonoLegible, validarNombre, validarTelefono } from '../../../lib/datosPersonales';
import { guardarDatosPersonales, leerDatosPersonales, type DatosPersonales } from '../data/datosPersonales';

const CLASE_CAMPO =
  'rounded-[var(--fin-r-control)] border border-[var(--fin-line)] bg-[var(--fin-bg)] px-3 py-3 text-[16px] text-[var(--fin-ink)] outline-none focus:border-[var(--fin-accent)]';

/** Nombre y celular, para verlos, corregirlos o completarlos si la cuenta es de antes de que se pidieran. */
export const MisDatos: React.FC = () => {
  const [datos, setDatos] = useState<DatosPersonales | null>(null);
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    leerDatosPersonales()
      .then((leidos) => { if (!cancelado) setDatos(leidos); })
      .catch(() => {});
    return () => { cancelado = true; };
  }, []);

  if (!datos) return null;

  const guardar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    const nombreValido = validarNombre(nombre);
    if (!nombreValido.ok) return setError(nombreValido.error);
    const telefonoValido = validarTelefono(telefono);
    if (!telefonoValido.ok) return setError(telefonoValido.error);
    const nuevos = { nombre: nombreValido.valor, telefono: telefonoValido.valor };
    setGuardando(true);
    setError(null);
    const correcto = await guardarDatosPersonales(nuevos);
    setGuardando(false);
    if (!correcto) return setError('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.');
    setDatos(nuevos);
    setEditando(false);
  };

  if (!editando) {
    return (
      <div className="flex items-center gap-3 rounded-[var(--fin-r-card)] bg-[var(--fin-card)] p-4">
        <dl className="min-w-0 flex-1">
          <dt className="text-[13px] text-[var(--fin-ink-faint)]">Nombre</dt>
          <dd className="truncate text-[15px] font-semibold text-[var(--fin-ink)]">{datos.nombre || 'Sin escribir'}</dd>
          <dt className="mt-2 text-[13px] text-[var(--fin-ink-faint)]">Celular</dt>
          <dd className="text-[15px] font-semibold tabular-nums text-[var(--fin-ink)]">
            {datos.telefono ? telefonoLegible(datos.telefono) : 'Sin escribir'}
          </dd>
        </dl>
        <button
          type="button"
          onClick={() => {
            setNombre(datos.nombre);
            setTelefono(telefonoLegible(datos.telefono));
            setError(null);
            setEditando(true);
          }}
          className="flex shrink-0 items-center gap-1.5 rounded-[var(--fin-r-control)] bg-[var(--fin-soft)] px-3 py-2 text-[13px] font-semibold text-[var(--fin-ink)] transition-colors hover:bg-[var(--fin-card-hover)]"
        >
          <Pencil className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
          {datos.nombre && datos.telefono ? 'Editar datos' : 'Completar datos'}
        </button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={(evento) => void guardar(evento)} className="flex flex-col gap-2 rounded-[var(--fin-r-card)] bg-[var(--fin-card)] p-4">
      <label htmlFor="mis-datos-nombre" className="text-[13px] font-semibold text-[var(--fin-ink-soft)]">Nombre y apellido</label>
      <input id="mis-datos-nombre" value={nombre} maxLength={NOMBRE_MAXIMO} autoComplete="name" autoFocus
        onChange={(evento) => { setNombre(evento.target.value); setError(null); }} className={CLASE_CAMPO} />
      <label htmlFor="mis-datos-celular" className="mt-1 text-[13px] font-semibold text-[var(--fin-ink-soft)]">Celular</label>
      <input id="mis-datos-celular" type="tel" inputMode="tel" value={telefono} maxLength={24} autoComplete="tel" placeholder="300 123 4567"
        onChange={(evento) => { setTelefono(evento.target.value); setError(null); }} className={CLASE_CAMPO} />
      <p className="text-[12px] text-[var(--fin-ink-faint)]">Para ayudarte si algo pasa con tu cuenta. No lo compartimos ni lo ven los demás.</p>
      {error ? <p className="text-[13px] font-medium text-[var(--fin-out)]" role="alert">{error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={guardando}
          className="flex flex-1 items-center justify-center gap-2 rounded-[var(--fin-r-control)] bg-[var(--fin-accent)] px-3 py-2.5 text-[14px] font-semibold text-[var(--fin-on-accent)] disabled:opacity-60">
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          Guardar datos
        </button>
        <button type="button" onClick={() => setEditando(false)} disabled={guardando}
          className="rounded-[var(--fin-r-control)] bg-[var(--fin-soft)] px-4 py-2.5 text-[14px] font-semibold text-[var(--fin-ink)]">
          Cancelar
        </button>
      </div>
    </form>
  );
};
