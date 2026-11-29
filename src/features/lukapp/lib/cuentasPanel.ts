import type { Cajita } from '../data/modelos';
import { ES_PASIVO, claseDeCuenta, etiquetaTipoCajita } from '../data/modelos';

// Anywhere money of your own can sit: accounts and savings pockets alike.
// Debts and cards are left out because paying one is not a transfer — it has
// its own flow in Deudas, where the sign is inverted.
export const destinosDeTransferenciaDe = (cajitas: Cajita[]) =>
  cajitas
    .filter((c) => c.archivedAt === null && !ES_PASIVO[c.tipo])
    .map((c) => ({ id: c.id, nombre: c.nombre }));

// Bank accounts only — the field asks which ACCOUNT the money moved through.
//
// Debts and cards are not places money sits, and a savings pocket is not one
// either: money reaches a cajita by being put there, which Ahorro already
// records. Listing every balance made the picker a list of everything the app
// knows rather than an answer to the question above it.
export const cuentasParaElegirDe = (cajitas: Cajita[]) =>
  cajitas
    .filter((c) => c.archivedAt === null && c.tipo === 'cuenta')
    .map((c) => ({
      id: c.id,
      nombre: c.nombre,
      etiqueta: `${c.nombre} · ${etiquetaTipoCajita(c)}`,
      esBajoMonto: c.esBajoMonto,
      esFinanciera: claseDeCuenta(c) !== 'efectivo',
    }));

// Una compra dictada puede salir de una cuenta o cargarse a una tarjeta. Las
// tarjetas no participan en transferencias internas, pero sí deben estar en
// el parser del movimiento para que «compré con la Visa Nu» quede atribuida.
export const cuentasParaMovimientosDe = (cajitas: Cajita[]) =>
  cajitas
    .filter((c) => c.archivedAt === null && (c.tipo === 'cuenta' || c.tipo === 'tarjeta'))
    .map((c) => ({ id: c.id, nombre: c.nombre }));
