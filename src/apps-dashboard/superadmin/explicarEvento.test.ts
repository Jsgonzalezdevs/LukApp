import { describe, expect, it } from 'vitest';
import { duracionLegible, explicarEvento, lugarCorto, lugarLargo, nombreEstado, nombresTecnicos } from './explicarEvento';

type Base = Parameters<typeof explicarEvento>[0];

const actividad = (accion: string, origen: Base['origen'] = 'app', ruta: string | null = null): Base =>
  ({ tipo: 'actividad', origen, accion, ruta, estado: 201 });
const error = (accion: string, origen: Base['origen'], ruta: string | null, estado: number | null): Base =>
  ({ tipo: 'error', origen, accion, ruta, estado });

describe('explicarEvento', () => {
  it('traduce las escrituras de la app a lo que se guardó', () => {
    const x = explicarEvento(actividad('Guardó · transacciones', 'app', '/rest/v1/transacciones'));
    expect(x.titulo).toBe('Guardó movimientos');
    expect(x.queHizo).toContain('ingresos y gastos');
    expect(x.queSignifica).toBeUndefined();

    expect(explicarEvento(actividad('Eliminó · metas')).titulo).toBe('Eliminó metas de ahorro');
    expect(explicarEvento(actividad('Editó · perfiles')).titulo).toBe('Editó su perfil');
  });

  it('una tabla que no conoce se muestra con su nombre, no en blanco', () => {
    const x = explicarEvento(actividad('Guardó · tabla_nueva'));
    expect(x.titulo).toBe('Guardó datos de «tabla nueva»');
    expect(x.queHizo).toContain('tabla_nueva');
  });

  it('las funciones de la base de datos dicen para qué sirven', () => {
    const racha = explicarEvento(actividad('Ejecutó · sincronizar_racha', 'app', '/rest/v1/rpc/sincronizar_racha'));
    expect(racha.titulo).toBe('Actualizó su racha');
    expect(racha.queHizo).toContain('protector');

    expect(explicarEvento(actividad('Ejecutó · estado_premios_racha')).titulo).toBe('Consultó sus premios de racha');
    expect(explicarEvento(actividad('Ejecutó · algo_raro')).titulo).toBe('Usó la función «algo_raro»');
  });

  it('las rutas del servidor con nombre se reescriben más claras', () => {
    const abrio = explicarEvento(actividad('Abrió la app', 'servidor', '/api/registrar-ultimo-acceso'));
    expect(abrio.titulo).toBe('Abrió LukApp');
    expect(abrio.queHizo).toContain('Último acceso');

    expect(explicarEvento(actividad('Guardó mensaje del asesor', 'servidor', '/api/asesor/mensajes')).titulo)
      .toBe('Se guardó un mensaje del chat con Luki');
  });

  it('«Abrió LukApp» dice si fue la app de Play Store, la PWA o el navegador', () => {
    const abrio = (dispositivo: string | null) =>
      explicarEvento({ ...actividad('Abrió la app', 'servidor', '/api/registrar-ultimo-acceso'), dispositivo }).titulo;
    expect(abrio('android-play')).toBe('Abrió LukApp desde la app de Play Store');
    expect(abrio('pwa-movil')).toBe('Abrió LukApp desde la PWA');
    expect(abrio('web-escritorio')).toBe('Abrió LukApp en el navegador');
    expect(abrio('webview')).toBe('Abrió LukApp desde el navegador de otra app');
    // Sin la cabecera (una web en caché de antes) solo se sabe la forma del equipo.
    expect(abrio('movil')).toBe('Abrió LukApp');
    const vieja = explicarEvento({ ...actividad('Abrió la app', 'servidor', '/api/registrar-ultimo-acceso'), dispositivo: null });
    expect(vieja.titulo).toBe('Abrió LukApp');
    expect(vieja.queHizo).toContain('antes de v12.6.0');
  });

  it('las rutas sin nombre se reconocen por método y ruta', () => {
    expect(explicarEvento(actividad('POST /api/crear-rol', 'servidor', '/api/crear-rol')).titulo).toBe('Un admin creó un rol');
    expect(explicarEvento(actividad('DELETE /api/superadmin/ia/conocimiento/:id', 'servidor')).titulo).toBe('Se borró un documento de la IA');
    expect(explicarEvento(actividad('POST /api/nueva', 'servidor')).titulo).toBe('Envió datos a /api/nueva');
  });

  it('los fallos del servidor dicen qué no se pudo y qué significa el código', () => {
    const x = explicarEvento(error('Falló: Preguntó al asesor IA', 'servidor', '/api/asesor-ia', 429));
    expect(x.titulo).toBe('No se pudo responder su pregunta a Luki');
    expect(x.queSignifica).toContain('cupo de IA');

    expect(explicarEvento(error('Falló: GET /api/mi-plan', 'servidor', '/api/mi-plan', 500)).titulo).toBe('No se pudo cargar su plan');

    // En el atajo, un 401 no es una sesión vencida: es una llave que ya no sirve.
    const atajo = explicarEvento(error('Falló: Registró un movimiento desde un atajo', 'servidor', '/api/atajo/movimiento', 401));
    expect(atajo.titulo).toBe('No se pudo anotar el movimiento del atajo');
    expect(atajo.queSignifica).toContain('reinstalar el atajo');
  });

  it('los fallos de la app distinguen tablas de funciones por la ruta', () => {
    expect(explicarEvento(error('Falló POST transacciones', 'app', '/rest/v1/transacciones', 403)).titulo)
      .toBe('No se pudo guardar movimientos');
    expect(explicarEvento(error('Falló POST sincronizar_racha', 'app', '/rest/v1/rpc/sincronizar_racha', 500)).titulo)
      .toBe('No se pudo actualizar la racha');
    const sin = explicarEvento(error('Sin respuesta de GET metas', 'app', '/rest/v1/metas', null));
    expect(sin.titulo).toBe('Sin respuesta al cargar metas de ahorro');
    expect(sin.queSignifica).toContain('nunca llegó respuesta');
  });

  it('los errores de cuenta y de código se explican en palabras', () => {
    expect(explicarEvento(error('Inicio de sesión rechazado', 'app', '/auth/v1/token', 400)).titulo).toBe('No pudo iniciar sesión');
    expect(explicarEvento(error('Autenticación rechazada (signup)', 'app', '/auth/v1/signup', 422)).titulo).toBe('No se pudo crear la cuenta');
    expect(explicarEvento(error('Pantalla caída (Asesor)', 'app', '/finanzas', null)).titulo).toBe('Se cayó la pantalla «Asesor»');
    expect(explicarEvento(error('Error de JavaScript', 'app', '/finanzas', null)).titulo).toBe('Error en el código de la app');
  });

  it('las acciones de cuenta ya legibles conservan su texto y ganan explicación', () => {
    const x = explicarEvento(actividad('Inició sesión', 'app', '/auth/v1/token'));
    expect(x.titulo).toBe('Inició sesión');
    expect(x.queHizo).toContain('Entró a su cuenta');
  });
});

