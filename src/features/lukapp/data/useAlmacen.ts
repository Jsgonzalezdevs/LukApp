import { tieneSaldoConfirmado } from '../lib/preparacionInicio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, type Category, type Transaction } from '../types';
import { bogotaDate } from '../lib/localDate';
import { nuevoId } from '../lib/id';
import { nuevaClaveCategoria } from '../categorias';
import type { CategoriaPersonal } from '../categorias';
import type { Contacto } from '../lib/contactos';
import type { Presupuesto } from '../lib/presupuestos';
import type { Pendiente, Recurrente } from '../lib/recurrentes';
import { comoTransaccion } from '../lib/recurrentes';
import { normalizarNombre } from '../lib/contactos';
import {
  saldoDeCajita,
  ajusteHacia,
  emparejarComprasTarjeta,
  idsPasivos,
} from '../lib/cajitas';
import type {
  Cajita,
  CajitaMovimiento,
  CajitaMovKind,
  CajitaTipo,
  ClaseCuenta,
  Meta,
} from './modelos';
import { ID_EFECTIVO, ID_EFECTIVO_VIEJO, claseDeCuenta, cuentaEfectivo } from './modelos';
import type { Instantanea, Repositorio } from './repositorio';
import type { RevisionDudosa } from './revisiones';
import { tieneSincronizacion } from './repositorioConCola';
import type { CambioAtascado } from './repositorioConCola';
import { instantaneaVacia } from './repositorio';
import { crearRepositorio } from './crearRepositorio';
import { mensajeDeErrorPersistencia } from '../lib/mensajeErrorPersistencia';

export interface Almacen {
  datos: Instantanea;
  cargando: boolean;
  /** False when storage is memory-only, so the UI can warn instead of lying. */
  persistente: boolean;
  error: string | null;
  descartarError: () => void;
  /**
   * Vuelve a leer todo del almacenamiento, en silencio y de fondo.
   * Lo llama `useSincronizacion` cuando vuelves a la app.
   */
  recargar: () => Promise<void>;
  /**
   * Cuántos cambios hechos sin conexión siguen esperando subir. Cero con
   * cualquier repositorio que no sea `RepositorioConCola` — no hay nada que
   * esperar cuando no hay una cola de por medio.
   */
  cambiosPendientes: number;
  /**
   * El primer cambio pendiente, cuando el servidor ya lo rechazó varias veces
   * por algo que no es falta de señal. Mientras exista, lo que viene detrás
   * tampoco sube.
   */
  cambioAtascado: CambioAtascado | null;
  /** Lo quita de la cola y vuelve a leer lo que tiene guardado el servidor. */
  descartarCambioAtascado: () => Promise<void>;

  agregarTransaccion: (tx: Transaction) => Promise<boolean>;
  importarTransacciones: (txs: readonly Transaction[], revisiones?: readonly RevisionDudosa[]) => Promise<boolean>;
  guardarRevision: (revision: RevisionDudosa) => Promise<boolean>;
  actualizarTransaccion: (tx: Transaction) => Promise<boolean>;
  borrarTransaccion: (id: string) => Promise<boolean>;

  crearCajita: (datos: {
    nombre: string;
    icon: string;
    tipo: CajitaTipo;
    claseCuenta?: ClaseCuenta | null;
    metaCop: number | null;
    tasaEaPct: number | null;
    limiteCreditoCop?: number | null;
    diaCorte?: number | null;
    diaPago?: number | null;
    pagoMinimoCop?: number | null;
    esInversion?: boolean;
    moneda?: string;
    /** What is already in the pocket. Recorded as its opening movement. */
    saldoInicialCop: number | null;
  }) => Promise<boolean | void>;
  actualizarCajita: (cajita: Cajita) => Promise<boolean | void>;
  borrarCajita: (id: string) => Promise<boolean | void>;

  registrarMovimiento: (datos: {
    cajitaId: string;
    kind: CajitaMovKind;
    deltaCop: number;
    occurredOn?: string;
    nota?: string;
    categoria?: Category | null;
    descripcion?: string;
    cuotasTotal?: number | null;
    cuotaCop?: number | null;
    interesPct?: number | null;
    cuotaManejoCop?: number | null;
    montoOriginal?: number | null;
    monedaOriginal?: string | null;
    tasaCambioCop?: number | null;
  }) => Promise<boolean | void>;
  /**
   * Pays down a debt with money from a real account.
   *
   * One call, two movements, one write: the debt goes down and the account it
   * came out of goes down with it. Recorded as a pair rather than a ledger
   * expense because paying a debt is not new consumption — it moves money that
   * was already counted, and booking it as a gasto would inflate the month
   * every time a card gets paid.
   */
  abonarDeuda: (datos: {
    deudaId: string;
    cuentaId: string;
    montoCop: number;
    occurredOn?: string;
  }) => Promise<boolean | void>;
  /**
   * Moves money between two balances of your own.
   *
   * A pair of pocket movements, never a ledger entry: money leaving Nequi for a
   * savings pocket is not spending and its arrival is not income. Booked as
   * transactions it would inflate BOTH sides of the month and make the summary
   * report activity that never happened.
   */
  transferirEntreCuentas: (datos: {
    origenId: string;
    destinoId: string;
    montoCop: number;
    occurredOn?: string;
    montoOriginal?: number;
    monedaOriginal?: string;
    tasaCambioCop?: number;
  }) => Promise<boolean | void>;
  /** "I have X in this pocket" — records the delta needed to reach X. */
  fijarSaldo: (cajitaId: string, saldoObjetivo: number, nota?: string) => Promise<boolean | void>;
  borrarMovimiento: (id: string) => Promise<boolean | void>;

  crearMeta: (datos: Omit<Meta, 'id' | 'createdAt' | 'completedAt'>) => Promise<boolean | void>;
  actualizarMeta: (meta: Meta) => Promise<boolean | void>;
  borrarMeta: (id: string) => Promise<boolean | void>;

  crearCategoria: (
    datos: Omit<CategoriaPersonal, 'id' | 'createdAt' | 'archivedAt'>,
  ) => Promise<boolean | void>;
  actualizarCategoria: (categoria: CategoriaPersonal) => Promise<boolean | void>;
  /** Archives it. The movements filed under it keep pointing here. */
  archivarCategoria: (id: string) => Promise<boolean | void>;
  /**
   * Removes the row outright. Only offered for a category nothing uses — with
   * movements attached, archiving is the only honest option, since the key
   * would otherwise survive with nothing left to explain it.
   */
  borrarCategoria: (id: string) => Promise<boolean | void>;

