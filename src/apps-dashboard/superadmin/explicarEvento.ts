/**
 * Traduce un evento del registro a palabras que entienda cualquiera del equipo.
 *
 * La tabla guarda lo mínimo y en jerga técnica («Guardó · transacciones»,
 * «Ejecutó · sincronizar_racha», «Falló: POST /api/crear-rol»). Se traduce aquí,
 * al mostrarlo, y no al anotarlo: así los eventos viejos también se leen bien y
 * mejorar una frase no exige tocar filas ya guardadas.
 *
 * Lo que no esté en los diccionarios se muestra igual, con una frase genérica:
 * una tabla o ruta nueva nunca deja el registro en blanco.
 */
import type { EventoRegistro } from './registroEventos';
import type { GrupoApp } from '../../lib/clienteApp';

export interface ExplicacionEvento {
  /** Frase corta para la fila de la lista. */
  titulo: string;
  /** Qué hizo la persona (o el sistema), en lenguaje llano. */
  queHizo: string;
  /** Solo en fallos: qué quiere decir y qué notó la persona. */
  queSignifica?: string;
}

type Evento = Pick<EventoRegistro, 'tipo' | 'origen' | 'accion' | 'ruta' | 'estado'> & Partial<Pick<EventoRegistro, 'dispositivo'>>;

interface Significado {
  /** En pasado, como se lee en la lista: «Actualizó su racha». */
  titulo: string;
  /** En infinitivo, para los fallos: «No se pudo actualizar la racha». */
  infinitivo: string;
  que: string;
}

// ---------------------------------------------------------------------------
// Tablas que la app escribe directo en Supabase.

interface Tabla {
  /** Cómo se nombra lo guardado: «movimientos», «su perfil». */
  cosa: string;
  que: string;
}

const TABLAS: Record<string, Tabla> = {
  transacciones: { cosa: 'movimientos', que: 'los ingresos y gastos que anota la persona, a mano, por voz o importados de un extracto' },
  cajitas: { cosa: 'cuentas o cajitas', que: 'los saldos que la persona lleva a mano: efectivo, bancos, billeteras, cajitas de ahorro, deudas y tarjetas' },
  cajita_movimientos: { cosa: 'movimientos de sus cuentas', que: 'los abonos, retiros y pagos dentro de una cuenta, cajita, deuda o tarjeta' },
  categorias: { cosa: 'categorías', que: 'las categorías propias que la persona creó o personalizó para clasificar sus movimientos' },
  presupuestos: { cosa: 'presupuestos', que: 'los topes de gasto por categoría que la persona se pone cada mes' },
  metas: { cosa: 'metas de ahorro', que: 'los objetivos de ahorro, con su monto y su fecha' },
  recurrentes: { cosa: 'pagos recurrentes', que: 'los cobros e ingresos que se repiten (arriendo, suscripciones, salario). La app los propone, pero no los anota sin confirmación' },
  contactos: { cosa: 'contactos', que: 'las personas con las que presta, debe o comparte plata' },
  revisiones_dudosas: { cosa: 'movimientos por revisar', que: 'los movimientos importados que la app no supo clasificar sola y dejó en la bandeja para que la persona decida' },
  gastos_compartidos: { cosa: 'gastos compartidos', que: 'los gastos que reparte con otras personas dentro de un espacio compartido' },
  espacios_integrantes: { cosa: 'integrantes de un espacio compartido', que: 'quién pertenece a cada espacio compartido' },
  funciones_solicitadas: { cosa: 'una idea de función', que: 'las funciones nuevas que la gente propone desde la app' },
  funciones_solicitadas_votos: { cosa: 'su voto por una idea', que: 'los votos a las funciones que la gente propone' },
  suscripciones_push: { cosa: 'las notificaciones del dispositivo', que: 'el registro de su celular o navegador para recibir notificaciones' },
  racha_bonos: { cosa: 'bonos de racha', que: 'los días de racha regalados' },
  perfiles: { cosa: 'su perfil', que: 'el nombre, el apodo y las preferencias de la cuenta' },
  comprobantes_correo: { cosa: 'comprobantes por correo', que: 'los comprobantes del banco que llegan por correo y la app convierte en movimientos' },
  visitas: { cosa: 'una visita', que: 'la visita a una página, para la analítica de tráfico' },
};

/** Qué se le dice a quien lee, según el verbo que anotó la app. */
const VERBOS_TABLA: Record<string, (t: Tabla) => string> = {
  // La app sube los cambios con upsert: el mismo «Guardó» cubre crear y actualizar.
  Guardó: (t) => `Guardó cambios en ${t.cosa} (${t.que}). Puede ser algo nuevo o algo que ya tenía y modificó: la app sube los cambios en grupo.`,
  Editó: (t) => `Editó ${t.cosa} (${t.que}): cambió datos que ya existían.`,
  Eliminó: (t) => `Borró ${t.cosa} (${t.que}).`,
};

const INFINITIVO_METODO: Record<string, string> = {
  GET: 'cargar',
  HEAD: 'cargar',
  POST: 'guardar',
  PUT: 'guardar',
  PATCH: 'editar',
  DELETE: 'eliminar',
};

const tabla = (nombre: string): Tabla =>
  TABLAS[nombre] ?? { cosa: `datos de «${nombre.replace(/_/g, ' ')}»`, que: `la tabla «${nombre}» de la base de datos` };

// ---------------------------------------------------------------------------
// Funciones de la base de datos (RPC) que llama la app.

