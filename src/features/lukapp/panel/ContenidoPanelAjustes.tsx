/**
 * Lo que va dentro de la hoja de cada herramienta de Más (categorías, topes,
 * metas, extractos, 4x1000, respaldo…).
 */
import React from 'react';
import { ForecastResumen } from '../components/ForecastResumen';
import { bogotaDate } from '../lib/localDate';
import { movimientoEnBlanco } from '../lib/parseTransaction';
import type { ParsedTransaction } from '../lib/parseTransaction';
import type { Almacen } from '../data/useAlmacen';
import type { useAjustesGmf, useAjustesPeriodo, useAjustesPresupuesto } from '../data/usePreferencias';
import type { construirContextoFinanciero } from '../lib/motorFinanciero';
import type { cuentasParaElegirDe } from '../lib/cuentasPanel';
import type { PanelAjustes } from '../sections';
import type { Transaction } from '../types';
import {
  AnalistaView, BandejaRevision, CategoriasEditor, ContactosView, CuentaView, DivisionCuentasModal,
  EspaciosCompartidosView, FuncionesSolicitadasView, MetasView, PanelAtajos, PanelGmf, PanelPeriodo,
  PanelRespaldo, PanelWhatsapp, PasswordRecoveryView, PresupuestosView, RecurrentesView, VaquitasModal,
} from './vistasDiferidas';

type Fijar<T> = React.Dispatch<React.SetStateAction<T>>;

