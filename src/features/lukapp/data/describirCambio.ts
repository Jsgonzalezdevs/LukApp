import { formatCop } from '../lib/formatCop';
import type { Transaction } from '../types';
import type { MetodoDeEscritura } from './colaCambios';
import type { CambiosFinancieros } from './repositorio';

const QUE_HACE: Partial<Record<MetodoDeEscritura, string>> = {
  guardarTransacciones: 'Guardar movimientos',
  borrarTransaccion: 'Borrar un movimiento',
  guardarCajita: 'Guardar una cuenta',
  borrarCajita: 'Borrar una cuenta',
  guardarCajitaMovimientos: 'Guardar un movimiento de cuenta',
  borrarCajitaMovimiento: 'Borrar un movimiento de cuenta',
  guardarMeta: 'Guardar una meta',
  borrarMeta: 'Borrar una meta',
  guardarCategoria: 'Guardar una categoría',
  borrarCategoria: 'Borrar una categoría',
  guardarContacto: 'Guardar un contacto',
  borrarContacto: 'Borrar un contacto',
  guardarPresupuesto: 'Guardar un presupuesto',
  borrarPresupuesto: 'Borrar un presupuesto',
  guardarRecurrente: 'Guardar un pago recurrente',
  borrarRecurrente: 'Borrar un pago recurrente',
  vaciar: 'Vaciar el historial',
};

const unMovimiento = (movimiento: Transaction): string =>
  `«${movimiento.description || 'Sin descripción'}» por ${formatCop(movimiento.amountCop)}`;

const describirMovimientos = (verbo: string, movimientos: readonly Transaction[] | undefined): string | null => {
  if (!movimientos?.length) return null;
  if (movimientos.length === 1) return `${verbo} ${unMovimiento(movimientos[0])}`;
  return `${verbo} ${movimientos.length} movimientos`;
};

/**
 * Lo que la persona hizo, dicho para que pueda reconocerlo antes de decidir si
 * lo descarta. Nunca lanza: un cambio con datos raros se describe en genérico.
 */
export const describirCambio = (metodo: MetodoDeEscritura, args: readonly unknown[]): string => {
  try {
    if (metodo === 'guardarTransacciones') {
      return describirMovimientos('Guardar', args[0] as Transaction[]) ?? 'Guardar movimientos';
    }
    if (metodo === 'aplicarCambios') {
      const cambios = args[0] as CambiosFinancieros | undefined;
      if (cambios?.reemplazar) return 'Restaurar un respaldo';
      return describirMovimientos('Guardar', cambios?.guardar?.transacciones)
        ?? (cambios?.borrar?.transacciones?.length ? 'Borrar movimientos' : 'Guardar varios cambios a la vez');
    }
  } catch {
    // Datos de una versión vieja de la cola: se describe en genérico.
  }
  return QUE_HACE[metodo] ?? 'Un cambio';
};