const RPCS: Record<string, Significado> = {
  sincronizar_racha: {
    titulo: 'Actualizó su racha',
    infinitivo: 'actualizar la racha',
    que: 'La app revisó su racha de días seguidos anotando: si ayer la iba a perder, gastó un protector, y le entregó los protectores que ya se había ganado. Pasa sola al abrir la app y al anotar el primer movimiento del día; la persona no tocó nada.',
  },
  estado_premios_racha: {
    titulo: 'Consultó sus premios de racha',
    infinitivo: 'consultar los premios de racha',
    que: 'La app preguntó qué premios de racha tiene la persona y si ya puede reclamar alguno, para mostrarlos en pantalla. Es automático.',
  },
  reclamar_premio_racha: {
    titulo: 'Reclamó un premio de racha',
    infinitivo: 'reclamar el premio de racha',
    que: 'Tocó «Reclamar» en un premio por su racha (por ejemplo, días de Premium de cortesía). Si ya tenía cortesía activa, los días se suman al final.',
  },
  ranking_racha: {
    titulo: 'Vio el ranking de rachas',
    infinitivo: 'cargar el ranking de rachas',
    que: 'Abrió el ranking general de rachas.',
  },
  ranking_semanal: {
    titulo: 'Vio el ranking de la semana',
    infinitivo: 'cargar el ranking de la semana',
    que: 'Abrió el ranking de rachas de esta semana.',
  },
  ranking_racha_espacio: {
    titulo: 'Vio el ranking de su espacio compartido',
    infinitivo: 'cargar el ranking del espacio compartido',
    que: 'Abrió el ranking de rachas entre los integrantes de un espacio compartido.',
  },
  fijar_visibilidad_ranking: {
    titulo: 'Cambió si aparece en el ranking',
    infinitivo: 'cambiar su visibilidad en el ranking',
    que: 'Decidió entrar o salir del ranking público de rachas.',
  },
  crear_espacio_compartido: {
    titulo: 'Creó un espacio compartido',
    infinitivo: 'crear el espacio compartido',
    que: 'Abrió un espacio para llevar gastos con otras personas (pareja, roomies, un viaje).',
  },
  crear_invitacion_compartida: {
    titulo: 'Invitó a alguien a un espacio compartido',
    infinitivo: 'crear la invitación al espacio compartido',
    que: 'Generó una invitación para que otra persona entre a uno de sus espacios compartidos.',
  },
  aceptar_invitacion_compartida: {
    titulo: 'Entró a un espacio compartido',
    infinitivo: 'aceptar la invitación al espacio compartido',
    que: 'Aceptó la invitación que alguien le mandó y ahora comparte gastos en ese espacio.',
  },
  aplicar_cambios_financieros: {
    titulo: 'Sincronizó sus finanzas',
    infinitivo: 'sincronizar sus finanzas',
    que: 'La app subió de una sola vez los cambios que hizo la persona (movimientos, cuentas, metas, presupuestos…). Van juntos para que se guarde todo o nada.',
  },
  usuario_disponible: {
    titulo: 'Revisó si un nombre de usuario está libre',
    infinitivo: 'revisar si el nombre de usuario está libre',
    que: 'Al registrarse o cambiar su nombre, la app preguntó si el nombre elegido ya lo tiene alguien.',
  },
};

const rpc = (nombre: string): Significado =>
  RPCS[nombre] ?? {
    titulo: `Usó la función «${nombre}»`,
    infinitivo: `ejecutar la función «${nombre}»`,
    que: `La app llamó a la función «${nombre}» de la base de datos. Todavía no tiene descripción en este panel.`,
  };

// ---------------------------------------------------------------------------
// Cuenta (Supabase Auth).

const AUTH: Record<string, string> = {
  'Creó su cuenta': 'Se registró en LukApp con su correo.',
  'Inició sesión': 'Entró a su cuenta (con contraseña, Google u otro método). Las renovaciones automáticas de la sesión no se cuentan.',
  'Cerró sesión': 'Salió de su cuenta en este dispositivo.',
  'Pidió recuperar la contraseña': 'Pidió el correo para crear una contraseña nueva.',
  'Actualizó sus datos de acceso': 'Cambió su contraseña o su correo de acceso.',
};

const AUTH_RECHAZADA: Record<string, { titulo: string; que: string }> = {
  signup: { titulo: 'No se pudo crear la cuenta', que: 'Intentó registrarse y Supabase lo rechazó: correo ya usado, contraseña débil o demasiados intentos.' },
  recover: { titulo: 'No se pudo enviar el correo de recuperación', que: 'Pidió recuperar su contraseña y el envío del correo falló.' },
  logout: { titulo: 'Problema al cerrar sesión', que: 'Intentó salir y la sesión ya no era válida. Igual queda fuera en ese dispositivo.' },
  user: { titulo: 'Se rechazó su sesión', que: 'La app pidió o cambió los datos del usuario y Supabase no aceptó la sesión.' },
  verify: { titulo: 'No se pudo verificar el enlace del correo', que: 'Abrió un enlace de confirmación o de acceso que ya venció o ya se había usado.' },
  otp: { titulo: 'No se pudo enviar el código de acceso', que: 'Pidió un código o enlace mágico para entrar y el envío falló.' },
};

// ---------------------------------------------------------------------------
// Rutas de la API de LukApp. La clave es «MÉTODO ruta», con los ids como `:id`.
// `nombre` es lo que el servidor guarda en `accion` cuando la ruta tiene nombre
// legible (ver NOMBRES en server_lib/registroEventos.ts).

interface RutaServidor extends Significado {
  claves: string[];
  nombre?: string;
}