  /**
   * Says two spellings are one person. Idempotent, and merges whatever contacts
   * already held either name so answering twice cannot create a third row.
   */
  unirContactos: (a: string, b: string, nombre: string) => Promise<boolean | void>;
  /** Says they are NOT the same, so the question is never asked again. */
  separarContactos: (a: string, b: string, nombre: string) => Promise<boolean | void>;
  actualizarContacto: (contacto: Contacto) => Promise<boolean | void>;
  /** Undoes a merge: the spellings go back to standing on their own. */
  borrarContacto: (id: string) => Promise<boolean | void>;
  /**
   * Le pone (o le quita) un apodo a una contraparte, exista ya como contacto o
   * no. La mayoría de las filas de la lista nunca se unieron con nada, así que
   * exigir un contacto guardado dejaría los apodos para unas pocas.
   */
  apodarParte: (clave: string, nombre: string, apodo: string, quitar?: boolean) => Promise<boolean | void>;

  /** Fija el tope de una categoría. Vuelve a fijarlo si ya tenía uno. */
  fijarPresupuesto: (categoria: string, montoCop: number) => Promise<boolean | void>;
  quitarPresupuesto: (categoria: string) => Promise<boolean | void>;

  crearRecurrente: (datos: Omit<Recurrente, 'id' | 'createdAt' | 'archivedAt'>) => Promise<boolean | void>;
  actualizarRecurrente: (recurrente: Recurrente) => Promise<boolean | void>;
  borrarRecurrente: (id: string) => Promise<boolean | void>;
  /** Convierte un pendiente en un movimiento real, con la fecha que le tocaba. */
  confirmarRecurrente: (pendiente: Pendiente) => Promise<boolean | void>;

  /**
   * Reemplaza TODO por lo que traiga un respaldo.
   *
   * Vacía primero y escribe después, en ese orden: mezclar lo viejo con lo
   * nuevo dejaría duplicados imposibles de distinguir de movimientos reales.
   */
  restaurar: (datos: Instantanea) => Promise<boolean>;
}

const mensajeDeError = (e: unknown): string => mensajeDeErrorPersistencia(e);