export const ContenidoPanelAjustes: React.FC<{
  panelAjustes: PanelAjustes;
  setPanelAjustes: (panel: PanelAjustes | null) => void;
  almacen: Almacen;
  transacciones: Almacen['datos']['transacciones'];
  cajitas: Almacen['datos']['cajitas'];
  cajitaMovimientos: Almacen['datos']['cajitaMovimientos'];
  categorias: Almacen['datos']['categorias'];
  cajitasBalances: Record<string, number>;
  contextoFinanciero: ReturnType<typeof construirContextoFinanciero>;
  cuentasParaElegir: ReturnType<typeof cuentasParaElegirDe>;
  gmf: ReturnType<typeof useAjustesGmf>;
  periodoAjustes: ReturnType<typeof useAjustesPeriodo>;
  presupuestoAjustes: ReturnType<typeof useAjustesPresupuesto>;
  month: string;
  mesCalendarioActivo: string;
  today: string;
  userId: string | null;
  cuenta?: { email: string; onSalir: () => void };
  setPending: Fijar<ParsedTransaction | null>;
  setDetalle: Fijar<Transaction | null>;
  setMostrarReporte: Fijar<boolean>;
  abrirBeneficiosPremium: () => void;
}> = ({
  panelAjustes, setPanelAjustes, almacen, transacciones, cajitas, cajitaMovimientos, categorias, cajitasBalances,
  contextoFinanciero, cuentasParaElegir, gmf, periodoAjustes, presupuestoAjustes, month, mesCalendarioActivo, today,
  userId, cuenta, setPending, setDetalle, setMostrarReporte, abrirBeneficiosPremium,
}) => {
  return (
    <>
      {panelAjustes === 'forecast' ? (
        <ForecastResumen forecast={contextoFinanciero.forecast} />
      ) : panelAjustes === 'categorias' ? (
        <CategoriasEditor
          categorias={categorias}
          transacciones={transacciones}
          onCrear={(datos) => almacen.crearCategoria(datos)}
          onActualizar={(c) => almacen.actualizarCategoria(c)}
          onArchivar={(id) => almacen.archivarCategoria(id)}
          onBorrar={(id) => almacen.borrarCategoria(id)}
        />
      ) : panelAjustes === 'topes' ? (
        <PresupuestosView
          presupuestos={almacen.datos.presupuestos}
          transacciones={transacciones}
          clave={month}
          config={periodoAjustes.periodo}
          hoy={today}
          umbralAlertaPct={presupuestoAjustes.umbralAlertaPct}
          onCambiarUmbralAlerta={presupuestoAjustes.setUmbralAlertaPct}
          alertasActivas={presupuestoAjustes.alertasActivas}
          onCambiarAlertasActivas={presupuestoAjustes.setAlertasActivas}
          onFijar={(categoria, montoCop) =>
            almacen.fijarPresupuesto(categoria, montoCop)
          }
          onQuitar={(categoria) => almacen.quitarPresupuesto(categoria)}
          onNuevaTransaccion={(categoria) =>
            setPending({ ...movimientoEnBlanco(), category: categoria })
          }
        />
      ) : panelAjustes === 'periodo' ? (
        <PanelPeriodo periodo={periodoAjustes.periodo} onCambiarPeriodo={periodoAjustes.setPeriodo} />
      ) : panelAjustes === 'metas' ? (
        <MetasView
          metas={almacen.datos.metas}
          cajitas={cajitas}
          movimientos={cajitaMovimientos}
          metasInteligentes={contextoFinanciero.metasInteligentes}
          onCrear={(datos) => almacen.crearMeta(datos)}
          onActualizar={(meta) => almacen.actualizarMeta(meta)}
          onEliminar={(id) => almacen.borrarMeta(id)}
        />
      ) : panelAjustes === 'recurrentes' ? (
        <RecurrentesView
          recurrentes={almacen.datos.recurrentes}
          transacciones={transacciones}
          cuentas={cuentasParaElegir}
          mes={mesCalendarioActivo}
          hoy={today}
          onCrear={(d) => almacen.crearRecurrente(d)}
          onActualizar={(r) => almacen.actualizarRecurrente(r)}
          onBorrar={(id) => almacen.borrarRecurrente(id)}
          onConfirmar={(p) => almacen.confirmarRecurrente(p)}
        />
      ) : panelAjustes === 'compartido' ? (
        <EspaciosCompartidosView
          onCerrar={() => setPanelAjustes(null)}
          userId={userId}
          onAnotarEnLukApp={(montoCop, descripcion, categoria) => {
            const base = movimientoEnBlanco();
            setPending({
              ...base,
              kind: 'gasto',
              amount: montoCop,
              category: categoria,
              description: descripcion,
              dateOverride: undefined,
              cuentaId: null,
              raw: `${montoCop} de ${descripcion}`,
            });
          }}
        />
      ) : panelAjustes === 'dividir-cuenta' ? (
        <DivisionCuentasModal
          onCerrar={() => setPanelAjustes(null)}
          onAnotarMiParte={(montoCop, descripcion) => {
            setPanelAjustes(null);
            const base = movimientoEnBlanco();
            setPending({
              ...base,
              kind: 'gasto',
              amount: montoCop,
              category: 'comida',
              description: descripcion,
              dateOverride: undefined,
              cuentaId: null,
              raw: `${montoCop} de ${descripcion}`,
            });
          }}
        />
      ) : panelAjustes === 'vaquitas' ? (
        <VaquitasModal isOpen={true} onClose={() => setPanelAjustes(null)} userId={userId} />
      ) : panelAjustes === 'extractos' ? (
        <AnalistaView
          cuentaInicialId={new URLSearchParams(window.location.search).get('cuenta')}
          existentes={transacciones}
          cuentas={cuentasParaElegir}
          onImportar={(nuevos, revisiones) => almacen.importarTransacciones(nuevos, revisiones)}
          onCompletar={(movimiento) => almacen.actualizarTransaccion(movimiento)}
        />
      ) : panelAjustes === 'revisiones' ? (
        <BandejaRevision
          transacciones={transacciones}
          revisiones={almacen.datos.revisiones}
          onGuardar={almacen.guardarRevision}
          onAbrirMovimiento={(tx) => { setPanelAjustes(null); setDetalle(tx); }}
        />
      ) : panelAjustes === 'atajos' ? (
        <PanelAtajos />
      ) : panelAjustes === 'whatsapp' ? (
        <PanelWhatsapp />
      ) : panelAjustes === 'gmf' ? (
        <PanelGmf
          transacciones={transacciones}
          movimientos={cajitaMovimientos}
          mes={mesCalendarioActivo}
          anioActual={Number(bogotaDate().slice(0, 4))}
          cuentas={cuentasParaElegir}
          uvt={gmf.uvt}
          onCambiarUvt={gmf.setUvt}
          cuentasGmf={gmf.cuentasGmf}
          onCambiarCuentas={gmf.setCuentasGmf}
          regimen={gmf.regimen}
          onCambiarRegimen={gmf.setRegimen}
          cuentaExentaId={gmf.cuentaExentaId}
          onCambiarCuentaExenta={gmf.setCuentaExentaId}
        />
      ) : panelAjustes === 'nombres' ? (
        <ContactosView
          transacciones={transacciones}
          contactos={almacen.datos.contactos}
          onUnir={(a, b, nombre) => almacen.unirContactos(a, b, nombre)}
          onSeparar={(a, b, nombre) => almacen.separarContactos(a, b, nombre)}
          onRenombrar={(c) => almacen.actualizarContacto(c)}
          onDeshacer={(id) => almacen.borrarContacto(id)}
          onApodar={(clave, nombre, apodo, quitar) =>
            almacen.apodarParte(clave, nombre, apodo, quitar)
          }
        />
      ) : panelAjustes === 'contraseña' ? (
        <PasswordRecoveryView email={cuenta?.email} />
      ) : panelAjustes === 'funciones-solicitadas' ? (
        <FuncionesSolicitadasView />
      ) : panelAjustes === 'cuenta' ? (
        <CuentaView
          userId={userId}
          cuenta={cuenta}
          syncError={almacen.error}
          cambiosPendientes={almacen.cambiosPendientes}
          onSincronizar={almacen.recargar}
          onVerBeneficios={abrirBeneficiosPremium}
        />
      ) : (
        <PanelRespaldo
          datos={almacen.datos}
          cajitasBalances={cajitasBalances}
          hoy={today}
          onRestaurar={almacen.restaurar}
          onGenerarInforme={() => {
            setPanelAjustes(null);
            setMostrarReporte(true);
          }}
        />
      )}
    </>
  );
};