const RUTAS: RutaServidor[] = [
  // Lo que hace cada persona.
  {
    claves: ['POST /api/registrar-ultimo-acceso'],
    nombre: 'Abrió la app',
    titulo: 'Abrió LukApp',
    infinitivo: 'anotar su último acceso',
    que: 'Abrió la app con la sesión iniciada. Con esto se llena la columna «Último acceso» de la pestaña Usuarios.',
  },
  {
    claves: ['POST /api/asesor-ia', 'POST /api/asesor-ia/respaldo-local'],
    nombre: 'Preguntó al asesor IA',
    titulo: 'Le preguntó algo a Luki (asesor IA)',
    infinitivo: 'responder su pregunta a Luki',
    que: 'Le escribió una pregunta a Luki, el asesor con IA, y el servidor le pidió la respuesta al modelo.',
  },
  {
    claves: ['POST /api/finanzas-insights-ia'],
    nombre: 'Pidió análisis IA de sus finanzas',
    titulo: 'Pidió un análisis de sus finanzas con IA',
    infinitivo: 'analizar sus finanzas con IA',
    que: 'La IA revisó sus movimientos para darle un resumen, alertas y consejos.',
  },
  {
    claves: ['POST /api/asesor/conversaciones'],
    nombre: 'Abrió conversación con el asesor',
    titulo: 'Empezó una conversación con Luki',
    infinitivo: 'crear la conversación con Luki',
    que: 'Abrió un chat nuevo con el asesor.',
  },
  {
    claves: ['POST /api/asesor/mensajes'],
    nombre: 'Guardó mensaje del asesor',
    titulo: 'Se guardó un mensaje del chat con Luki',
    infinitivo: 'guardar el mensaje del chat con Luki',
    que: 'Quedó guardado en el historial un mensaje de su conversación con el asesor (su pregunta o la respuesta de Luki), para que pueda volver a verlo.',
  },
  {
    claves: ['POST /api/asesor/reportes'],
    nombre: 'Reportó una respuesta de Luki',
    titulo: '👎 Reportó una respuesta de Luki',
    infinitivo: 'enviar el reporte de una respuesta de Luki',
    que: 'Marcó con 👎 una respuesta de Luki y eligió un motivo. Abajo están el motivo, lo que preguntó y lo que Luki le contestó.',
  },
  {
    claves: ['DELETE /api/asesor/memoria/:id'],
    nombre: 'Borró un recuerdo del asesor',
    titulo: 'Borró algo que Luki recordaba',
    infinitivo: 'borrar el recuerdo del asesor',
    que: 'Eliminó un dato que Luki tenía guardado sobre la persona para personalizar sus respuestas.',
  },
  {
    claves: ['POST /api/transcribir'],
    nombre: 'Registró por voz',
    titulo: 'Anotó un movimiento por voz',
    infinitivo: 'convertir el audio en texto',
    que: 'Grabó un audio para anotar un movimiento y el servidor lo convirtió en texto.',
  },
  {
    claves: ['POST /api/analizar-extracto'],
    nombre: 'Subió un extracto bancario',
    titulo: 'Subió un extracto del banco',
    infinitivo: 'leer el extracto del banco',
    que: 'Subió un extracto (PDF o imagen) para que la IA lea los movimientos y le proponga importarlos.',
  },
  {
    claves: ['POST /api/mi-cuenta/eliminar'],
    nombre: 'Eliminó su cuenta',
    titulo: 'Eliminó su cuenta',
    infinitivo: 'eliminar la cuenta',
    que: 'Pidió borrar su cuenta de LukApp con todos sus datos.',
  },
  {
    claves: ['POST /api/mi-cuenta/contrasena-cambiada'],
    nombre: 'Cambió su contraseña',
    titulo: 'Cambió su contraseña',
    infinitivo: 'registrar el cambio de contraseña',
    que: 'Cambió la contraseña desde los ajustes de su cuenta.',
  },
  {
    claves: ['POST /api/mi-cuenta/apodo'],
    nombre: 'Cambió su apodo',
    titulo: 'Cambió su nombre visible',
    infinitivo: 'cambiar el nombre visible',
    que: 'Cambió el nombre con el que la app le habla y con el que aparece en el ranking.',
  },
  {
    claves: ['POST /api/atajos/llave'],
    nombre: 'Creó una llave de atajo',
    titulo: 'Activó los atajos del iPhone',
    infinitivo: 'crear la llave de atajos',
    que: 'Generó la llave que usan los atajos del iPhone para anotar movimientos sin abrir la app.',
  },
  {
    claves: ['POST /api/atajos/revocar'],
    nombre: 'Revocó una llave de atajo',
    titulo: 'Desactivó los atajos del iPhone',
    infinitivo: 'revocar la llave de atajos',
    que: 'Anuló su llave de atajos: los atajos del iPhone que la usaban dejan de funcionar.',
  },
  {
    claves: ['POST /api/atajo/movimiento'],
    nombre: 'Registró un movimiento desde un atajo',
    titulo: 'Anotó un movimiento desde un atajo del iPhone',
    infinitivo: 'anotar el movimiento del atajo',
    que: 'Un atajo del iPhone (Bancolombia, Nequi, Apple Pay o manual) anotó un movimiento sin abrir la app.',
  },
  {
    claves: ['POST /api/whatsapp/codigo'],
    nombre: 'Pidió un código para WhatsApp',
    titulo: 'Empezó a conectar su WhatsApp',
    infinitivo: 'crear el código de WhatsApp',
    que: 'Generó el código que se envía al bot para conectar su WhatsApp con su cuenta.',
  },
  {
    claves: [],
    nombre: 'Conectó su WhatsApp',
    titulo: 'Conectó su WhatsApp',
    infinitivo: 'conectar el WhatsApp',
    que: 'Envió el código al bot y ese WhatsApp ya puede anotar movimientos en su cuenta.',
  },
  {
    claves: ['POST /api/whatsapp/desconectar'],
    nombre: 'Desconectó su WhatsApp',
    titulo: 'Desconectó su WhatsApp',
    infinitivo: 'desconectar el WhatsApp',
    que: 'Soltó su WhatsApp, desde la app o desde el chat: el bot ya no anota en su cuenta.',
  },
  {
    claves: [],
    nombre: 'Registró un movimiento por WhatsApp',
    titulo: 'Anotó un movimiento por WhatsApp',
    infinitivo: 'anotar el movimiento de WhatsApp',
    que: 'Le escribió al bot de WhatsApp, o le mandó una nota de voz, y el movimiento quedó guardado.',
  },
  {
    claves: [],
    nombre: 'Deshizo un movimiento desde WhatsApp',
    titulo: 'Deshizo un movimiento desde WhatsApp',
    infinitivo: 'deshacer el movimiento de WhatsApp',
    que: 'Tocó «Deshacer» en el chat del bot y se borró lo que acababa de anotar.',
  },
  {
    claves: [],
    nombre: 'anotar por WhatsApp',
    titulo: 'Anotar por WhatsApp',
    infinitivo: 'atender un mensaje de WhatsApp',
    que: 'Alguien le escribió al bot y algo falló antes de guardar. El bot le pidió intentarlo de nuevo.',
  },
  {
    claves: [],
    nombre: 'contestar por WhatsApp',
    titulo: 'Contestar por WhatsApp',
    infinitivo: 'contestar un mensaje de WhatsApp',
    que: 'El bot atendió el mensaje, pero Meta no aceptó la respuesta: la persona no vio nada, aunque el movimiento pudo quedar guardado. Revisa el token y el método de pago en Meta.',
  },
  {
    claves: [],
    nombre: 'aviso de WhatsApp con firma inválida',
    titulo: 'Aviso de WhatsApp con firma inválida',
    infinitivo: 'comprobar un aviso de WhatsApp',
    que: 'Llegó un aviso que no está firmado con el secreto de nuestra app de Meta, y se descartó.',
  },
  {
    claves: [],
    nombre: 'mensaje de WhatsApp sin identidad',
    titulo: 'Mensaje de WhatsApp sin identidad',
    infinitivo: 'saber de quién era un mensaje de WhatsApp',
    que: 'Meta entregó un mensaje sin el id de la persona, así que no se pudo saber a qué cuenta va.',
  },
  {
    claves: ['POST /api/racha/avisos'],
    nombre: 'Cambió los avisos de racha',
    titulo: 'Cambió los recordatorios de racha',
    infinitivo: 'cambiar los recordatorios de racha',
    que: 'Activó, apagó o cambió el aviso que le recuerda anotar para no perder la racha.',
  },
  {
    claves: ['POST /api/mi-plan/regalo-premium/:id/visto'],
    nombre: 'Vio su regalo Premium',
    titulo: 'Vio el aviso de Premium regalado',
    infinitivo: 'marcar como visto el regalo Premium',
    que: 'Abrió el aviso de días de Premium que le regalaron; se marca como visto para no repetirlo.',
  },
  // Pagos.
  {
    claves: ['POST /api/pagos/wompi/checkout'],
    nombre: 'Abrió el pago con Wompi',
    titulo: 'Empezó a pagar Premium con Wompi',
    infinitivo: 'abrir el pago con Wompi',
    que: 'Abrió el pago de Premium con Wompi (tarjeta, PSE o Nequi). Abrirlo no quiere decir que haya pagado: eso llega después en «Wompi avisó un pago».',
  },
  {
    claves: ['POST /api/pagos/wompi/verificar'],
    nombre: 'Volvió del pago con Wompi',
    titulo: 'Volvió de Wompi y se consultó su pago',
    infinitivo: 'consultar el pago en Wompi',
    que: 'Al volver del pago, LukApp le preguntó a Wompi por su transacción para activar Premium sin esperar el aviso automático.',
  },
  {
    claves: ['POST /api/pagos/wompi/webhook'],
    nombre: 'Wompi notificó un pago',
    titulo: 'Wompi avisó el resultado de un pago',
    infinitivo: 'procesar el aviso de Wompi',
    que: 'Wompi le contó al servidor si un pago quedó aprobado, rechazado o pendiente. Es automático: la persona no hizo nada aquí.',
  },
  {
    claves: ['POST /api/pagos/google/verificar'],
    nombre: 'Verificó una compra de Google Play',
    titulo: 'Compró Premium en Google Play',
    infinitivo: 'verificar la compra de Google Play',
    que: 'La app de Android mandó una compra hecha en Google Play para que el servidor la confirme y active Premium.',
  },
  {
    claves: ['POST /api/pagos/google/notificaciones'],
    nombre: 'Google Play notificó una compra',
    titulo: 'Google Play avisó un cambio en una suscripción',
    infinitivo: 'procesar el aviso de Google Play',
    que: 'Google Play avisó una renovación, cancelación o reembolso. Es automático.',
  },
  {
    claves: ['POST /api/comprobantes-correo/webhook'],
    nombre: 'Llegó un comprobante por correo',
    titulo: 'Llegó un comprobante del banco por correo',
    infinitivo: 'leer el comprobante que llegó por correo',
    que: 'Llegó al buzón de LukApp un comprobante bancario reenviado por la persona; el servidor lo lee para convertirlo en movimiento.',
  },
  // Administración.
  { claves: ['POST /api/crear-usuario'], titulo: 'Un admin creó un usuario', infinitivo: 'crear el usuario', que: 'Un administrador creó una cuenta desde este panel.' },
  { claves: ['POST /api/editar-usuario'], titulo: 'Un admin editó un usuario', infinitivo: 'editar el usuario', que: 'Un administrador cambió datos, rol o plan de una cuenta desde este panel.' },
  { claves: ['POST /api/eliminar-usuario'], titulo: 'Un admin eliminó un usuario', infinitivo: 'eliminar el usuario', que: 'Un administrador borró una cuenta desde este panel.' },
  { claves: ['POST /api/impersonar-usuario'], titulo: 'Un admin entró como otro usuario', infinitivo: 'entrar como otro usuario', que: 'Un administrador abrió la app viendo la cuenta de otra persona, para darle soporte.' },
  { claves: ['POST /api/crear-rol'], titulo: 'Un admin creó un rol', infinitivo: 'crear el rol', que: 'Se creó un rol nuevo con sus permisos.' },
  { claves: ['POST /api/editar-rol'], titulo: 'Un admin editó un rol', infinitivo: 'editar el rol', que: 'Se cambiaron el nombre o los permisos de un rol.' },
  { claves: ['POST /api/eliminar-rol'], titulo: 'Un admin eliminó un rol', infinitivo: 'eliminar el rol', que: 'Se borró un rol.' },
  { claves: ['POST /api/solicitudes-superadmin/:id/aprobar'], titulo: 'Se aprobó una solicitud de superadmin', infinitivo: 'aprobar la solicitud de superadmin', que: 'Un superadmin aprobó que otra cuenta tenga acceso total.' },
  { claves: ['POST /api/superadmin/suscripciones/otorgar'], titulo: 'Se regaló Premium a un usuario', infinitivo: 'regalar Premium', que: 'Un administrador le dio Premium a una cuenta sin cobrarle.' },
  { claves: ['POST /api/superadmin/suscripciones/:id/cancelar'], titulo: 'Se canceló el Premium de un usuario', infinitivo: 'cancelar el Premium', que: 'Un administrador quitó el Premium de una cuenta.' },
  { claves: ['PATCH /api/superadmin/suscripciones/:id'], titulo: 'Se editó la suscripción de un usuario', infinitivo: 'editar la suscripción', que: 'Un administrador cambió las fechas o el estado del Premium de una cuenta.' },
  { claves: ['POST /api/superadmin/racha'], titulo: 'Se ajustó la racha de un usuario', infinitivo: 'ajustar la racha', que: 'Un administrador le regaló o quitó días de racha a una cuenta.' },
  { claves: ['PUT /api/superadmin/legal/terminos'], titulo: 'Se actualizaron los términos y condiciones', infinitivo: 'guardar los términos y condiciones', que: 'Un administrador publicó una versión nueva de los términos.' },
  { claves: ['PUT /api/superadmin/planes/:codigo'], titulo: 'Se editó un plan', infinitivo: 'guardar el plan', que: 'Un administrador cambió el precio o los beneficios de un plan.' },
  { claves: ['POST /api/superadmin/ia/conocimiento'], titulo: 'Se subió un documento para la IA', infinitivo: 'subir el documento para la IA', que: 'Un administrador agregó un documento que Luki usa como conocimiento para responder.' },
  { claves: ['PATCH /api/superadmin/ia/conocimiento/:id'], titulo: 'Se editó un documento de la IA', infinitivo: 'editar el documento de la IA', que: 'Un administrador cambió un documento del conocimiento de Luki.' },
  { claves: ['DELETE /api/superadmin/ia/conocimiento/:id'], titulo: 'Se borró un documento de la IA', infinitivo: 'borrar el documento de la IA', que: 'Un administrador quitó un documento del conocimiento de Luki.' },
  // Lecturas: solo se anotan cuando fallan.
  { claves: ['GET /api/datos'], titulo: 'Cargó sus datos', infinitivo: 'cargar sus datos', que: 'La app pidió al servidor los datos de la persona.' },
  { claves: ['GET /api/mi-plan'], titulo: 'Consultó su plan', infinitivo: 'cargar su plan', que: 'La app preguntó qué plan tiene la persona y qué le queda del cupo.' },
  { claves: ['GET /api/mi-plan/regalo-premium'], titulo: 'Revisó si tiene Premium regalado', infinitivo: 'revisar si tiene Premium regalado', que: 'La app preguntó si hay días de Premium regalados por mostrar.' },
  { claves: ['GET /api/mis-permisos'], titulo: 'Consultó sus permisos', infinitivo: 'cargar sus permisos', que: 'La app preguntó qué puede hacer esta cuenta (rol y permisos).' },
  { claves: ['GET /api/asesor-ia/disponibilidad'], titulo: 'Revisó si el asesor está disponible', infinitivo: 'revisar si el asesor IA está disponible', que: 'La app preguntó si Luki puede responder ahora y cuánto cupo le queda.' },
  { claves: ['GET /api/asesor/conversaciones'], titulo: 'Abrió sus chats con Luki', infinitivo: 'cargar sus chats con Luki', que: 'La app pidió la lista de conversaciones con el asesor.' },
  { claves: ['GET /api/asesor/conversaciones/:id/mensajes'], titulo: 'Abrió un chat con Luki', infinitivo: 'cargar los mensajes del chat con Luki', que: 'La app pidió los mensajes de una conversación con el asesor.' },
  { claves: ['GET /api/asesor/memoria'], titulo: 'Vio lo que Luki recuerda', infinitivo: 'cargar lo que Luki recuerda', que: 'La app pidió los datos que Luki tiene guardados sobre la persona.' },
  { claves: ['GET /api/asesor/resumen-proactivo'], titulo: 'Cargó lo que Luki notó', infinitivo: 'cargar lo que Luki notó', que: 'La app pidió el resumen que Luki muestra al abrir el asesor.' },
  { claves: ['GET /api/atajos/llave'], titulo: 'Consultó su llave de atajos', infinitivo: 'cargar la llave de atajos', que: 'La app pidió la llave de los atajos del iPhone.' },
  { claves: ['GET /api/whatsapp/vinculo'], titulo: 'Consultó su WhatsApp', infinitivo: 'consultar el WhatsApp conectado', que: 'La app preguntó si la cuenta tiene un WhatsApp conectado al bot.' },
  { claves: ['GET /api/comprobantes-correo/destino'], titulo: 'Consultó su correo para comprobantes', infinitivo: 'cargar el correo para comprobantes', que: 'La app pidió la dirección a la que la persona reenvía sus comprobantes.' },
  { claves: ['GET /api/comprobantes-correo/:id/adjunto/:id'], titulo: 'Abrió el adjunto de un comprobante', infinitivo: 'abrir el adjunto del comprobante', que: 'La persona abrió el archivo de un comprobante que llegó por correo.' },
  { claves: ['GET /api/legal/terminos'], titulo: 'Leyó los términos', infinitivo: 'cargar los términos y condiciones', que: 'La app pidió el texto de los términos y condiciones.' },
];

