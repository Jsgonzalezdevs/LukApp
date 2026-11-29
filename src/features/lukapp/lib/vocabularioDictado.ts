import type { Almacen } from '../data/useAlmacen';

// Los nombres propios del libro son justo lo que un transcriptor general no
// conoce. Se mandan como pistas (no como texto obligatorio) para distinguir
// cuentas, categorías y apodos sin enseñarle al servidor todo el historial.
export const vocabularioParaDictado = (
  cajitas: Almacen['datos']['cajitas'],
  categorias: Almacen['datos']['categorias'],
  contactos: Almacen['datos']['contactos'],
): string[] => {
    const terminos = [
      ...cajitas.filter((c) => !c.archivedAt).map((c) => c.nombre),
      ...categorias.filter((c) => !c.archivedAt).map((c) => c.nombre),
      ...contactos
        .filter((c) => !c.archivedAt)
        .flatMap((c) => [c.nombre, ...c.apodos]),
    ];
    const vistos = new Set<string>();
    return terminos.filter((termino) => {
      const limpio = termino.trim();
      const clave = limpio.toLocaleLowerCase('es');
      if (limpio.length < 2 || vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    }).slice(0, 30);
};