describe('contexto del evento', () => {
  it('dice desde qué app pasó', () => {
    expect(lugarCorto({ origen: 'servidor', dispositivo: 'android-play' })).toBe('App de Play Store');
    expect(lugarCorto({ origen: 'app', dispositivo: 'pwa-movil' })).toBe('PWA · celular');
    expect(lugarCorto({ origen: 'app', dispositivo: 'web-escritorio' })).toBe('Navegador · computador');
    expect(lugarCorto({ origen: 'servidor', dispositivo: 'movil' })).toBe('Celular');
    expect(lugarCorto({ origen: 'servidor', dispositivo: null })).toBe('Servidor');
    expect(lugarLargo({ origen: 'app', dispositivo: 'webview' })).toContain('Instagram');
    // Los eventos viejos no distinguían la app vieja del navegador de otra app.
    expect(lugarLargo({ origen: 'app', dispositivo: 'android-app' })).toContain('no se distinguían');
  });

  it('pone en contexto el tiempo y el código', () => {
    expect(duracionLegible(165)).toBe('165 ms · rápido');
    expect(duracionLegible(843)).toBe('843 ms · normal');
    expect(duracionLegible(2500)).toBe('2,5 s · lento');
    expect(nombreEstado(201)).toBe('Creado');
    expect(nombreEstado(418)).toBe('Rechazado');
  });
});

describe('nombresTecnicos', () => {
  it('traduce lo que se lee en pantalla a lo que está guardado', () => {
    expect(nombresTecnicos('movimientos')).toEqual(expect.arrayContaining(['transacciones', 'revisiones_dudosas']));
    // «cajita_movimientos» ya lo encuentra la palabra misma: no hace falta mandarlo.
    expect(nombresTecnicos('movimientos')).not.toContain('cajita_movimientos');
    expect(nombresTecnicos('actualizó su racha')).toEqual(['sincronizar_racha']);
    expect(nombresTecnicos('mensaje del chat')).toEqual(['Guardó mensaje del asesor']);
    // Sin tildes y sin importar mayúsculas.
    expect(nombresTecnicos('ABRIO LUKAPP')).toEqual(['Abrió la app']);
    expect(nombresTecnicos('código de la app')).toEqual(['Error de JavaScript']);
  });

  it('las rutas con id se buscan por lo que va antes del id', () => {
    expect(nombresTecnicos('documento de la IA')).toContain('/api/superadmin/ia/conocimiento');
    expect(nombresTecnicos('documento de la IA').some((t) => t.includes(':'))).toBe(false);
  });

  it('no agrega nada si lo escrito ya es técnico, es muy corto o no existe', () => {
    expect(nombresTecnicos('transacciones')).toEqual([]);
    expect(nombresTecnicos('mo')).toEqual([]);
    expect(nombresTecnicos('ana@correo.co')).toEqual([]);
    expect(nombresTecnicos('a'.repeat(3), 2).length).toBeLessThanOrEqual(2);
  });
});