const RUTA_POR_CLAVE = new Map(RUTAS.flatMap((r) => r.claves.map((c) => [c, r] as const)));
const RUTA_POR_NOMBRE = new Map(RUTAS.filter((r) => r.nombre).map((r) => [r.nombre!, r] as const));

const METODO_Y_RUTA = /^(GET|HEAD|POST|PUT|PATCH|DELETE) (\/\S*)$/;

const rutaGenerica = (metodo: string, ruta: string): Significado => {
  const zona = ruta.startsWith('/api/superadmin/') ? 'del panel de superadmin' : 'del servidor';
  const infinitivo = INFINITIVO_METODO[metodo] ?? 'usar';
  return {
    titulo: metodo === 'GET' ? `Consultó ${ruta}` : `Envió datos a ${ruta}`,
    infinitivo: `${infinitivo} en ${ruta}`,
    que: `Una llamada ${zona} (${metodo} ${ruta}) que todavía no tiene descripción en este panel.`,
  };
};

const significadoServidor = (base: string): Significado => {
  const porNombre = RUTA_POR_NOMBRE.get(base);
  if (porNombre) return porNombre;
  const m = METODO_Y_RUTA.exec(base);
  if (m) return RUTA_POR_CLAVE.get(`${m[1]} ${m[2]}`) ?? rutaGenerica(m[1]!, m[2]!);
  return { titulo: base, infinitivo: base.charAt(0).toLowerCase() + base.slice(1), que: `El servidor lo anotó como «${base}».` };
};

