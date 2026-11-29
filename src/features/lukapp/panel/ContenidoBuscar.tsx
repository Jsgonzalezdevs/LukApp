/**
 * Lo que va dentro de la hoja de Buscar: el buscador y sus resultados.
 */
import React from 'react';
import { ResultadosFunciones } from '../components/ResultadosFunciones';
import { TransactionList } from '../components/TransactionList';
import { BASE_LUKAPP } from '../data/useRuta';
import { FILTRO_VACIO } from '../lib/filtros';
import type { Filtro } from '../lib/filtros';
import type { cuentasParaElegirDe } from '../lib/cuentasPanel';
import type { Transaction } from '../types';
import type { Capa } from './tipos';
import { BuscadorMovimientos } from './vistasDiferidas';

type Fijar<T> = React.Dispatch<React.SetStateAction<T>>;

export const ContenidoBuscar: React.FC<{
  filtro: Filtro;
  setFiltro: Fijar<Filtro>;
  setCapa: Fijar<Capa>;
  ir: (destino: string) => void;
  visibles: Transaction[];
  cuentasParaElegir: ReturnType<typeof cuentasParaElegirDe>;
  conSenal: Set<string>;
  setDetalle: Fijar<Transaction | null>;
  setEditando: Fijar<Transaction | null>;
  repetirMovimiento: (tx: Transaction) => void;
}> = ({ filtro, setFiltro, setCapa, ir, visibles, cuentasParaElegir, conSenal, setDetalle, setEditando, repetirMovimiento }) => {
  return (
    <div className="flex flex-col gap-5">
      <BuscadorMovimientos
        incluirFunciones
        complementoConsulta={<ResultadosFunciones texto={filtro.texto} onAbrir={(destino) => { setCapa(null); setFiltro(FILTRO_VACIO); ir(`${BASE_LUKAPP}${destino}`); }} />}
        filtro={filtro}
        onCambiar={setFiltro}
        resultados={visibles}
        cuentas={cuentasParaElegir}
      />
      {visibles.length === 0 ? <p role="status" className="text-sm text-[var(--fin-ink-soft)]">No hay movimientos que coincidan con esta búsqueda.</p> : <TransactionList
        transactions={visibles}
        conSenal={conSenal}
        onAbrir={setDetalle}
        onRepetir={repetirMovimiento}
        onEditar={setEditando}
      />}
    </div>
  );
};
