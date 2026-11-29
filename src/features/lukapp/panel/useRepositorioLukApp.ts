/**
 * Dónde vive el libro de esta cuenta, la migración de datos locales, la
 * precarga de pestañas y si hay conexión.
 *
 * Se llama desde LukAppPanel en el mismo punto donde vivía este código, así
 * sus efectos corren en el mismo orden que antes.
 */
import { useEffect, useMemo, useState } from 'react';
import { obtenerSupabase } from '../data/supabase';
import { RepositorioSupabase } from '../data/repositorioSupabase';
import { migrarLibroLocal, RepositorioIndexedDB, soportaIndexedDB } from '../data/indexeddb';
import { RepositorioConCola } from '../data/repositorioConCola';
import { crearRepositorio } from '../data/crearRepositorio';
import { ColaCambios } from '../data/colaCambios';
import { PRECARGA_PESTANAS } from './vistasDiferidas';

export const useRepositorioLukApp = (userId: string | null) => {
  const [migracionLista, setMigracionLista] = useState(false);
  const [enLinea, setEnLinea] = useState(() => navigator.onLine);
  useEffect(() => {
    // Las pestañas de la barra se descargan en segundo plano apenas abre la
    // app: en Android, la primera vez que se tocaba la billetera había que
    // esperar el módulo de Dinero por la red con la pantalla en blanco.
    const precargar = () => {
      for (const importar of PRECARGA_PESTANAS) void importar().catch(() => undefined);
    };
    const ventana = window as Window & { requestIdleCallback?: (cb: () => void, opciones?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (ventana.requestIdleCallback) {
      const id = ventana.requestIdleCallback(precargar, { timeout: 4_000 });
      return () => ventana.cancelIdleCallback?.(id);
    }
    const temporizador = window.setTimeout(precargar, 1_500);
    return () => window.clearTimeout(temporizador);
  }, []);
  useEffect(() => {
    try {
      for (let indice = localStorage.length - 1; indice >= 0; indice -= 1) {
        const clave = localStorage.key(indice);
        if (clave?.startsWith('lukapp.negocio.')) localStorage.removeItem(clave);
      }
    } catch {
      // La limpieza antigua no debe impedir abrir la app si el navegador bloquea el almacenamiento.
    }
  }, []);
  useEffect(() => {
    const actualizar = () => setEnLinea(navigator.onLine);
    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    return () => {
      window.removeEventListener('online', actualizar);
      window.removeEventListener('offline', actualizar);
    };
  }, []);
  const repositorio = useMemo(() => {
    if (!userId) return undefined;
    if (userId === 'usuario-local-pruebas') {
      return crearRepositorio().repositorio;
    }
    const cliente = obtenerSupabase();
    if (!cliente) return undefined;
    const remoto = new RepositorioSupabase(cliente, userId);

    // Sin IndexedDB (Firefox en modo privado lo rechaza de plano) no hay dónde
    // guardar una cola: se sigue hablando con Supabase directo, como siempre.
    // Sin conexión, eso vuelve a fallar como antes de este cambio — no hay
    // forma de hacerlo mejor sin un sitio persistente donde anotar lo pendiente.
    if (!soportaIndexedDB()) return remoto;

    // Nombre propio POR USUARIO: nunca el mismo `finanzas` del modo local, y
    // nunca compartido entre dos cuentas distintas en el mismo aparato. Si hoy
    // usas la app sin cuenta y mañana entras con una, o si otra persona entra
    // con la suya en este mismo computador, cada quien tiene su propia base y
    // ninguna ve ni un dato de la otra.
    const nombreDeCache = `finanzas-nube-${userId}`;
    const local = new RepositorioIndexedDB(nombreDeCache);
    const cola = new ColaCambios(nombreDeCache);
    return new RepositorioConCola(local, remoto, cola);
  }, [userId]);

  useEffect(() => {
    let cancelado = false;
    if (!userId) return undefined;
    if (!repositorio) {
      setMigracionLista(true);
      return undefined;
    }
    void migrarLibroLocal(repositorio, userId)
      .catch((error) => console.error('No se pudieron migrar los datos locales:', error))
      .finally(() => {
        if (!cancelado) setMigracionLista(true);
      });
    return () => { cancelado = true; };
  }, [repositorio, userId]);

  return { migracionLista, enLinea, repositorio };
};