export const useAlmacen = (repositorioInyectado?: Repositorio, habilitado = true): Almacen => {
  const elegido = useMemo(
    () =>
      repositorioInyectado
        ? { repositorio: repositorioInyectado, persistente: true }
        : crearRepositorio(),
    [repositorioInyectado],
  );

  const [datos, actualizarEstado] = useState<Instantanea>(instantaneaVacia());
  const datosActuales = useRef(datos);
  const setDatos = useCallback((siguientes: Instantanea) => {
    datosActuales.current = siguientes;
    actualizarEstado(siguientes);
  }, []);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [persistente, setPersistente] = useState(elegido.persistente);
  const [cambiosPendientes, setCambiosPendientes] = useState(0);
  const [cambioAtascado, setCambioAtascado] = useState<CambioAtascado | null>(null);

  // Held in a ref so the recovery path can re-read storage without every action
  // callback depending on the latest snapshot.
  const repo = elegido.repositorio;
  const montado = useRef(true);

  /**
   * Cuántas escrituras hay ahora mismo en el aire.
   *
   * Sirve para una cosa muy concreta: `recargar()` no puede pisar un cambio que
   * se acaba de hacer. Si guardas un gasto y justo en ese instante llega una
   * recarga, el servidor todavía no conoce ese gasto, así que su respuesta
   * llegaría SIN él y lo borraría de la pantalla — el movimiento parecería
   * haberse perdido aunque sí se guardó.
   *
   * Es un contador y no un booleano porque puede haber varias escrituras a la
   * vez (guardar un movimiento que además ajusta el saldo de una cuenta).
   */
  const escrituras = useRef(0);
  const requiereReconciliar = useRef(false);

  /**
   * Cada escritura invalida las lecturas que ya estaban en camino.
   *
   * El contador de arriba cubre la parte evidente: no iniciar una recarga
   * mientras se guarda. Pero una recarga puede haber empezado ANTES del
   * guardado y terminar DESPUÉS, cuando el contador ya volvió a cero. Esa
   * respuesta trae la foto anterior y, si se aplicara, haría desaparecer por
   * unos segundos un movimiento que sí quedó guardado. Esta revisión permite
   * distinguir esa respuesta vieja de una lectura que sí empezó después.
   */
  const revisionDeDatos = useRef(0);

  /**
   * Vuelve a preguntarle al repositorio cuántos cambios sin subir tiene. No
   * pasa nada si `repo` no lo soporta (todo lo que no sea `RepositorioConCola`
   * — sin cola no hay nada que contar) ni si falla la propia pregunta.
   */
  const actualizarPendientes = useCallback(async () => {
    if (!tieneSincronizacion(repo)) return;
    try {
      const n = await repo.cambiosPendientes();
      if (montado.current) {
        setCambiosPendientes(n);
        setCambioAtascado(repo.cambioAtascado ?? null);
        // El aviso del cambio atascado ya dice qué falló y qué hacer; repetirlo
        // como error suelto solo duplicaría el mensaje.
        if (repo.errorSincronizacion && !repo.cambioAtascado) setError(repo.errorSincronizacion);
      }
    } catch {
      // No es grave: el número solo se queda desactualizado un momento.
    }
  }, [repo]);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  /**
   * Vuelve a leerlo todo del almacenamiento.
   *
   * La app lee al abrirse y a partir de ahí solo escribe, así que sin esto un
   * dispositivo se queda con la foto del momento en que se abrió. Eso se nota
   * sobre todo con la app instalada en la pantalla de inicio: volver a ella no
   * la vuelve a montar, así que puede llevar horas mostrando saldos viejos
   * mientras en otro aparato ya cambiaron.
   *
   * No avisa de que está cargando a propósito: esto ocurre de fondo y poner la
   * pantalla en "cargando…" cada vez que vuelves a la app sería peor que el
   * problema que arregla.
   */
  const recargar = useCallback(async () => {
    if (!habilitado || escrituras.current > 0) return;
    const revisionAlEmpezar = revisionDeDatos.current;
    try {
      const fresco = await repo.cargarTodo();
      if (
        montado.current &&
        escrituras.current === 0 &&
        revisionDeDatos.current === revisionAlEmpezar
      ) {
        // Casi siempre es lo mismo que ya está en pantalla: no se redibuja todo.
        if (JSON.stringify(fresco) !== JSON.stringify(datosActuales.current)) setDatos(fresco);
        setError(null);
      }
    } catch {
      // Sin internet o con el servidor caído se sigue viendo lo que ya había,
      // que es correcto: son datos de verdad, solo que de hace un rato.
    }
    // `cargarTodo()` de `RepositorioConCola` intenta subir la cola antes de
    // leer, así que este es también el momento natural de refrescar cuántos
    // cambios quedaron pendientes después de ese intento.
    await actualizarPendientes();
  }, [repo, actualizarPendientes, setDatos, habilitado]);

  const descartarCambioAtascado = useCallback(async () => {
    if (!tieneSincronizacion(repo) || !repo.descartarCambioAtascado) return;
    try {
      await repo.descartarCambioAtascado();
      setError(null);
    } catch (e) {
      setError(mensajeDeErrorPersistencia(e));
      return;
    }
    // Con la cola libre, la lectura sube lo que venía detrás y trae la versión
    // del servidor, que ya no incluye el cambio descartado.
    await recargar();
  }, [repo, recargar]);

  useEffect(() => {
    if (!habilitado) return;
    setCargando(true);
    let refrescarEnSegundoPlano = false;
    let cancelado = false;
    (async () => {
      try {
        const revisionAlEmpezar = revisionDeDatos.current;
        const inicial = repo.cargarInicial ? await repo.cargarInicial() : null;
        const cargado = inicial ? inicial.datos : await repo.cargarTodo();
        refrescarEnSegundoPlano = inicial?.desdeCache ?? false;
        // La carga inicial puede durar más que el primer guardado (por ejemplo
        // al abrir la app con una red lenta). Si aplicáramos esa foto vieja al
        // terminar, el movimiento recién anotado desaparecería de la pantalla
        // aunque ya estuviera en IndexedDB o en la cola de sincronización.
        if (
          cancelado ||
          !montado.current ||
          escrituras.current > 0 ||
          revisionDeDatos.current !== revisionAlEmpezar
        ) return;

        if (!refrescarEnSegundoPlano) {
          // La cuenta de Efectivo nació con el id 'efectivo', que es legible pero
          // no es un UUID — y `cajitas.id` en Postgres sí lo es. La cuenta nunca
          // llegó a guardarse y cualquier movimiento que la nombrara moría con
          // "invalid input syntax for type uuid". Aquí se reescribe todo lo que
          // haya quedado apuntando al id viejo, antes de tocar nada más.
          const tocado =
            cargado.cajitas.some((c) => c.id === ID_EFECTIVO_VIEJO) ||
            cargado.transacciones.some((t) => t.cuentaId === ID_EFECTIVO_VIEJO) ||
            cargado.cajitaMovimientos.some((m) => m.cajitaId === ID_EFECTIVO_VIEJO);

          if (tocado) {
            const arregladas = cargado.cajitas.map((c) =>
              c.id === ID_EFECTIVO_VIEJO ? { ...c, id: ID_EFECTIVO } : c,
            );
            const arregladasTx = cargado.transacciones.map((t) =>
              t.cuentaId === ID_EFECTIVO_VIEJO ? { ...t, cuentaId: ID_EFECTIVO } : t,
            );
            const arregladosMov = cargado.cajitaMovimientos.map((m) =>
              m.cajitaId === ID_EFECTIVO_VIEJO ? { ...m, cajitaId: ID_EFECTIVO } : m,
            );

            cargado.cajitas = arregladas;
            cargado.transacciones = arregladasTx;
            cargado.cajitaMovimientos = arregladosMov;

            // Se borra la fila vieja ANTES de escribir la nueva: en IndexedDB son
            // dos claves distintas y quedarían las dos, con la misma cuenta
            // duplicada y los saldos partidos entre ellas.
            await repo.borrarCajita(ID_EFECTIVO_VIEJO);
            const efectivo = arregladas.find((c) => c.id === ID_EFECTIVO);
            if (efectivo) await repo.guardarCajita(efectivo);
            await repo.guardarTransacciones(arregladasTx.filter((t) => t.cuentaId === ID_EFECTIVO));
            await repo.guardarCajitaMovimientos(
              arregladosMov.filter((m) => m.cajitaId === ID_EFECTIVO),
            );
          }

          /* LOS EFECTIVOS DUPLICADOS
             El sembrado de abajo dejó de ser idempotente el día que se le pasó
             `nuevoId('caj')` en vez del `ID_EFECTIVO` que `cuentaEfectivo` trae
             por defecto. Ese cambio arreglaba un choque real de clave primaria
             —con un id fijo, el Efectivo de un usuario colisionaba con el de
             otro en Postgres— pero a cambio dejó al id sin poder identificar
             nunca la cuenta ya sembrada: de las tres condiciones de la guarda,
             las dos de id son ahora inalcanzables y solo queda comparar el
             nombre, que depende de haber leído antes lo que ya existe.

             Y hay dos momentos en que no se ha leído: un aparato nuevo cuya
             primera carga se cae a la caché local por un fallo de red —la caché
             está vacía, así que siembra otro— y el doble montaje de StrictMode.
             Los dos acaban con dos filas «Efectivo» de ids distintos que luego
             se sincronizan tan campantes.

             Aquí se colapsan. El superviviente es el MÁS VIEJO, y a igualdad de
             fecha el de id menor: tiene que ser una regla determinista o dos
             aparatos elegirían supervivientes distintos y se borrarían el uno al
             otro en bucle. Y solo se retiran los que no tienen nada dentro: si
             un duplicado llegó a tener saldo o movimientos se deja en paz y que
             lo resuelva su dueño. Enseñar dos cuentas es feo; mover la plata de
             alguien sin preguntarle es otra cosa. */
          const esEfectivo = (c: (typeof cargado.cajitas)[number]) =>
            c.id === ID_EFECTIVO ||
            c.id === ID_EFECTIVO_VIEJO ||
            c.nombre.trim().toLowerCase() === 'efectivo';

          const efectivos = cargado.cajitas.filter(esEfectivo);
          if (efectivos.length > 1) {
            const porAntiguedad = [...efectivos].sort((a, b) =>
              a.createdAt === b.createdAt
                ? a.id.localeCompare(b.id)
                : a.createdAt.localeCompare(b.createdAt),
            );

            const vacia = (id: string) =>
              !cargado.cajitaMovimientos.some((m) => m.cajitaId === id) &&
              !cargado.transacciones.some((t) => t.cuentaId === id);

            const sobrantes = porAntiguedad.slice(1).filter((c) => vacia(c.id));
            if (sobrantes.length > 0) {
              const fuera = new Set(sobrantes.map((c) => c.id));
              cargado.cajitas = cargado.cajitas.filter((c) => !fuera.has(c.id));
              for (const c of sobrantes) {
                try {
                  await repo.borrarCajita(c.id);
                } catch {
                  // Sin conexión se queda en la cola. La lista de arriba ya está
                  // limpia, así que el duplicado deja de verse igualmente.
                }
              }
            }
          }

          // Efectivo es la única cuenta que LukApp trae de base. No usamos el id
          // legado fijo porque es compartido entre usuarios en Supabase: cada
          // persona recibe el suyo, con saldo cero, una sola vez.
          // Una cuenta archivada también cuenta: sembrar otra ignorando esa
          // decisión haría que Efectivo reapareciera después de que la persona
          // eligió ocultarlo.
          const hayEfectivo = cargado.cajitas.some((c) => claseDeCuenta(c) === 'efectivo');
          if (!hayEfectivo) {
            // Sin método remoto estamos en un repositorio local: el ID fijo
            // vuelve idempotente el sembrado aunque dos montajes lean a la vez.
            const id = repo.obtenerIdEfectivoInicial ? await repo.obtenerIdEfectivoInicial() : ID_EFECTIVO;
            const efectivoPredeterminado = cuentaEfectivo(new Date().toISOString(), id);
            cargado.cajitas = [...cargado.cajitas, efectivoPredeterminado];
            await repo.guardarCajita(efectivoPredeterminado);
          }
        }
        if (cancelado || !montado.current || escrituras.current > 0 || revisionDeDatos.current !== revisionAlEmpezar) return;
        setDatos(cargado);
        setError(null);
        setPersistente(elegido.persistente);
        await actualizarPendientes();
      } catch (e) {
        if (!cancelado) {
          setError(mensajeDeError(e));
          // Solo IndexedDB puede volver no persistente este repositorio. Un
          // error remoto deja la caché local intacta y no debe disfrazarse como
          // si el navegador hubiera perdido su almacenamiento.
          if (!elegido.persistente || /indexeddb/i.test(mensajeDeError(e))) {
            setPersistente(false);
          }
        }
      } finally {
        if (!cancelado) {
          setCargando(false);
          if (refrescarEnSegundoPlano) void recargar();
        }
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [elegido.persistente, repo, actualizarPendientes, setDatos, habilitado, recargar]);

  /**
   * Applies a change to the screen first, then writes it.
   *
   * If the write fails the optimistic state is thrown away and storage is
   * re-read, so the UI can never end up showing a movement that was never
   * actually saved — the one outcome that would quietly corrupt a ledger.
   */
  const aplicar = useCallback(
    async (siguiente: Instantanea, escribir: () => Promise<void>) => {
      const anterior = datosActuales.current;
      const revision = ++revisionDeDatos.current;
      setDatos(siguiente);
      escrituras.current += 1;
      let correcto = false;
      try {
        await escribir();
        correcto = true;
        if (montado.current) setError(null);
      } catch (errorGuardado) {
        requiereReconciliar.current = true;
        if (montado.current) {
          setError(mensajeDeError(errorGuardado));
          try {
            const recuperados = await repo.cargarTodo();
            if (revisionDeDatos.current === revision) setDatos(recuperados);
          } catch {
            if (revisionDeDatos.current === revision) setDatos(anterior);
          }
        }
      } finally {
        escrituras.current -= 1;
      }
      await actualizarPendientes();
      if (escrituras.current === 0 && requiereReconciliar.current) {
        const revisionAlLeer = revisionDeDatos.current;
        try {
          const recuperados = await repo.cargarTodo();
          if (montado.current && escrituras.current === 0 && revisionDeDatos.current === revisionAlLeer) {
            setDatos(recuperados);
            requiereReconciliar.current = false;
          }
        } catch { /* Conserva el error y reintenta al recuperar la conexión. */ }
      }
      return correcto;
    },
    [repo, actualizarPendientes, setDatos],
  );

  const agregarTransaccion = useCallback(
    async (tx: Transaction) => {
      return aplicar({ ...datosActuales.current, transacciones: [tx, ...datosActuales.current.transacciones] }, () =>
        repo.guardarTransacciones([tx]),
      );
    },
    [aplicar, repo],
  );

  const importarTransacciones = useCallback(
    async (txs: readonly Transaction[], revisiones: readonly RevisionDudosa[] = []) => {
      if (txs.length === 0 && revisiones.length === 0) return true;
      const idsRevision = new Set(revisiones.map((revision) => revision.id));
      const siguienteRevision = [...revisiones, ...datosActuales.current.revisiones.filter((revision) => !idsRevision.has(revision.id))];
      return aplicar(
        { ...datosActuales.current, transacciones: [...txs, ...datosActuales.current.transacciones], revisiones: siguienteRevision },
        () => repo.aplicarCambios({ guardar: { transacciones: [...txs], revisiones: [...revisiones] } }),
      );
    },
    [aplicar, repo],
  );

  const guardarRevision = useCallback(
    async (revision: RevisionDudosa) => {
      const revisiones = datosActuales.current.revisiones.filter((actual) => actual.id !== revision.id);
      return aplicar(
        { ...datosActuales.current, revisiones: [revision, ...revisiones] },
        () => repo.aplicarCambios({ guardar: { revisiones: [revision] } }),
      );
    },
    [aplicar, repo],
  );

  const actualizarTransaccion = useCallback(
    async (tx: Transaction) => {
      const pares = emparejarComprasTarjeta(
        datosActuales.current.cajitaMovimientos,
        datosActuales.current.transacciones,
        idsPasivos(datosActuales.current.cajitas),
      );
      const movimientoId = pares.get(tx.id);
      const movimientoAnterior = movimientoId
        ? datosActuales.current.cajitaMovimientos.find((mov) => mov.id === movimientoId)
        : undefined;
      const sigueSiendoCompraDePasivo =
        tx.kind === 'gasto' &&
        tx.cuentaId !== null &&
        idsPasivos(datosActuales.current.cajitas).has(tx.cuentaId);
      const movimientoActualizado = movimientoAnterior && sigueSiendoCompraDePasivo
        ? {
            ...movimientoAnterior,
            cajitaId: tx.cuentaId!,
            deltaCop: Math.abs(tx.amountCop),
            categoria: CATEGORIES.includes(tx.category as Category)
              ? (tx.category as Category)
              : null,
            occurredOn: tx.occurredOn,
            nota: tx.description,
            cuotasTotal: tx.cuotasTotal ?? null,
            cuotaCop: tx.cuotaCop ?? null,
          }
        : null;

      return aplicar(
        {
          ...datosActuales.current,
          transacciones: datosActuales.current.transacciones.map((t) => (t.id === tx.id ? tx : t)),
          cajitaMovimientos: movimientoAnterior
            ? movimientoActualizado
              ? datosActuales.current.cajitaMovimientos.map((mov) =>
                  mov.id === movimientoAnterior.id ? movimientoActualizado : mov,
                )
              : datosActuales.current.cajitaMovimientos.filter((mov) => mov.id !== movimientoAnterior.id)
            : datosActuales.current.cajitaMovimientos,
        },
        async () => {
          if (movimientoActualizado) {
            await repo.guardarMovimientosConTransaccion([movimientoActualizado], tx);
            return;
          }
          await repo.aplicarCambios({ guardar: { transacciones: [tx] }, borrar: movimientoAnterior ? { cajitaMovimientos: [movimientoAnterior.id] } : undefined });
        },
      );
    },
    [aplicar, repo],
  );

  const borrarTransaccion = useCallback(
    async (id: string) => {
      const movimientoId = emparejarComprasTarjeta(
        datosActuales.current.cajitaMovimientos,
        datosActuales.current.transacciones,
        idsPasivos(datosActuales.current.cajitas),
      ).get(id);
      return aplicar(
        {
          ...datosActuales.current,
          transacciones: datosActuales.current.transacciones.filter((t) => t.id !== id),
          cajitaMovimientos: movimientoId
            ? datosActuales.current.cajitaMovimientos.filter((mov) => mov.id !== movimientoId)
            : datosActuales.current.cajitaMovimientos,
        },
        () => movimientoId
          ? repo.borrarMovimientoConTransaccion(movimientoId, id)
          : repo.borrarTransaccion(id),
      );
    },
    [aplicar, repo],
  );

  const crearCajita = useCallback(
    async ({
      nombre,
      icon,
      tipo,
      claseCuenta,
      metaCop,
      tasaEaPct,
      limiteCreditoCop,
      diaCorte,
      diaPago,
      pagoMinimoCop,
      esInversion,
      moneda,
      saldoInicialCop,
    }: {
      nombre: string;
      icon: string;
      tipo: CajitaTipo;
      claseCuenta?: ClaseCuenta | null;
      metaCop: number | null;
      tasaEaPct: number | null;
      limiteCreditoCop?: number | null;
      diaCorte?: number | null;
      diaPago?: number | null;
      pagoMinimoCop?: number | null;
      esInversion?: boolean;
      moneda?: string;
      saldoInicialCop: number | null;
    }) => {
      const baseNombre = nombre.trim();
      const repetidas = new Set(
        datosActuales.current.cajitas
          .filter((c) => c.archivedAt === null)
          .map((c) => c.nombre.trim().toLocaleLowerCase('es')),
      );
      let nombreUnico = baseNombre;
      let sufijo = 2;
      while (repetidas.has(nombreUnico.toLocaleLowerCase('es'))) {
        nombreUnico = `${baseNombre} (${sufijo})`;
        sufijo += 1;
      }

      const cajita: Cajita = {
        id: nuevoId('caj'),
        nombre: nombreUnico,
        icon,
        tipo,
        claseCuenta:
          tipo === 'cuenta'
            ? (claseCuenta ?? claseDeCuenta({ tipo, nombre: baseNombre, claseCuenta: null }))
            : null,
        metaCop,
        tasaEaPct,
        limiteCreditoCop: tipo === 'tarjeta' ? (limiteCreditoCop ?? null) : null,
        diaCorte: tipo === 'tarjeta' ? (diaCorte ?? null) : null,
        diaPago: tipo === 'tarjeta' ? (diaPago ?? null) : null,
        pagoMinimoCop: tipo === 'tarjeta' ? (pagoMinimoCop ?? null) : null,
        esInversion: tipo === 'cajita' && (esInversion ?? false),
        moneda: tipo === 'cajita' ? (moneda ?? 'COP') : 'COP',
        createdAt: new Date().toISOString(),
        archivedAt: null,
      };
      // An opening balance is a movement, not a stored field — the invariant is
      // that a balance is the sum of its movements, and this is what the yield
      // calculation walks to know since when the money has been earning.
      const apertura: CajitaMovimiento[] =
        saldoInicialCop !== null && (saldoInicialCop > 0 || tipo === 'cuenta')
          ? [
              {
                id: nuevoId('mov'),
                cajitaId: cajita.id,
                kind: 'deposito',
                deltaCop: saldoInicialCop,
                categoria: null,
                occurredOn: bogotaDate(),
                nota: 'Saldo inicial',
                createdAt: new Date().toISOString(),
              },
            ]
          : [];

      return aplicar(
        {
          ...datosActuales.current,
          cajitas: [...datosActuales.current.cajitas, cajita],
          cajitaMovimientos: [...datosActuales.current.cajitaMovimientos, ...apertura],
        },
        () => repo.aplicarCambios({ guardar: { cajitas: [cajita], cajitaMovimientos: apertura } }),
      );
    },
    [aplicar, repo],
  );

  const actualizarCajita = useCallback(
    async (cajita: Cajita) => {
      return aplicar(
        { ...datosActuales.current, cajitas: datosActuales.current.cajitas.map((c) => (c.id === cajita.id ? cajita : c)) },
        () => repo.guardarCajita(cajita),
      );
    },
    [aplicar, repo],
  );

  const borrarCajita = useCallback(
    async (id: string) => {
      return aplicar(
        {
          ...datosActuales.current,
          cajitas: datosActuales.current.cajitas.filter((c) => c.id !== id),
          cajitaMovimientos: datosActuales.current.cajitaMovimientos.filter((m) => m.cajitaId !== id),
          transacciones: datosActuales.current.transacciones.map((t) => t.cuentaId === id ? { ...t, cuentaId: null } : t),
          recurrentes: datosActuales.current.recurrentes.map((r) => r.cuentaId === id ? { ...r, cuentaId: null } : r),
          // Mirrors the repository's cascade: the goal survives, the link does not.
          metas: datosActuales.current.metas.map((m) => (m.cajitaId === id ? { ...m, cajitaId: null } : m)),
        },
        () => repo.borrarCajita(id),
      );
    },
    [aplicar, repo],
  );

  const registrarMovimiento = useCallback(
    async ({
      cajitaId,
      kind,
      deltaCop,
      occurredOn,
      nota,
      categoria,
      descripcion,
      cuotasTotal,
      cuotaCop,
      interesPct,
      cuotaManejoCop,
      montoOriginal,
      monedaOriginal,
      tasaCambioCop,
    }: {
      cajitaId: string;
      kind: CajitaMovKind;
      deltaCop: number;
      occurredOn?: string;
      nota?: string;
      categoria?: Category | null;
      descripcion?: string;
      cuotasTotal?: number | null;
      cuotaCop?: number | null;
      interesPct?: number | null;
      cuotaManejoCop?: number | null;
      montoOriginal?: number | null;
      monedaOriginal?: string | null;
      tasaCambioCop?: number | null;
    }) => {
      const esFinanciado = typeof cuotasTotal === 'number' && cuotasTotal >= 2;
      const cuotasTotalFinal = esFinanciado ? cuotasTotal : null;
      const cuotaCopFinal =
        esFinanciado && typeof cuotaCop === 'number' && cuotaCop > 0 ? cuotaCop : null;
      const operacionId = nuevoId(kind === 'compra' ? 'tx' : 'mov');

      const movimiento: CajitaMovimiento = {
        id: operacionId,
        cajitaId,
        kind,
        deltaCop,
        occurredOn: occurredOn ?? bogotaDate(),
        nota: nota ?? '',
        categoria: categoria ?? null,
        createdAt: new Date().toISOString(),
        cuotasTotal: cuotasTotalFinal,
        cuotaCop: cuotaCopFinal,
        interesPct: interesPct ?? null,
        cuotaManejoCop: cuotaManejoCop ?? null,
        montoOriginal: montoOriginal ?? null,
        monedaOriginal: monedaOriginal ?? null,
        tasaCambioCop: tasaCambioCop ?? null,
      };

      const compra: Transaction | null =
        kind === 'compra'
          ? {
              id: operacionId,
              kind: 'gasto' as const,
              amountCop: Math.abs(deltaCop),
              category: categoria ?? 'otros',
              description: descripcion ?? nota ?? 'Compra con tarjeta',
              occurredOn: movimiento.occurredOn,
              cuentaId: cajitaId,
              rawTranscript: '',
              cuotasTotal: cuotasTotalFinal,
              cuotaCop: cuotaCopFinal,
              createdAt: movimiento.createdAt,
            }
          : null;

      return aplicar(
        {
          ...datosActuales.current,
          cajitaMovimientos: [...datosActuales.current.cajitaMovimientos, movimiento],
          transacciones: compra ? [compra, ...datosActuales.current.transacciones] : datosActuales.current.transacciones,
        },
        () => repo.guardarMovimientosConTransaccion([movimiento], compra),
      );
    },
    [aplicar, repo],
  );

  const abonarDeuda = useCallback(
    async ({
      deudaId,
      cuentaId,
      montoCop,
      occurredOn,
    }: {
      deudaId: string;
      cuentaId: string;
      montoCop: number;
      occurredOn?: string;
      montoOriginal?: number;
      monedaOriginal?: string;
      tasaCambioCop?: number;
    }) => {
      const monto = Math.abs(montoCop);
      if (monto === 0) return;

      const nombreDe = (id: string) => datosActuales.current.cajitas.find((c) => c.id === id)?.nombre ?? '';
      const fecha = occurredOn ?? bogotaDate();
      const creado = new Date().toISOString();

      const base = { occurredOn: fecha, categoria: null, createdAt: creado };
      const enLaDeuda: CajitaMovimiento = {
        ...base,
        id: nuevoId('mov'),
        cajitaId: deudaId,
        kind: 'abono',
        deltaCop: -monto,
        nota: `Pagado desde ${nombreDe(cuentaId)}`.trim(),
      };
      const enLaCuenta: CajitaMovimiento = {
        ...base,
        id: nuevoId('mov'),
        cajitaId: cuentaId,
        kind: 'retiro',
        deltaCop: -monto,
        nota: `Abono a ${nombreDe(deudaId)}`.trim(),
      };

      const par = [enLaDeuda, enLaCuenta];
      return aplicar({ ...datosActuales.current, cajitaMovimientos: [...datosActuales.current.cajitaMovimientos, ...par] }, () =>
        repo.guardarCajitaMovimientos(par),
      );
    },
    [aplicar, repo],
  );

  const transferirEntreCuentas = useCallback(
    async ({
      origenId,
      destinoId,
      montoCop,
      occurredOn,
      montoOriginal,
      monedaOriginal,
      tasaCambioCop,
    }: {
      origenId: string;
      destinoId: string;
      montoCop: number;
      occurredOn?: string;
      montoOriginal?: number;
      monedaOriginal?: string;
      tasaCambioCop?: number;
    }) => {
      const monto = Math.abs(montoCop);
      // Moving money to itself is not a transfer; recording it would leave two
      // rows in the history that cancel out and explain nothing.
      if (monto === 0 || origenId === destinoId) return;

      const nombreDe = (id: string) => datosActuales.current.cajitas.find((c) => c.id === id)?.nombre ?? '';
      const base = {
        occurredOn: occurredOn ?? bogotaDate(),
        categoria: null,
        createdAt: new Date().toISOString(),
        montoOriginal: montoOriginal ?? null,
        monedaOriginal: monedaOriginal ?? null,
        tasaCambioCop: tasaCambioCop ?? null,
      };

      const par: CajitaMovimiento[] = [
        {
          ...base,
          id: nuevoId('mov'),
          cajitaId: origenId,
          kind: 'retiro',
          deltaCop: -monto,
          nota: `Enviado a ${nombreDe(destinoId)}`.trim(),
        },
        {
          ...base,
          id: nuevoId('mov'),
          cajitaId: destinoId,
          kind: 'deposito',
          deltaCop: monto,
          nota: `Recibido de ${nombreDe(origenId)}`.trim(),
        },
      ];

      // El par mueve los saldos. Esta tercera fila es deliberadamente neutral:
      // existe para que el traslado se pueda consultar en el historial general
      // sin aumentar los gastos o los ingresos del mes, ni tocar una cuenta
      // por segunda vez.
      const transferencia: Transaction = {
        id: nuevoId('tx'),
        kind: 'transferencia',
        amountCop: monto,
        category: 'transferencia',
        description: `Transferencia de ${nombreDe(origenId)} a ${nombreDe(destinoId)}`.trim(),
        occurredOn: base.occurredOn,
        cuentaId: null,
        rawTranscript: '',
        createdAt: base.createdAt,
      };

      return aplicar(
        {
          ...datosActuales.current,
          cajitaMovimientos: [...datosActuales.current.cajitaMovimientos, ...par],
          transacciones: [transferencia, ...datosActuales.current.transacciones],
        },
        () => repo.guardarMovimientosConTransaccion(par, transferencia),
      );
    },
    [aplicar, repo],
  );

  const fijarSaldo = useCallback(
    async (cajitaId: string, saldoObjetivo: number, nota?: string) => {
      // Measured against the EFFECTIVE balance — pocket movements plus anything
      // attributed to it. Against the raw sum, the adjustment would fight every
      // recorded transaction and the correction would never land where asked.
      const actual = saldoDeCajita(
        datosActuales.current.cajitaMovimientos,
        cajitaId,
        datosActuales.current.transacciones,
        idsPasivos(datosActuales.current.cajitas),
      );
      const delta = ajusteHacia(actual, saldoObjetivo);
      // Confirmar por primera vez un cero sí aporta información: antes era desconocido.
      if (delta === 0 && (datosActuales.current.cajitas.find((c) => c.id === cajitaId)?.tipo !== 'cuenta' || tieneSaldoConfirmado(cajitaId, datosActuales.current.cajitaMovimientos))) return true;

      return registrarMovimiento({
        cajitaId,
        kind: 'ajuste',
        deltaCop: delta,
        nota: nota ?? 'Saldo actualizado',
      });
    },
    [registrarMovimiento],
  );

  const borrarMovimiento = useCallback(
    async (id: string) => {
      const transaccionId = [...emparejarComprasTarjeta(
        datosActuales.current.cajitaMovimientos,
        datosActuales.current.transacciones,
        idsPasivos(datosActuales.current.cajitas),
      )].find(([, movimientoId]) => movimientoId === id)?.[0];
      return aplicar(
        {
          ...datosActuales.current,
          cajitaMovimientos: datosActuales.current.cajitaMovimientos.filter((m) => m.id !== id),
          transacciones: transaccionId
            ? datosActuales.current.transacciones.filter((tx) => tx.id !== transaccionId)
            : datosActuales.current.transacciones,
        },
        () => transaccionId
          ? repo.borrarMovimientoConTransaccion(id, transaccionId)
          : repo.borrarCajitaMovimiento(id),
      );
    },
    [aplicar, repo],
  );

  const crearMeta = useCallback(
    async (entrada: Omit<Meta, 'id' | 'createdAt' | 'completedAt'>) => {
      const meta: Meta = {
        ...entrada,
        id: nuevoId('meta'),
        createdAt: new Date().toISOString(),
        completedAt: null,
      };
      return aplicar({ ...datosActuales.current, metas: [...datosActuales.current.metas, meta] }, () => repo.guardarMeta(meta));
    },
    [aplicar, repo],
  );

  const actualizarMeta = useCallback(
    async (meta: Meta) => {
      return aplicar(
        { ...datosActuales.current, metas: datosActuales.current.metas.map((m) => (m.id === meta.id ? meta : m)) },
        () => repo.guardarMeta(meta),
      );
    },
    [aplicar, repo],
  );

  const borrarMeta = useCallback(
    async (id: string) => {
      return aplicar({ ...datosActuales.current, metas: datosActuales.current.metas.filter((m) => m.id !== id) }, () =>
        repo.borrarMeta(id),
      );
    },
    [aplicar, repo],
  );

  const crearCategoria = useCallback(
    async (entrada: Omit<CategoriaPersonal, 'id' | 'createdAt' | 'archivedAt'>) => {
      const categoria: CategoriaPersonal = {
        ...entrada,
        id: nuevaClaveCategoria(),
        createdAt: new Date().toISOString(),
        archivedAt: null,
      };
      return aplicar({ ...datosActuales.current, categorias: [...datosActuales.current.categorias, categoria] }, () =>
        repo.guardarCategoria(categoria),
      );
    },
    [aplicar, repo],
  );

  const guardarCategoria = useCallback(
    async (categoria: CategoriaPersonal) => {
      return aplicar(
        {
          ...datosActuales.current,
          categorias: datosActuales.current.categorias.map((c) => (c.id === categoria.id ? categoria : c)),
        },
        () => repo.guardarCategoria(categoria),
      );
    },
    [aplicar, repo],
  );

  const archivarCategoria = useCallback(
    async (id: string) => {
      const actual = datosActuales.current.categorias.find((c) => c.id === id);
      if (!actual) return;
      return guardarCategoria({ ...actual, archivedAt: new Date().toISOString() });
    },
    [guardarCategoria],
  );

  const borrarCategoria = useCallback(
    async (id: string) => {
      return aplicar({ ...datosActuales.current, categorias: datosActuales.current.categorias.filter((c) => c.id !== id) }, () =>
        repo.borrarCategoria(id),
      );
    },
    [aplicar, repo],
  );

  const unirContactos = useCallback(
    async (a: string, b: string, nombre: string) => {
      const claveA = normalizarNombre(a);
      const claveB = normalizarNombre(b);
      if (claveA === '' || claveB === '' || claveA === claveB) return;

      // Any existing contact holding either name is absorbed, not left beside
      // the new one — otherwise the same person ends up split across two rows
      // by the very action meant to join them.
      const tocados = datosActuales.current.contactos.filter(
        (c) => c.alias.includes(claveA) || c.alias.includes(claveB),
      );
      const resto = datosActuales.current.contactos.filter((c) => !tocados.includes(c));

      const unido: Contacto = {
        id: tocados[0]?.id ?? nuevoId('contacto'),
        nombre,
        alias: [...new Set([claveA, claveB, ...tocados.flatMap((c) => c.alias)])],
        separadoDe: [...new Set(tocados.flatMap((c) => c.separadoDe))].filter(
          (n) => n !== claveA && n !== claveB,
        ),
        // Los apodos de ambos sobreviven la unión: eran formas de nombrar a la
        // misma persona, que es justamente lo que se acaba de confirmar.
        apodos: [...new Set(tocados.flatMap((c) => c.apodos))],
        createdAt: tocados[0]?.createdAt ?? new Date().toISOString(),
        archivedAt: null,
      };

      return aplicar({ ...datosActuales.current, contactos: [...resto, unido] }, () => repo.aplicarCambios({ guardar: { contactos: [unido] }, borrar: { contactos: tocados.slice(1).map((c) => c.id) } }));
    },
    [aplicar, repo],
  );

  const separarContactos = useCallback(
    async (a: string, b: string, nombre: string) => {
      const claveA = normalizarNombre(a);
      const claveB = normalizarNombre(b);
      if (claveA === '' || claveB === '' || claveA === claveB) return;

      // Recorded on a contact for A. A rejection has to live somewhere durable,
      // and the contact row is the only thing that outlives a reload.
      const existente = datosActuales.current.contactos.find((c) => c.alias.includes(claveA));
      const contacto: Contacto = existente
        ? { ...existente, separadoDe: [...new Set([...existente.separadoDe, claveB])] }
        : {
            id: nuevoId('contacto'),
            // The display spelling, never the normalized key: the key is a
            // join column, and showing it turns "Juan Carlos Perez" into
            // "juan carlos perez" on screen.
            nombre,
            alias: [claveA],
            separadoDe: [claveB],
            apodos: [],
            createdAt: new Date().toISOString(),
            archivedAt: null,
          };

      return aplicar(
        {
          ...datosActuales.current,
          contactos: existente
            ? datosActuales.current.contactos.map((c) => (c.id === contacto.id ? contacto : c))
            : [...datosActuales.current.contactos, contacto],
        },
        () => repo.guardarContacto(contacto),
      );
    },
    [aplicar, repo],
  );

  const apodarParte = useCallback(
    async (clave: string, nombre: string, apodo: string, quitar = false) => {
      const limpio = normalizarNombre(apodo);
      if (limpio === '') return;

      const existente = datosActuales.current.contactos.find((c) => c.alias.includes(clave));
      const base: Contacto = existente ?? {
        id: nuevoId('contacto'),
        nombre,
        alias: [clave],
        separadoDe: [],
        apodos: [],
        createdAt: new Date().toISOString(),
        archivedAt: null,
      };

      const contacto: Contacto = {
        ...base,
        apodos: quitar
          ? base.apodos.filter((a) => a !== limpio)
          : [...new Set([...base.apodos, limpio])],
      };

      return aplicar(
        {
          ...datosActuales.current,
          contactos: existente
            ? datosActuales.current.contactos.map((c) => (c.id === contacto.id ? contacto : c))
            : [...datosActuales.current.contactos, contacto],
        },
        () => repo.guardarContacto(contacto),
      );
    },
    [aplicar, repo],
  );

  const borrarContacto = useCallback(
    async (id: string) => {
      return aplicar({ ...datosActuales.current, contactos: datosActuales.current.contactos.filter((c) => c.id !== id) }, () =>
        repo.borrarContacto(id),
      );
    },
    [aplicar, repo],
  );

  const fijarPresupuesto = useCallback(
    async (categoria: string, montoCop: number) => {
      // Un tope de cero no es un presupuesto, es quitarlo — y la base lo
      // rechazaría de todos modos.
      if (montoCop <= 0) return;

      const previo = datosActuales.current.presupuestos.find((p) => p.categoria === categoria);
      const presupuesto: Presupuesto = {
        categoria,
        montoCop,
        // Se conserva la fecha original al reajustar el tope: la categoría lleva
        // presupuestada desde entonces, aunque el número haya cambiado.
        createdAt: previo?.createdAt ?? new Date().toISOString(),
      };

      return aplicar(
        {
          ...datosActuales.current,
          presupuestos: [
            ...datosActuales.current.presupuestos.filter((p) => p.categoria !== categoria),
            presupuesto,
          ],
        },
        () => repo.guardarPresupuesto(presupuesto),
      );
    },
    [aplicar, repo],
  );

  const crearRecurrente = useCallback(
    async (entrada: Omit<Recurrente, 'id' | 'createdAt' | 'archivedAt'>) => {
      const recurrente: Recurrente = {
        ...entrada,
        id: nuevoId('rec'),
        createdAt: new Date().toISOString(),
        archivedAt: null,
      };
      return aplicar({ ...datosActuales.current, recurrentes: [...datosActuales.current.recurrentes, recurrente] }, () =>
        repo.guardarRecurrente(recurrente),
      );
    },
    [aplicar, repo],
  );

  const actualizarRecurrente = useCallback(
    async (recurrente: Recurrente) => {
      return aplicar(
        {
          ...datosActuales.current,
          recurrentes: datosActuales.current.recurrentes.map((r) => (r.id === recurrente.id ? recurrente : r)),
        },
        () => repo.guardarRecurrente(recurrente),
      );
    },
    [aplicar, repo],
  );

  const borrarRecurrente = useCallback(
    async (id: string) => {
      return aplicar({ ...datosActuales.current, recurrentes: datosActuales.current.recurrentes.filter((r) => r.id !== id) }, () =>
        repo.borrarRecurrente(id),
      );
    },
    [aplicar, repo],
  );

  const confirmarRecurrente = useCallback(
    async (pendiente: Pendiente) => {
      const tx = comoTransaccion(pendiente, nuevoId('tx'), new Date().toISOString());
      return aplicar({ ...datosActuales.current, transacciones: [...datosActuales.current.transacciones, tx] }, () =>
        repo.guardarTransacciones([tx]),
      );
    },
    [aplicar, repo],
  );

  const restaurar = useCallback(
    async (nuevos: Instantanea) => {
      return aplicar(nuevos, () => repo.aplicarCambios({ reemplazar: nuevos, idOperacion: nuevoId('operacion') }));
    },
    [aplicar, repo],
  );

  const quitarPresupuesto = useCallback(
    async (categoria: string) => {
      return aplicar(
        { ...datosActuales.current, presupuestos: datosActuales.current.presupuestos.filter((p) => p.categoria !== categoria) },
        () => repo.borrarPresupuesto(categoria),
      );
    },
    [aplicar, repo],
  );

  const actualizarContacto = useCallback(
    async (contacto: Contacto) => {
      return aplicar(
        { ...datosActuales.current, contactos: datosActuales.current.contactos.map((c) => (c.id === contacto.id ? contacto : c)) },
        () => repo.guardarContacto(contacto),
      );
    },
    [aplicar, repo],
  );

  return {
    datos,
    cargando,
    persistente,
    error,
    descartarError: useCallback(() => setError(null), []),
    recargar,
    cambiosPendientes,
    cambioAtascado,
    descartarCambioAtascado,
    agregarTransaccion,
    importarTransacciones,
    guardarRevision,
    actualizarTransaccion,
    borrarTransaccion,
    crearCajita,
    actualizarCajita,
    borrarCajita,
    registrarMovimiento,
    abonarDeuda,
    transferirEntreCuentas,
    fijarSaldo,
    borrarMovimiento,
    crearMeta,
    actualizarMeta,
    borrarMeta,
    crearCategoria,
    actualizarCategoria: guardarCategoria,
    archivarCategoria,
    borrarCategoria,
    unirContactos,
    separarContactos,
    actualizarContacto,
    borrarContacto,
    apodarParte,
    fijarPresupuesto,
    quitarPresupuesto,
    crearRecurrente,
    actualizarRecurrente,
    borrarRecurrente,
    confirmarRecurrente,
    restaurar,
  };
};