// ---------------------------------------------------------------------------
// Fallos: qué quiere decir el código de respuesta.

const NOMBRE_ESTADO: Record<number, string> = {
  200: 'Salió bien',
  201: 'Creado',
  204: 'Hecho',
  400: 'Petición inválida',
  401: 'Sin sesión válida',
  403: 'Sin permiso',
  404: 'No encontrado',
  408: 'Se agotó el tiempo',
  409: 'Choca con algo que ya existe',
  413: 'Demasiado grande',
  422: 'Datos que no pasan la validación',
  429: 'Demasiadas peticiones o cupo agotado',
  500: 'Error interno del servidor',
  502: 'Falló un servicio externo',
  503: 'Servicio no disponible',
  504: 'Un servicio externo no respondió a tiempo',
};

export const nombreEstado = (estado: number): string =>
  NOMBRE_ESTADO[estado]
  ?? (estado >= 500 ? 'Error del servidor' : estado >= 400 ? 'Rechazado' : estado >= 200 && estado < 300 ? 'Salió bien' : 'Otro');

const significadoEstado = (estado: number | null): string => {
  if (estado === null) return 'La petición salió pero nunca llegó respuesta: conexión inestable, el celular cambió de red o el servidor tardó demasiado. La persona pudo ver que no cargaba o que no se guardaba.';
  if (estado === 401) return 'La sesión venció o no se mandó. Normalmente se arregla sola al renovar la sesión o volviendo a entrar.';
  if (estado === 403) return 'Las reglas de seguridad no dejaron hacerlo: la cuenta no tiene permiso o la fila no es suya.';
  if (estado === 404) return 'Se pidió algo que no existe (ya se borró, o la ruta o la tabla no están en producción).';
  if (estado === 409) return 'Chocó con datos que ya existían (por ejemplo, un registro duplicado).';
  if (estado === 413) return 'El archivo o el mensaje superó el tamaño permitido.';
  if (estado === 429) return 'Se pasó del límite: el cupo de IA de su plan o demasiadas peticiones seguidas.';
  if (estado === 400 || estado === 422) return 'El servidor rechazó los datos que llegaron (faltaba algo o venía con un formato que no espera).';
  if (estado >= 500) return 'Falló nuestro servidor o un servicio del que depende (Supabase, la IA, la pasarela de pago). La persona no pudo terminar la acción.';
  return `Respondió con el código ${estado}.`;
};

