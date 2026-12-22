import { describe, expect, it } from 'vitest';
import { esUltimoAdmin, motivoParaNoBorrar, requiereSuperadmin, motivoParaRechazar } from './superadmin';

const ctx = (over: Partial<Parameters<typeof motivoParaRechazar>[1]> = {}) => ({
  editorId: 'admin-1',
  objetivoId: 'usuario-2',
  objetivoRol: 'usuario' as const,
  totalAdmins: 2,
  ...over,
});

describe('motivoParaRechazar', () => {
  it('deja pasar un cambio normal a otro usuario', () => {
    expect(motivoParaRechazar({ usuario: 'Lala', password: 'SecretoSeguro!1' }, ctx())).toBeNull();
  });

  it('no te deja quitarte a ti mismo el rol de admin', () => {
    // Es sacarte del panel en el mismo clic. Casi siempre un accidente.
    const r = motivoParaRechazar(
      { rol: 'usuario' },
      ctx({ objetivoId: 'admin-1', objetivoRol: 'admin', totalAdmins: 2 }),
    );
    expect(r).toMatch(/ti mismo/i);
  });

  it('no te deja degradar al último administrador que queda', () => {
    const r = motivoParaRechazar(
      { rol: 'usuario' },
      ctx({ editorId: 'admin-1', objetivoId: 'admin-9', objetivoRol: 'admin', totalAdmins: 1 }),
    );
    expect(r).toMatch(/sin ningún administrador/i);
  });

  it('sí deja degradar a un admin cuando queda otro', () => {
    expect(
      motivoParaRechazar(
        { rol: 'usuario' },
        ctx({ editorId: 'admin-1', objetivoId: 'admin-9', objetivoRol: 'admin', totalAdmins: 2 }),
      ),
    ).toBeNull();
  });

  it('deja la política de contraseñas al validador que conoce el rol final', () => {
    // Un admin puede usar una contraseña libre; un usuario normal se valida
    // en el endpoint con validarContrasenaSegura.
    expect(motivoParaRechazar({ password: '123' }, ctx())).toBeNull();
  });

  it('rechaza un nombre de usuario en blanco, pero no uno ausente', () => {
    expect(motivoParaRechazar({ usuario: '   ' }, ctx())).toMatch(/no puede quedar vacío/i);
    // No tocar el usuario es distinto de vaciarlo.
    expect(motivoParaRechazar({ email: 'nuevo@correo.com' }, ctx())).toBeNull();
  });

  it('no confunde subir de rol con bajar', () => {
    // Ascender a un usuario a admin nunca deja el sistema sin administradores.
    expect(
      motivoParaRechazar({ rol: 'admin' }, ctx({ objetivoRol: 'usuario', totalAdmins: 1 })),
    ).toBeNull();
  });

  it('asignar un rol personalizado nunca activa las guardas de admin', () => {
    // rolPersonalizadoId es un eje independiente de rol: no debe poder dejar
    // al sistema sin administradores ni sacar a nadie del panel, ni siquiera
    // al último admin que queda.
    expect(
      motivoParaRechazar(
        { rolPersonalizadoId: 'rol-1' },
        ctx({ editorId: 'admin-1', objetivoId: 'admin-1', objetivoRol: 'admin', totalAdmins: 1 }),
      ),
    ).toBeNull();
  });

  it('quitar un rol personalizado (null) tampoco activa ninguna guarda', () => {
    expect(
      motivoParaRechazar({ rolPersonalizadoId: null }, ctx({ objetivoRol: 'admin', totalAdmins: 1 })),
    ).toBeNull();
  });
});

describe('motivoParaNoBorrar', () => {
  it('deja borrar a otro usuario normal', () => {
    expect(motivoParaNoBorrar(ctx())).toBeNull();
  });

  it('no te deja borrarte a ti mismo', () => {
    expect(motivoParaNoBorrar(ctx({ objetivoId: 'admin-1' }))).toMatch(/tu propia cuenta/i);
  });

  it('no deja borrar al último administrador', () => {
    expect(
      motivoParaNoBorrar(ctx({ objetivoId: 'admin-9', objetivoRol: 'admin', totalAdmins: 1 })),
    ).toMatch(/último administrador/i);
  });

  it('sí deja borrar a un admin cuando queda otro', () => {
    expect(
      motivoParaNoBorrar(ctx({ objetivoId: 'admin-9', objetivoRol: 'admin', totalAdmins: 2 })),
    ).toBeNull();
  });

  it('permite conceder acceso de administrador sin un tope artificial de cuentas', () => {
    expect(motivoParaRechazar({ rol: 'admin' }, ctx({ objetivoRol: 'usuario', totalAdmins: 2 })))
      .toBeNull();
  });
});

describe('esUltimoAdmin', () => {
  it('es falso para un usuario normal, sin importar cuántos admins haya', () => {
    expect(esUltimoAdmin({ objetivoRol: 'usuario', totalAdmins: 0 })).toBe(false);
  });

  it('es falso para un admin cuando hay más de uno', () => {
    expect(esUltimoAdmin({ objetivoRol: 'admin', totalAdmins: 2 })).toBe(false);
  });

  it('es verdadero para un admin cuando es el único que queda', () => {
    expect(esUltimoAdmin({ objetivoRol: 'admin', totalAdmins: 1 })).toBe(true);
  });

  it('usa <= para no dejar pasar un conteo inconsistente en 0', () => {
    // No debería ocurrir en la práctica (el objetivo mismo cuenta como admin),
    // pero si el conteo llegara mal a 0 igual debe bloquear, no abrir la puerta.
    expect(esUltimoAdmin({ objetivoRol: 'admin', totalAdmins: 0 })).toBe(true);
  });
});

describe('requiereSuperadmin', () => {
  const usuario = { objetivoRol: 'usuario' as const, objetivoTieneRol: false };
  const delEquipo = { objetivoRol: 'usuario' as const, objetivoTieneRol: true };

  it('deja al permiso delegado corregir datos de una cuenta normal', () => {
    expect(requiereSuperadmin({ usuario: 'ana', email: 'a@b.co', password: 'x' }, usuario)).toBe(false);
  });

  it('no le deja repartir ni quitar roles, ni volver admin a nadie', () => {
    expect(requiereSuperadmin({ rolPersonalizadoId: 'rol-1' }, usuario)).toBe(true);
    expect(requiereSuperadmin({ rolPersonalizadoId: null }, delEquipo)).toBe(true);
    expect(requiereSuperadmin({ rol: 'admin' }, usuario)).toBe(true);
    expect(requiereSuperadmin({ usuario: 'x' }, { objetivoRol: 'admin', objetivoTieneRol: false })).toBe(true);
  });

  it('no le deja tomar el acceso de alguien del equipo', () => {
    expect(requiereSuperadmin({ password: 'x' }, delEquipo)).toBe(true);
    expect(requiereSuperadmin({ email: 'otro@b.co' }, delEquipo)).toBe(true);
    expect(requiereSuperadmin({ usuario: 'nuevo nombre' }, delEquipo)).toBe(false);
  });
});
