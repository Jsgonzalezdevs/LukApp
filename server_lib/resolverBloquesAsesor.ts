import { MAX_SALDOS_ASESOR, type BloqueAsesor, type SaldoCuentaAsesor, type SolicitudBloqueAsesor } from '../src/lib/bloquesAsesor.ts';
import { formatCop } from '../src/features/lukapp/lib/formatCop.ts';

interface MesPerfil {
  mes: string;
  ingresosCop: number;
  gastosCop: number;
  balanceCop: number;
}

interface CategoriaPerfil {
  clave: string;
  montoCop: number;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const nombreMes = (mes: string, corto = false): string => {
  const [anio, numero] = mes.split('-');
  const indice = Number(numero) - 1;
  const nombre = (corto ? MESES_CORTOS : MESES)[indice];
  if (!nombre) return mes;
  return corto ? `${nombre} ${anio.slice(2)}` : `${nombre} ${anio}`;
};

const numero = (valor: unknown): number =>
  typeof valor === 'number' && Number.isFinite(valor) ? Math.round(valor) : 0;

const leerMeses = (perfil: Record<string, unknown>): MesPerfil[] => {
  const historial = perfil.historialCompleto as { porMes?: unknown } | undefined;
  if (!Array.isArray(historial?.porMes)) return [];
  return historial.porMes
    .filter((fila): fila is Record<string, unknown> => Boolean(fila) && typeof fila === 'object')
    .map((fila) => ({
      mes: typeof fila.mes === 'string' ? fila.mes : '',
      ingresosCop: numero(fila.ingresosCop),
      gastosCop: numero(fila.gastosCop),
      balanceCop: numero(fila.balanceCop),
    }))
    .filter((fila) => /^\d{4}-\d{2}$/.test(fila.mes))
    .sort((a, b) => a.mes.localeCompare(b.mes));
};

const leerCategorias = (valor: unknown): CategoriaPerfil[] =>
  Array.isArray(valor)
    ? valor
      .filter((fila): fila is Record<string, unknown> => Boolean(fila) && typeof fila === 'object')
      .map((fila) => ({ clave: typeof fila.clave === 'string' ? fila.clave : '', montoCop: numero(fila.montoCop) }))
      .filter((fila) => fila.clave && fila.montoCop > 0)
    : [];

/** Las transferencias entre cuentas propias no son gasto real y taparían las barras. */
const esTraslado = (nombre: string): boolean =>
  /transfer|traslado|movimiento entre cuentas/i.test(nombre.normalize('NFD').replace(/[̀-ͯ]/g, ''));

type BloqueSaldos = Extract<BloqueAsesor, { tipo: 'saldos_cuentas' }>;

const resolverSaldos = (perfil: Record<string, unknown> | null): BloqueSaldos | null => {
  const saldos = perfil?.saldosHoy as { totalCop?: unknown; cuentas?: unknown } | undefined;
  if (!Array.isArray(saldos?.cuentas)) return null;
  const todas = saldos.cuentas
    .filter((fila): fila is Record<string, unknown> => Boolean(fila) && typeof fila === 'object')
    .map((fila): SaldoCuentaAsesor => ({
      nombre: typeof fila.nombre === 'string' ? fila.nombre.slice(0, 60) : '',
      grupo: fila.tipo === 'cajita' ? 'ahorro' : 'cuenta',
      saldoCop: numero(fila.saldoCop),
    }))
    .filter((fila) => fila.nombre);
  if (todas.length === 0) return null;
  // Las cuentas en cero solo hacen ruido, salvo que no haya nada más que decir.
  const conSaldo = todas.filter((fila) => fila.saldoCop !== 0);
  let items = conSaldo.length > 0 ? conSaldo : todas;
  if (items.length > MAX_SALDOS_ASESOR) {
    // Lo que no cabe se junta en una fila para que la lista siga sumando el total.
    const resto = items.slice(MAX_SALDOS_ASESOR - 1);
    items = [
      ...items.slice(0, MAX_SALDOS_ASESOR - 1),
      { nombre: `Otras ${resto.length}`, grupo: 'cuenta', saldoCop: resto.reduce((total, fila) => total + fila.saldoCop, 0) },
    ];
  }
  return { tipo: 'saldos_cuentas', totalCop: numero(saldos.totalCop), items };
};

/**
 * Si la persona pregunta por la plata que tiene ahora. No se le deja al modelo:
 * confundía «el dinero que tengo hoy» con el balance del historial y repetía
 * ingresos y gastos aunque le dijeran que no era eso.
 */
export const pideSaldosDeHoy = (pregunta: string): boolean => {
  const texto = pregunta.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
  // Otra pregunta que también usa «tengo»: pagar, gastar, deber, ahorrar para algo.
  if (/\b(gast\w*|ingres\w*|pag\w*|deb[eo]\w*|deud\w*|tarjetas?|presupuesto\w*|topes?|metas?|ahorrar|falta\w*|tengo (que|para)|mes(es)? pasados?|como|por que)\b/.test(texto)) return false;
  return /\b(dinero|plata|saldos?|lucas|efectivo)\b.*\b(tengo|hay|queda|hoy|actual(es)?|cuentas?)\b/.test(texto)
    || /\b(cuanto|cuanta|que) (dinero |plata |saldo )?(tengo|me queda|hay)( (hoy|ahora|en total|en (mis|las|la|cada|todas mis) .*|en \w+))?\W*$/.test(texto)
    || /\b(mis?|cada|ver|dame|muestrame) (los )?saldos?\b/.test(texto)
    || /\b(detall\w*|separad\w*|desglos\w*|total\w*|valores) (por|de|en) (cada |mis |las )?cuentas?\b/.test(texto);
};

/** Deja solo los saldos (y los botones): quien pide «solo los valores» no quiere otras tarjetas. */
export const priorizarSaldos = (
  solicitudes: readonly SolicitudBloqueAsesor[],
  perfil: Record<string, unknown> | null,
): SolicitudBloqueAsesor[] =>
  resolverSaldos(perfil)
    ? [{ tipo: 'saldos_cuentas' }, ...solicitudes.filter((solicitud) => solicitud.tipo === 'accion')]
    : [...solicitudes];

/** El total lo escribe el servidor para que también salga al copiar o escuchar la respuesta. */
export const textoDeSaldos = (bloque: BloqueSaldos): string => `Hoy tienes **${formatCop(bloque.totalCop)}** en total.`;

/**
 * Las apps instaladas antes de esta tarjeta la descartan por desconocida: a
 * ellas los saldos les llegan escritos, no una respuesta vacía.
 */
export const saldosComoTexto = (bloque: BloqueSaldos): string =>
  [textoDeSaldos(bloque), ...bloque.items.map((item) => `- ${item.nombre}: **${formatCop(item.saldoCop)}**`)].join('\n');

/**
 * Convierte lo que pidió el modelo en bloques con cifras del expediente. Si el
 * dato no existe (un mes sin movimientos, un usuario sin sesión), el bloque se
 * descarta: preferimos no mostrar una tarjeta antes que mostrar una inventada.
 */
export const resolverBloquesAsesor = (
  solicitudes: readonly SolicitudBloqueAsesor[],
  perfil: Record<string, unknown> | null,
): BloqueAsesor[] => {
  const meses = perfil ? leerMeses(perfil) : [];
  const ultimoMes = meses.at(-1)?.mes;
  const historial = (perfil?.historialCompleto ?? {}) as { gastosPorCategoria?: unknown; gastosPorCategoriaPorMes?: unknown };
  const panorama = (perfil?.panoramaHistorico ?? null) as Record<string, unknown> | null;
  const bloques: BloqueAsesor[] = [];

  for (const solicitud of solicitudes) {
    switch (solicitud.tipo) {
      case 'alerta':
      case 'accion':
        bloques.push(solicitud);
        break;
      case 'saldos_cuentas': {
        const saldos = resolverSaldos(perfil);
        if (saldos) bloques.push(saldos);
        break;
      }
      case 'cifras': {
        if (solicitud.mes === 'historico') {
          if (!panorama || meses.length === 0) break;
          bloques.push({
            tipo: 'cifras',
            periodo: 'Todo tu historial',
            ingresosCop: numero(panorama.ingresosCop),
            gastosCop: numero(panorama.gastosCop),
            balanceCop: numero(panorama.balanceCop),
          });
          break;
        }
        const fila = meses.find((item) => item.mes === (solicitud.mes ?? ultimoMes));
        if (!fila) break;
        bloques.push({ tipo: 'cifras', periodo: nombreMes(fila.mes), ingresosCop: fila.ingresosCop, gastosCop: fila.gastosCop, balanceCop: fila.balanceCop });
        break;
      }
      case 'barras_categorias': {
        const mes = solicitud.mes ?? ultimoMes;
        if (!mes) break;
        const fuente = mes === 'historico'
          ? historial.gastosPorCategoria
          : (historial.gastosPorCategoriaPorMes as Record<string, unknown> | undefined)?.[mes];
        const items = leerCategorias(fuente)
          .filter((fila) => !esTraslado(fila.clave))
          .slice(0, solicitud.top ?? 4)
          .map((fila) => ({ nombre: fila.clave.slice(0, 60), valorCop: fila.montoCop }));
        if (items.length === 0) break;
        bloques.push({ tipo: 'barras_categorias', periodo: mes === 'historico' ? 'Todo tu historial' : nombreMes(mes), items });
        break;
      }
      case 'tendencia': {
        const items = meses.slice(-(solicitud.meses ?? 4)).map((fila) => ({ ...fila, etiqueta: nombreMes(fila.mes, true) }));
        if (items.length < 2) break;
        bloques.push({ tipo: 'tendencia', items });
        break;
      }
    }
  }
  return bloques;
};