/** Códigos que en una ruta concreta quieren decir otra cosa que lo de siempre. */
const ESTADOS_POR_RUTA: Record<string, Record<number, string>> = {
  '/api/atajo/movimiento': {
    401: 'El atajo mandó una llave revocada o que no existe. No se arregla solo: hay que reinstalar el atajo con una llave vigente (Ajustes → Atajos). La segunda línea del mensaje dice el motivo exacto.',
    503: 'Supabase no respondió al revisar la llave del atajo. Es pasajero: el atajo puede volver a intentarlo en un minuto.',
  },
};

// ---------------------------------------------------------------------------
// Desde qué app llegó (ver src/lib/clienteApp.ts).

interface Cliente {
  corto: string;
  largo: string;
  /** Para «Abrió LukApp …». */
  abrio?: string;
}

const CLIENTES: Record<string, Cliente> = {
  'android-play': { corto: 'App de Play Store', largo: 'La app de Android descargada de Play Store', abrio: 'desde la app de Play Store' },
  'app-expo': { corto: 'App vieja (Expo)', largo: 'La versión anterior de la app móvil (Expo), que ya no se publica', abrio: 'desde la app vieja (Expo)' },
  webview: { corto: 'Navegador de otra app', largo: 'El navegador que trae otra app (Instagram, Facebook, TikTok…), no LukApp instalada', abrio: 'desde el navegador de otra app' },
  'pwa-movil': { corto: 'PWA · celular', largo: 'La PWA instalada en el celular (el ícono de LukApp en la pantalla de inicio)', abrio: 'desde la PWA' },
  'pwa-tablet': { corto: 'PWA · tablet', largo: 'La PWA instalada en una tablet', abrio: 'desde la PWA' },
  'pwa-escritorio': { corto: 'PWA · computador', largo: 'La PWA instalada en el computador', abrio: 'desde la PWA' },
  'web-movil': { corto: 'Navegador · celular', largo: 'Una pestaña del navegador del celular', abrio: 'en el navegador' },
  'web-tablet': { corto: 'Navegador · tablet', largo: 'Una pestaña del navegador de una tablet', abrio: 'en el navegador' },
  'web-escritorio': { corto: 'Navegador · computador', largo: 'Una pestaña del navegador del computador', abrio: 'en el navegador' },
  movil: { corto: 'Celular', largo: 'Un celular (no se sabe si desde la PWA o el navegador)' },
  tablet: { corto: 'Tablet', largo: 'Una tablet (no se sabe si desde la PWA o el navegador)' },
  escritorio: { corto: 'Computador', largo: 'Un computador (no se sabe si desde la PWA o el navegador)' },
  // Eventos anteriores a v12.6.0: la app vieja y el navegador de otra app salían igual.
  'android-app': { corto: 'WebView de Android', largo: 'Una WebView de Android: la app vieja (Expo) o el navegador de otra app; antes de v12.6.0 no se distinguían' },
};

