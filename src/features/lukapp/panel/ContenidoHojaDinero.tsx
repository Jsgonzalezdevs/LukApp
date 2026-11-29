/**
 * Lo que va dentro de la hoja de Dinero: el detalle de una cuenta, la lista de
 * tarjetas y deudas, o la de cuentas y ahorros.
 */
import React from 'react';
import { BASE_LUKAPP } from '../data/useRuta';
import { rutaDePanel } from '../lib/navegacionFunciones';
import type { Almacen } from '../data/useAlmacen';
import type { useCuentaFavorita } from '../data/usePreferencias';
import type { cuentasParaElegirDe, destinosDeTransferenciaDe } from '../lib/cuentasPanel';
import { CajitasView, DetalleCajita, DeudasView } from './vistasDiferidas';

type Fijar<T> = React.Dispatch<React.SetStateAction<T>>;

export const ContenidoHojaDinero: React.FC<{
  panelDinero: 'cuenta' | 'cajita' | 'deuda' | 'tarjeta';
  panelDineroCajitaId: string | null;
  setPanelDinero: Fijar<'cuenta' | 'cajita' | 'deuda' | 'tarjeta' | null>;
  ir: (destino: string) => void;
  almacen: Almacen;
  cajitas: Almacen['datos']['cajitas'];
  cajitaMovimientos: Almacen['datos']['cajitaMovimientos'];
  transacciones: Almacen['datos']['transacciones'];
  cuentaFavoritaId: ReturnType<typeof useCuentaFavorita>['cuentaFavoritaId'];
  setCuentaFavorita: ReturnType<typeof useCuentaFavorita>['setCuentaFavorita'];
  destinosDeTransferencia: ReturnType<typeof destinosDeTransferenciaDe>;
  cuentasParaElegir: ReturnType<typeof cuentasParaElegirDe>;
}> = ({
  panelDinero, panelDineroCajitaId, setPanelDinero, ir, almacen, cajitas, cajitaMovimientos, transacciones,
  cuentaFavoritaId, setCuentaFavorita, destinosDeTransferencia, cuentasParaElegir,
}) => {
  return (
    <>
      {panelDineroCajitaId !== null ? (
        (() => {
          const cajitaSeleccionada = cajitas.find((c) => c.id === panelDineroCajitaId);
          return cajitaSeleccionada ? (
            <DetalleCajita
              key={cajitaSeleccionada.id}
              cajita={cajitaSeleccionada}
              onImportar={() => { setPanelDinero(null); ir(`${BASE_LUKAPP}${rutaDePanel('extractos')}?cuenta=${encodeURIComponent(cajitaSeleccionada.id)}`); }}
              movimientos={cajitaMovimientos}
              transacciones={transacciones}
              esFavorita={cajitaSeleccionada.id === cuentaFavoritaId}
              onAlternarFavorita={(id) => setCuentaFavorita(cuentaFavoritaId === id ? null : id)}
              onFijarSaldo={(cajitaId: string, saldo: number) => almacen.fijarSaldo(cajitaId, saldo)}
              onActualizar={(cajita) => almacen.actualizarCajita(cajita)}
              onEliminar={(id: string) => almacen.borrarCajita(id)}
              onTransferir={(origenId, destinoId, montoCop) =>
                almacen.transferirEntreCuentas({ origenId, destinoId, montoCop })
              }
              destinos={destinosDeTransferencia}
            />
          ) : null;
        })()
      ) : /* Si no hay ID, mostrar lista de todas las cajitas del tipo */
      panelDinero === 'deuda' || panelDinero === 'tarjeta' ? (
        <DeudasView
          soloTipo={panelDinero === 'tarjeta' ? 'tarjeta' : 'deuda'}
          cajitas={cajitas}
          movimientos={cajitaMovimientos}
          transacciones={transacciones}
          onCrear={(datos) => almacen.crearCajita(datos)}
          onFijarSaldo={(cajitaId, saldo) => almacen.fijarSaldo(cajitaId, saldo)}
          onMovimiento={(cajitaId, kind, deltaCop, categoria, detalles) =>
            almacen.registrarMovimiento({ cajitaId, kind, deltaCop, categoria, ...detalles })
          }
          onEliminar={(id) => almacen.borrarCajita(id)}
          onActualizar={(cajita) => almacen.actualizarCajita(cajita)}
          cuentas={cuentasParaElegir}
          onAbonar={(datos) => almacen.abonarDeuda(datos)}
        />
      ) : (
        <CajitasView
          tipo={panelDinero}
          cajitas={cajitas}
          transacciones={transacciones}
          movimientos={cajitaMovimientos}
          onCrear={(datos) => almacen.crearCajita(datos)}
          onFijarSaldo={(cajitaId, saldo) => almacen.fijarSaldo(cajitaId, saldo)}
          onMovimiento={(cajitaId, kind, deltaCop, origen) =>
            almacen.registrarMovimiento({ cajitaId, kind, deltaCop, ...(origen ?? {}) })
          }
          onEliminar={(id) => almacen.borrarCajita(id)}
          destinos={destinosDeTransferencia}
          cuentasBancarias={cuentasParaElegir}
          onTransferir={(d) => almacen.transferirEntreCuentas(d)}
        />
      )}
    </>
  );
};
