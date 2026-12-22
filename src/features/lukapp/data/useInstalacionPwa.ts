import { useEffect, useState } from 'react';
import {
  estadoInstalacionPwa,
  iniciarInstalacionPwa,
  suscribirInstalacionPwa,
  type EstadoInstalacionPwa,
} from './instalacionPwa';

export const useInstalacionPwa = (): EstadoInstalacionPwa => {
  const [estado, setEstado] = useState<EstadoInstalacionPwa>(() => {
    iniciarInstalacionPwa();
    return estadoInstalacionPwa();
  });

  useEffect(() => suscribirInstalacionPwa(() => setEstado(estadoInstalacionPwa())), []);

  return estado;
};