const apertura = (s: Significado, dispositivo: string | null): ExplicacionEvento => {
  const donde = dispositivo ? CLIENTES[dispositivo]?.abrio : undefined;
  const aviso = dispositivo
    ? ''
    : ' No dice desde qué app porque se anotó antes de v12.6.0; hasta esa versión, la app de Play Store ni siquiera anotaba sus aperturas.';
  return { titulo: donde ? `${s.titulo} ${donde}` : s.titulo, queHizo: `${s.que}${aviso}` };
};

// ---------------------------------------------------------------------------

const PATRON_TABLA = /^(Guardó|Editó|Eliminó) · ([\w-]+)$/;
const PATRON_RPC = /^Ejecutó · ([\w-]+)$/;
const PATRON_FALLO_APP = /^Falló ([A-Z]+) (.+)$/;
const PATRON_SIN_RESPUESTA = /^Sin respuesta de ([A-Z]+) (.+)$/;
const PATRON_AUTH_RECHAZADA = /^Autenticación rechazada \((.+)\)$/;
const PATRON_PANTALLA = /^Pantalla caída(?: \((.+)\))?$/;
const PATRON_FALLO_SERVIDOR = /^Falló: (.+)$/;

/** Lo que se intentó en una petición fallida de la app, según su ruta. */
const intentoApp = (metodo: string, nombre: string, ruta: string | null): Significado => {
  if (ruta?.startsWith('/rest/v1/rpc/') || (!ruta && RPCS[nombre])) return rpc(nombre);
  if (ruta?.startsWith('/storage/v1/')) {
    return {
      titulo: `Archivos de «${nombre}»`,
      infinitivo: `${INFINITIVO_METODO[metodo] ?? 'usar'} archivos de «${nombre}»`,
      que: `Una petición al almacenamiento de archivos «${nombre}».`,
    };
  }
  if (ruta?.startsWith('/rest/v1/') || TABLAS[nombre]) {
    const t = tabla(nombre);
    const infinitivo = INFINITIVO_METODO[metodo] ?? 'usar';
    return { titulo: t.cosa, infinitivo: `${infinitivo} ${t.cosa}`, que: `Se intentó ${infinitivo} ${t.que}.` };
  }
  return { titulo: nombre, infinitivo: `usar ${nombre}`, que: `Una petición a Supabase (${metodo} ${nombre}).` };
};

const fallo = (titulo: string, queHizo: string, estado: number | null, extra?: string): ExplicacionEvento => ({
  titulo,
  queHizo,
  queSignifica: extra ?? significadoEstado(estado),
});

export const explicarEvento = (e: Evento): ExplicacionEvento => {
  const accion = e.accion.trim();
  let m: RegExpExecArray | null;

  if (e.tipo === 'error') {
    if (accion === 'Error de JavaScript') {
      return fallo('Error en el código de la app', 'Algo del código de LukApp se rompió mientras la persona la usaba.', null,
        'La pantalla pudo seguir funcionando o quedarse a medias. El mensaje y las primeras líneas de abajo dicen en qué archivo pasó.');
    }
    if (accion === 'Promesa rechazada sin manejar') {
      return fallo('Error en una tarea en segundo plano', 'Una tarea que la app hacía por detrás (cargar, guardar, calcular) falló y nadie atrapó el error.', null,
        'Muchas veces la persona no lo nota; otras, algo se queda sin cargar o sin guardar. El mensaje de abajo dice qué falló.');
    }
    if ((m = PATRON_PANTALLA.exec(accion))) {
      const donde = m[1] ? `la pantalla «${m[1]}»` : 'una pantalla';
      return fallo(m[1] ? `Se cayó la pantalla «${m[1]}»` : 'Se cayó una pantalla', `Un error rompió ${donde} y LukApp mostró «Algo no salió como esperábamos» en su lugar.`, null,
        'La persona vio la pantalla de error y tuvo que reintentar o recargar. Es de los fallos más visibles: vale la pena revisarlo.');
    }
    if (accion === 'Inicio de sesión rechazado') {
      return fallo('No pudo iniciar sesión', 'Intentó entrar a su cuenta y no se pudo.', e.estado,
        'Lo más común: contraseña equivocada, correo sin confirmar o demasiados intentos seguidos. El mensaje de abajo dice cuál fue.');
    }
    if ((m = PATRON_AUTH_RECHAZADA.exec(accion))) {
      const a = AUTH_RECHAZADA[m[1]!];
      return fallo(a?.titulo ?? `Se rechazó una petición de cuenta (${m[1]})`, a?.que ?? `Supabase Auth rechazó una petición de «${m[1]}».`, e.estado);
    }
    if ((m = PATRON_SIN_RESPUESTA.exec(accion))) {
      const s = intentoApp(m[1]!, m[2]!, e.ruta);
      return fallo(`Sin respuesta al ${s.infinitivo}`, s.que, null);
    }
    if ((m = PATRON_FALLO_APP.exec(accion))) {
      const s = intentoApp(m[1]!, m[2]!, e.ruta);
      return fallo(`No se pudo ${s.infinitivo}`, s.que, e.estado);
    }
    if ((m = PATRON_FALLO_SERVIDOR.exec(accion))) {
      const s = significadoServidor(m[1]!);
      const propio = e.ruta && e.estado !== null ? ESTADOS_POR_RUTA[e.ruta]?.[e.estado] : undefined;
      return fallo(`No se pudo ${s.infinitivo}`, s.que, e.estado, propio);
    }
    return fallo(accion, `Se anotó como «${accion}».`, e.estado);
  }

  if ((m = PATRON_TABLA.exec(accion))) {
    const t = tabla(m[2]!);
    return { titulo: `${m[1]} ${t.cosa}`, queHizo: VERBOS_TABLA[m[1]!]!(t) };
  }
  if ((m = PATRON_RPC.exec(accion))) {
    const s = rpc(m[1]!);
    return { titulo: s.titulo, queHizo: s.que };
  }
  if (AUTH[accion]) return { titulo: accion, queHizo: AUTH[accion] };
  const s = significadoServidor(accion);
  if (e.ruta === '/api/registrar-ultimo-acceso') return apertura(s, e.dispositivo ?? null);
  return { titulo: s.titulo, queHizo: s.que };
};

