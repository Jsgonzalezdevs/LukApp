import { describe, expect, it } from 'vitest';
import {
  CLAVE_NOMBRE_PERSONA,
  nombreDeMetadatos,
  telefonoLegible,
  validarNombre,
  validarTelefono,
} from './datosPersonales';

describe('nombre de la persona', () => {
  it('toma el de Google cuando no ha escrito uno, y respeta el escrito', () => {
    expect(nombreDeMetadatos({ full_name: 'Ana Pérez', name: 'Ana' })).toBe('Ana Pérez');
    expect(nombreDeMetadatos({ full_name: 'Ana Pérez', [CLAVE_NOMBRE_PERSONA]: 'Anita' })).toBe('Anita');
    expect(nombreDeMetadatos({ full_name: 'Ana Pérez', [CLAVE_NOMBRE_PERSONA]: '' })).toBe('Ana Pérez');
    expect(nombreDeMetadatos(undefined)).toBe('');
  });

  it('acepta nombres reales y rechaza lo que no lo es', () => {
    expect(validarNombre("  María   José O'Neill-Ñáñez ")).toEqual({ ok: true, valor: "María José O'Neill-Ñáñez" });
    for (const malo of ['', '  ', 'A', '12345', 'ana@correo.co']) expect(validarNombre(malo).ok, malo).toBe(false);
  });
});

describe('celular', () => {
  it('guarda siempre con indicativo, se escriba como se escriba', () => {
    for (const forma of ['3001234567', '300 123 4567', '(300) 123-4567', '+57 300 123 4567', '573001234567']) {
      expect(validarTelefono(forma), forma).toEqual({ ok: true, valor: '+573001234567' });
    }
    expect(validarTelefono('+34 612 345 678')).toEqual({ ok: true, valor: '+34612345678' });
  });

  it('rechaza números incompletos, fijos y texto', () => {
    for (const malo of ['', '300123456', '6011234567', '+57 601 123 4567', 'abc', '+', '30012345678']) {
      expect(validarTelefono(malo).ok, malo).toBe(false);
    }
  });

  it('se muestra como se lee en Colombia', () => {
    expect(telefonoLegible('+573001234567')).toBe('300 123 4567');
    expect(telefonoLegible('+34612345678')).toBe('+34612345678');
  });
});