// ---------------------------------------------------------------------------
// Búsqueda: lo que se lee en pantalla no es lo que está guardado. Quien busca
// «movimientos» quiere las filas «Guardó · transacciones»; esto le dice al
// servidor qué nombres técnicos buscar además de lo escrito.

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Cada texto legible con el nombre técnico que lo encuentra en `accion` o `ruta`. */
const INDICE_BUSQUEDA: readonly { legible: string; tecnico: string }[] = [
  ...Object.entries(TABLAS).map(([nombre, t]) => ({ legible: t.cosa, tecnico: nombre })),
  ...Object.entries(RPCS).flatMap(([nombre, r]) => [r.titulo, r.infinitivo].map((legible) => ({ legible, tecnico: nombre }))),
  ...RUTAS.flatMap((r) => {
    // Las rutas con `:id` se buscan por lo que va antes: los dos puntos no pasan la limpieza del servidor.
    const tecnicos = r.nombre ? [r.nombre] : r.claves.map((c) => c.split(' ')[1]!.split('/:')[0]!);
    return [r.titulo, r.infinitivo].flatMap((legible) => tecnicos.map((tecnico) => ({ legible, tecnico })));
  }),
  ...Object.entries(AUTH_RECHAZADA).map(([nombre, a]) => ({ legible: a.titulo, tecnico: nombre })),
  { legible: 'No pudo iniciar sesión', tecnico: 'Inicio de sesión rechazado' },
  { legible: 'Error en el código de la app', tecnico: 'Error de JavaScript' },
  { legible: 'Error en una tarea en segundo plano', tecnico: 'Promesa rechazada sin manejar' },
  { legible: 'Se cayó una pantalla', tecnico: 'Pantalla caída' },
].map(({ legible, tecnico }) => ({ legible: sinTildes(legible), tecnico }));

/** Nombres técnicos que corresponden a lo escrito. Vacío si no hay ninguno o si es muy corto. */
export const nombresTecnicos = (texto: string, maximo = 15): string[] => {
  const buscado = sinTildes(texto.trim());
  if (buscado.length < 3) return [];
  const encontrados = new Set<string>();
  for (const { legible, tecnico } of INDICE_BUSQUEDA) {
    if (legible.includes(buscado) && !sinTildes(tecnico).includes(buscado)) encontrados.add(tecnico);
  }
  return [...encontrados].slice(0, maximo);
};

// ---------------------------------------------------------------------------
// Datos de contexto que salen en la fila y en el detalle.

/** Cómo se llama cada tipo de app en los filtros y las tarjetas. */
export const NOMBRE_GRUPO_APP: Record<GrupoApp, string> = {
  play: 'Play Store',
  pwa: 'PWA',
  navegador: 'Navegador',
  'otra-app': 'Navegador de otra app',
};

/** Desde qué app, en corto: «App de Play Store», «PWA · celular». */
export const lugarCorto = (e: Pick<EventoRegistro, 'origen' | 'dispositivo'>): string =>
  (e.dispositivo && CLIENTES[e.dispositivo]?.corto) || (e.origen === 'servidor' ? 'Servidor' : 'App');

/** Desde qué app, explicado. */
export const lugarLargo = (e: Pick<EventoRegistro, 'origen' | 'dispositivo'>): string =>
  (e.dispositivo && CLIENTES[e.dispositivo]?.largo)
  || (e.origen === 'servidor'
    ? 'No se sabe: la petición no dijo desde qué app llegó (un aviso automático, como el de un pago, o un evento anterior a v12.6.0)'
    : 'La app web');

/** Quién dejó la fila en el registro. */
export const anotadoPor = (e: Pick<EventoRegistro, 'origen'>): string =>
  e.origen === 'servidor'
    ? 'El servidor de LukApp, al recibir la petición'
    : 'La app web, desde el equipo de la persona';

/** Cuánto tardó, con una pista de si es mucho: «843 ms · normal». */
export const duracionLegible = (ms: number): string => {
  const valor = ms < 1000 ? `${ms} ms` : `${(ms / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} s`;
  const ritmo = ms < 400 ? 'rápido' : ms < 1500 ? 'normal' : ms < 4000 ? 'lento' : 'muy lento';
  return `${valor} · ${ritmo}`;
};
