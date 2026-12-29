/**
 * Rutas de la cuenta de cada persona: borrar la cuenta, contraseña, apodo,
 * último acceso, comprobantes por correo, avisos de racha y atajos de iPhone.
 */
import { RUTA_REPORTE_ASESOR } from '../../src/lib/reporteAsesor.ts';
import { Router } from 'express';
import { CUENTA_DEMO, clienteAdmin, contextoDe, exigirUsuario, fechaBogotaHoy, rateLimiter, registrarAuditoria } from '../nucleo.ts';
import { type DestinoAviso, cronAutorizado, enviarAvisosRacha } from '../avisosRacha.ts';
import { esUltimoAdmin } from '../superadmin.ts';
import express from 'express';
import { type CategoriaPropia, type CuerpoAtajo, type MovimientoPrevio, type MovimientoReciente, MINUTOS_GEMELO, buscarGemelo, categoriaPorHistorial, generarLlave, hashLlave, idDesdeClaveIdempotencia, llaveDeCabecera, mensajeDeError, mensajeDeOmision, mensajeDeRegistro, motivoLlaveRechazada, movimientoDesdeAtajo, nombreDeCategoria, normalizarMensajeBancolombia, normalizarNotificacionNequi, pareceAvisoDelBanco, pistaDeLlave, resolverCategoria, seleccionarCuentaDeBanco, seleccionarCuentaNequi } from '../atajos.ts';
import { randomUUID } from 'node:crypto';
import { validarApodo } from '../../src/lib/apodo.ts';
import { validarFirmaWebhookResend } from '../firmaWebhookResend.ts';
import { NOTA_REGISTRO, QUIEN_REGISTRO, responderFalloInterno } from '../registroEventos.ts';

export const rutasCuenta = Router();

// ----------------------------------------------------------------------
// COMPROBANTES POR CORREO
// Cada usuario recibe un alias aleatorio; el webhook solo guarda metadatos y
// procedencia. Nunca convierte un adjunto en movimiento sin revisión humana.
// ----------------------------------------------------------------------
rutasCuenta.post('/api/comprobantes-correo/webhook', async (req, res) => {
  if (!validarFirmaWebhookResend({
    secreto: process.env.RESEND_WEBHOOK_SECRET,
    id: req.get('svix-id'),
    marcaTiempo: req.get('svix-timestamp'),
    firmas: req.get('svix-signature'),
    cuerpo: (req as express.Request & { rawBody?: Buffer }).rawBody,
  })) return res.status(401).json({ error: 'Firma de correo inválida.' });
  const evento = req.body as {
    type?: string;
    data?: { email_id?: string; message_id?: string; from?: string; to?: string[]; subject?: string;
      created_at?: string; attachments?: Array<{ id?: string; filename?: string; content_type?: string }> };
  };
  if (evento.type !== 'email.received') return res.status(200).json({ ok: true, ignorado: true });
  const cliente = clienteAdmin();
  if (!cliente) return res.status(503).json({ error: 'Servicio de correo no disponible.' });
  const dato = evento.data;
  if (!dato?.email_id || !dato.message_id || !Array.isArray(dato.to)) return res.status(400).json({ error: 'El correo recibido está incompleto.' });
  const dominio = process.env.COMPROBANTES_EMAIL_DOMINIO?.trim().toLowerCase();
  if (!dominio) return res.status(503).json({ error: 'La recepción de comprobantes no está configurada.' });
  const destinos = dato.to.map((correo) => correo.trim().toLowerCase());
  const direccion = destinos.find((correo) => correo.endsWith(`@${dominio}`));
  const alias = direccion?.split('@')[0];
  if (alias && !/^[0-9a-f-]{36}$/.test(alias)) return res.status(200).json({ ok: true, ignorado: true });
  if (!alias) return res.status(200).json({ ok: true, ignorado: true });
  try {
    const { data: destino, error: errorDestino } = await cliente.from('comprobantes_correo_destinos')
      .select('user_id').eq('alias', alias).maybeSingle();
    if (errorDestino) throw errorDestino;
    if (!destino) return res.status(200).json({ ok: true, ignorado: true });
    const adjuntos = (dato.attachments ?? []).slice(0, 12).map((archivo) => ({
      id: String(archivo.id ?? '').slice(0, 120),
      nombre: String(archivo.filename ?? 'comprobante').replace(/[\\/\\\\\\x00-\\x1f]/g, '_').slice(0, 180),
      tipo: String(archivo.content_type ?? 'application/octet-stream').slice(0, 120),
    }));
    const { error } = await cliente.from('comprobantes_correo').upsert({
      user_id: destino.user_id,
      resend_email_id: dato.email_id,
      message_id: dato.message_id,
      remitente: String(dato.from ?? '').slice(0, 320),
      destinatario: direccion ?? '',
      asunto: String(dato.subject ?? '').slice(0, 300),
      recibido_en: dato.created_at ?? new Date().toISOString(),
      adjuntos,
    }, { onConflict: 'message_id', ignoreDuplicates: true });
    if (error) throw error;
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('[comprobantes-correo] No se pudo registrar el correo:', error instanceof Error ? error.message : error);
    return res.status(500).json({ error: 'No se pudo registrar el comprobante.' });
  }
});

rutasCuenta.get('/api/comprobantes-correo/destino', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Inicia sesión para consultar tu correo de comprobantes.' });
  const dominio = process.env.COMPROBANTES_EMAIL_DOMINIO?.trim().toLowerCase();
  if (!dominio) return res.status(503).json({ error: 'La recepción por correo todavía no está configurada.' });
  const cliente = clienteAdmin();
  if (!cliente) return res.status(503).json({ error: 'Servicio de correo no disponible.' });
  try {
    const acceso = await exigirUsuario(cliente, token);
    if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });
    const { data, error } = await cliente.from('comprobantes_correo_destinos')
      .upsert({ user_id: acceso.userId }, { onConflict: 'user_id' })
      .select('alias').single();
    if (error) throw error;
    return res.json({ direccion: `${data.alias}@${dominio}` });
  } catch (error) {
    console.error('[comprobantes-correo] No se pudo crear el destino:', error instanceof Error ? error.message : error);
    return res.status(500).json({ error: 'No se pudo preparar tu dirección de comprobantes.' });
  }
});

rutasCuenta.get('/api/comprobantes-correo/:id/adjunto/:adjuntoId', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Inicia sesión para abrir el adjunto.' });
  const llaveCorreo = process.env.RESEND_API_KEY;
  if (!llaveCorreo) return res.status(503).json({ error: 'La descarga de adjuntos no está configurada.' });
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.adjuntoId)) {
    return res.status(400).json({ error: 'El adjunto no es válido.' });
  }
  const cliente = clienteAdmin();
  if (!cliente) return res.status(503).json({ error: 'Servicio de correo no disponible.' });
  try {
    const acceso = await exigirUsuario(cliente, token);
    if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });
    const { data: comprobante, error: errorComprobante } = await cliente.from('comprobantes_correo')
      .select('resend_email_id,adjuntos').eq('id', req.params.id).eq('user_id', acceso.userId).maybeSingle();
    if (errorComprobante) throw errorComprobante;
    if (!comprobante) return res.status(404).json({ error: 'No encontramos ese comprobante en tu cuenta.' });
    const adjuntos = Array.isArray(comprobante.adjuntos) ? comprobante.adjuntos as Array<{ id?: string }> : [];
    if (!adjuntos.some((archivo) => archivo.id === req.params.adjuntoId)) {
      return res.status(404).json({ error: 'Ese archivo no pertenece al comprobante.' });
    }
    const respuesta = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(comprobante.resend_email_id)}/attachments`, {
      headers: { authorization: `Bearer ${llaveCorreo}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) throw new Error(`Resend respondió ${respuesta.status} al buscar el adjunto.`);
    const resultado = await respuesta.json() as { data?: Array<{ id?: string; filename?: string; content_type?: string; size?: number; download_url?: string; expires_at?: string }> };
    const archivo = resultado.data?.find((candidato) => candidato.id === req.params.adjuntoId);
    if (!archivo?.download_url || !archivo.expires_at) return res.status(404).json({ error: 'El archivo ya no está disponible para descargar.' });
    if (!/\.(pdf|jpe?g|png|webp|tiff?|csv|xlsx)$/i.test(archivo.filename ?? '')) {
      return res.status(415).json({ error: 'Este archivo no es compatible con el importador de LukApp.' });
    }
    if (Number(archivo.size) > 4 * 1024 * 1024) return res.status(413).json({ error: 'El adjunto supera el límite de 4 MB del importador.' });
    const url = new URL(archivo.download_url);
    if (url.protocol !== 'https:' || url.hostname !== 'inbound-cdn.resend.com') {
      return res.status(502).json({ error: 'El enlace seguro del adjunto no es válido.' });
    }
    return res.json({ url: url.toString(), nombre: String(archivo.filename ?? 'comprobante').slice(0, 180), vence: archivo.expires_at });
  } catch (error) {
    console.error('[comprobantes-correo] No se pudo preparar el adjunto:', error instanceof Error ? error.message : error);
    return res.status(502).json({ error: 'No se pudo preparar la descarga del comprobante.' });
  }
});

// ----------------------------------------------------------------------
// ENDPOINT: Registrar apertura de LukApp
// Solo escribe la fila ligada al token recibido; el id nunca viene del cliente
// ni se puede sustituir por el de otra persona.
// ----------------------------------------------------------------------
rutasCuenta.post('/api/registrar-ultimo-acceso', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authorization header' });

  const cliente = clienteAdmin();
  if (!cliente) return res.status(500).json({ error: 'Falta configurar SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY' });

  try {
    const acceso = await exigirUsuario(cliente, token);
    if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

    const { error } = await cliente
      .from('perfiles')
      .update({ ultimo_acceso_app_at: new Date().toISOString() })
      .eq('id', acceso.userId);
    // Si la migración todavía no llegó a producción no devolvemos 500: la
    // apertura de finanzas sigue funcionando y el panel usa Auth como respaldo.
    if (error?.code === '42703') return res.status(204).end();
    if (error) throw error;
    return res.status(204).end();
  } catch (error: any) {
    console.warn('No se pudo registrar el último acceso:', error.message || error);
    return res.status(500).json({ error: 'No se pudo registrar el último acceso.' });
  }
});

// ----------------------------------------------------------------------
// ENDPOINT: Aviso push antes de perder la racha
// Lo dispara un cron externo (Render Cron Job, cron-job.org...) hacia las
// 7 pm de Bogotá con el secreto en `x-cron-secret`. La función SQL decide a
// quién avisar y marca el aviso del día, así que llamarlo dos veces no
// duplica notificaciones.
// ----------------------------------------------------------------------
rutasCuenta.post('/api/racha/avisos', async (req, res) => {
  if (!cronAutorizado(req.headers['x-cron-secret'], process.env.CRON_SECRET)) {
    return res.status(401).json({ error: 'No autorizado' });
  }
  const llavePrivada = process.env.VAPID_PRIVATE_KEY?.trim();
  const llavePublica = process.env.VITE_VAPID_PUBLIC_KEY?.trim();
  if (!llavePrivada || !llavePublica) {
    return res.status(500).json({ error: 'Faltan las llaves VAPID para enviar notificaciones.' });
  }
  const cliente = clienteAdmin();
  if (!cliente) return res.status(500).json({ error: 'Falta configurar SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY' });

  try {
    // El nombre va en una variable para que TypeScript no exija los tipos de un
    // paquete que solo este endpoint usa.
    const nombreModulo = 'web-push';
    const webpush = (await import(nombreModulo)).default as {
      setVapidDetails: (asunto: string, publica: string, privada: string) => void;
      sendNotification: (suscripcion: unknown, carga: string, opciones: { TTL: number; urgency: 'high' }) => Promise<unknown>;
    };
    webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || 'mailto:soporte@lukapp.app', llavePublica, llavePrivada);

    const { data, error } = await cliente.rpc('usuarios_racha_en_riesgo');
    if (error) throw error;
    const destinos = (data ?? []) as DestinoAviso[];

    // «Tu racha se apaga hoy» deja de ser verdad a la medianoche: quien tenga el
    // celular apagado no debe recibirlo al otro día, cuando ya la perdió.
    const finDelDia = Date.parse(`${fechaBogotaHoy()}T23:59:59-05:00`);
    const opciones = { TTL: Math.max(60, Math.floor((finDelDia - Date.now()) / 1000)), urgency: 'high' } as const;

    const resultado = await enviarAvisosRacha(
      destinos,
      async (destino, carga) => { await webpush.sendNotification(destino.suscripcion, JSON.stringify(carga), opciones); },
      async (destino) => {
        await cliente.from('suscripciones_push').delete().eq('user_id', destino.user_id).eq('endpoint', destino.endpoint);
      },
    );
    return res.json({ destinatarios: destinos.length, ...resultado });
  } catch (error: any) {
    console.error('No se pudieron enviar los avisos de racha:', error?.message || error);
    return res.status(500).json({ error: 'No se pudieron enviar los avisos de racha.' });
  }
});

// ----------------------------------------------------------------------
// ENDPOINT: Eliminar Mi Propia Cuenta
//
// Distinto de /api/eliminar-usuario: ese es para que un admin borre a OTRO
// usuario y por diseño rechaza borrarse a sí mismo (motivoParaNoBorrar). Este
// es lo opuesto -- cualquiera con sesión puede borrar SU PROPIA cuenta, así
// que usa exigirUsuario y no exigirPermiso/exigirAdmin. La única guarda que
// sí se reusa es la de no dejar el sistema sin ningún administrador.
// ----------------------------------------------------------------------
rutasCuenta.post('/api/mi-cuenta/eliminar', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authorization header' });

  const cliente = clienteAdmin();
  if (!cliente) {
    return res.status(500).json({ error: 'Falta configurar SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY' });
  }

  try {
    const acceso = await exigirUsuario(cliente, token);
    if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

    if (acceso.email.toLowerCase() === CUENTA_DEMO) {
      return res.status(403).json({ error: 'La cuenta de demostración no se puede eliminar.' });
    }

    const ctx = await contextoDe(cliente, acceso.userId);
    if (esUltimoAdmin(ctx)) {
      return res.status(400).json({
        error: 'Eres el único administrador. Asigna otro admin antes de eliminar tu cuenta.',
      });
    }

    // Lo hablado con el asesor y el correo del registro de actividad no caen en
    // cascada (quedan con el usuario en blanco), así que se quitan a mano antes
    // de borrar la cuenta: la promesa es borrar todos los datos.
    const { error: errorIA } = await cliente.from('telemetria_ia').delete().eq('usuario_id', acceso.userId);
    if (errorIA) throw errorIA;
    // Los reportes de respuestas de Luki llevan lo que la persona preguntó.
    const { error: errorReportes } = await cliente.from('registro_eventos').delete().eq('usuario_id', acceso.userId).eq('ruta', RUTA_REPORTE_ASESOR);
    if (errorReportes) throw errorReportes;
    const { error: errorEventos } = await cliente.from('registro_eventos').update({ usuario_email: null }).eq('usuario_id', acceso.userId);
    if (errorEventos) throw errorEventos;

    // Borra la cuenta de auth; perfiles y el resto de tus datos se van solos
    // por `on delete cascade` contra auth.users.
    const { error } = await cliente.auth.admin.deleteUser(acceso.userId);
    if (error) throw error;

    // Sin `actorId`: la columna apunta a auth.users y esa fila ya no existe, así
    // que el borrado nunca quedaba anotado.
    await registrarAuditoria(cliente, acceso.email, 'Eliminó su propia cuenta', acceso.userId);

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('Error eliminando cuenta propia:', error);
    return responderFalloInterno(res, error, 'No se pudo eliminar tu cuenta. Intenta de nuevo en un momento.');
  }
});

// La contraseña nunca llega a la API ni se almacena en el historial. El
// navegador la actualiza directamente con Supabase y esta ruta deja constancia
// del evento una vez que el cambio fue aceptado.
rutasCuenta.post('/api/mi-cuenta/contrasena-cambiada', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authorization header' });

  const cliente = clienteAdmin();
  if (!cliente) return res.status(500).json({ error: 'Falta configuración de Supabase' });

  const acceso = await exigirUsuario(cliente, token);
  if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

  await registrarAuditoria(cliente, acceso.email, 'Cambió su contraseña', acceso.email, undefined, acceso.userId);
  return res.status(200).json({ success: true });
});

// El apodo se cambia aquí y no con un UPDATE desde el navegador: así pasan
// las reglas de validarApodo (nombres reservados incluidos) y queda auditado.
rutasCuenta.post('/api/mi-cuenta/apodo', rateLimiter(10, 60_000), async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Inicia sesión para cambiar tu nombre.' });
  const cliente = clienteAdmin();
  if (!cliente) return res.status(503).json({ error: 'No se pudo cambiar tu nombre. Inténtalo de nuevo.' });

  const acceso = await exigirUsuario(cliente, token);
  if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

  const validacion = validarApodo(req.body?.apodo);
  if ('error' in validacion) return res.status(400).json({ error: validacion.error });
  const { apodo } = validacion;

  const { data: anterior } = await cliente.from('perfiles').select('usuario').eq('id', acceso.userId).maybeSingle();
  if (anterior?.usuario === apodo) return res.status(200).json({ ok: true, apodo });

  // El índice único es quien manda; esta consulta solo da un mensaje claro
  // antes de chocar. Se excluye a la persona para que pueda cambiar mayúsculas.
  const { data: ocupado } = await cliente
    .from('perfiles')
    .select('id')
    .ilike('usuario', apodo.replace(/[\\%_]/g, (caracter) => `\\${caracter}`))
    .neq('id', acceso.userId)
    .limit(1);
  if (ocupado && ocupado.length > 0) return res.status(409).json({ error: 'Ese nombre ya lo tiene otra persona. Prueba con otro.' });

  const { error } = await cliente.from('perfiles').update({ usuario: apodo }).eq('id', acceso.userId);
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Ese nombre ya lo tiene otra persona. Prueba con otro.' });
    console.error('[apodo] No se pudo actualizar:', error.message);
    return res.status(500).json({ error: 'No se pudo cambiar tu nombre. Inténtalo de nuevo.' });
  }

  await registrarAuditoria(cliente, acceso.email, 'Cambió su nombre de usuario', acceso.email, `${anterior?.usuario ?? '(sin nombre)'} → ${apodo}`, acceso.userId);
  return res.status(200).json({ ok: true, apodo });
});

// ----------------------------------------------------------------------
// REGISTRO AUTOMÁTICO: llaves para que un Atajo de iOS anote un gasto solo.
//
// Dos familias de ruta muy distintas conviven aquí:
//
//   /api/atajos/llave*    — las administra el DUEÑO, con su sesión de Supabase
//                            de siempre (Authorization: Bearer <access_token>).
//   /api/atajo/movimiento — la llama el TELÉFONO, sin sesión: se autentica con
//                            la llave misma, que es su única credencial.
//
// Por eso este segundo grupo no pasa por `exigirUsuario`: no hay JWT de
// Supabase que exigir, la llave hace ese papel.
// ----------------------------------------------------------------------

rutasCuenta.post('/api/atajos/llave', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authorization header' });

  const cliente = clienteAdmin();
  if (!cliente) return res.status(500).json({ error: 'Falta configurar Supabase en el servidor' });

  try {
    const acceso = await exigirUsuario(cliente, token);
    if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

    const etiqueta =
      typeof req.body?.etiqueta === 'string' && req.body.etiqueta.trim()
        ? req.body.etiqueta.trim().slice(0, 60)
        : 'Mi iPhone';

    const llave = generarLlave();
    const { error } = await cliente.from('llaves_atajo').insert({
      id: randomUUID(),
      user_id: acceso.userId,
      hash: hashLlave(llave),
      pista: pistaDeLlave(llave),
      etiqueta,
    });
    if (error) throw error;

    // Única vez que la llave existe en texto plano fuera de la memoria del
    // teléfono que la va a guardar: el servidor solo guardó su hash, así que
    // si esta respuesta se pierde, la única salida es revocar y crear otra.
    return res.status(200).json({ llave, pista: pistaDeLlave(llave), etiqueta });
  } catch (error: any) {
    console.error('Error creando llave de atajo:', error);
    return responderFalloInterno(res, error, 'No se pudo crear la llave del atajo. Intenta de nuevo en un momento.');
  }
});

rutasCuenta.get('/api/atajos/llave', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authorization header' });

  const cliente = clienteAdmin();
  if (!cliente) return res.status(500).json({ error: 'Falta configurar Supabase en el servidor' });

  try {
    const acceso = await exigirUsuario(cliente, token);
    if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

    const { data, error } = await cliente
      .from('llaves_atajo')
      .select('id, pista, etiqueta, creada_en, usada_en, revocada_en')
      .eq('user_id', acceso.userId)
      .order('creada_en', { ascending: false });
    if (error) throw error;

    return res.status(200).json({ llaves: data ?? [] });
  } catch (error: any) {
    console.error('Error listando llaves de atajo:', error);
    return responderFalloInterno(res, error, 'No se pudo consultar la llave del atajo. Intenta de nuevo en un momento.');
  }
});

rutasCuenta.post('/api/atajos/revocar', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No authorization header' });

  const cliente = clienteAdmin();
  if (!cliente) return res.status(500).json({ error: 'Falta configurar Supabase en el servidor' });

  try {
    const acceso = await exigirUsuario(cliente, token);
    if ('error' in acceso) return res.status(acceso.status).json({ error: acceso.error });

    const id = typeof req.body?.id === 'string' ? req.body.id : '';
    if (!id) return res.status(400).json({ error: 'Falta el id de la llave' });

    // El `eq('user_id', ...)` es lo que impide que alguien revoque la llave de
    // otro adivinando su id: sin sesión válida de ESE dueño, la fila no
    // aparece y no pasa nada, en vez de un error que confirme que el id existe.
    const { error } = await cliente
      .from('llaves_atajo')
      .update({ revocada_en: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', acceso.userId)
      .is('revocada_en', null);
    if (error) throw error;

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('Error revocando llave de atajo:', error);
    return responderFalloInterno(res, error, 'No se pudo revocar la llave del atajo. Intenta de nuevo en un momento.');
  }
});

rutasCuenta.post('/api/atajo/movimiento', async (req, res) => {
  // Toda respuesta lleva `mensaje`: es la línea que el Atajo enseña en la
  // notificación. Sin ella, un rechazo se veía como «no pasó nada».
  // `estado` es texto llano a propósito: en Atajos comparar un texto con «es»
  // es un paso; comparar un booleano de JSON depende del idioma del teléfono.
  const fallar = (status: number, error: string, extra: { pedir_datos?: boolean } = {}) =>
    res.status(status).json({
      success: false,
      estado: extra.pedir_datos ? 'pedir_datos' : 'error',
      error,
      mensaje: mensajeDeError(error),
      ...extra,
    });

  // Un aviso que no es un movimiento (código, promoción) llega con cada
  // notificación del banco: se responde sin mensaje para que el atajo calle.
  const omitir = (error: string, motivo: 'ignorar' | 'omitir') =>
    res.status(200).json({
      success: false,
      estado: motivo === 'ignorar' ? 'ignorado' : 'omitido',
      error,
      mensaje: motivo === 'ignorar' ? '' : mensajeDeOmision(error),
    });

  const llave =
    llaveDeCabecera(req.headers.authorization) ||
    llaveDeCabecera(req.headers['x-api-key'] as string | undefined);

  if (!llave) return fallar(401, 'Falta la llave. Pégala en el atajo, en el encabezado x-api-key');

  const cliente = clienteAdmin();
  if (!cliente) return fallar(500, 'Falta configurar Supabase en el servidor');

  try {
    const { data: fila, error: errorLlave } = await cliente
      .from('llaves_atajo')
      .select('user_id, pista, revocada_en')
      .eq('hash', hashLlave(llave))
      .maybeSingle();

    // Que Supabase no conteste no dice nada de la llave. Antes caía en el 401
    // de abajo, y el teléfono le pedía a la persona crear otra llave y volver a
    // instalar todos sus atajos por una caída de un minuto.
    if (errorLlave) {
      console.error('Error validando llave de atajo:', errorLlave);
      res.locals[NOTA_REGISTRO] = `Supabase no respondió al validar la llave: ${errorLlave.message}`;
      return fallar(503, 'No pude revisar tu llave en este momento. Vuelve a intentarlo en un minuto');
    }

    // Mismo mensaje tanto si la llave no existe como si fue revocada: decir
    // "esta llave fue revocada" a quien no la tiene confirmaría que otra
    // llave, la que sí probó, existe de verdad. El porqué va solo a Auditoría.
    if (!fila || fila.revocada_en) {
      res.locals[NOTA_REGISTRO] = motivoLlaveRechazada(llave, fila);
      if (fila) {
        res.locals[QUIEN_REGISTRO] = { id: fila.user_id, email: null };
        // En una llave revocada, `usada_en` posterior a `revocada_en` quiere
        // decir que un atajo la sigue usando: Ajustes → Atajos lo avisa,
        // porque esos pagos no se están anotando y el dueño no lo sabe.
        void cliente
          .from('llaves_atajo')
          .update({ usada_en: new Date().toISOString() })
          .eq('hash', hashLlave(llave))
          .then(() => {});
      }
      return fallar(401, 'Llave inválida o revocada. Crea una nueva en LukApp → Ajustes → Atajos');
    }
    res.locals[QUIEN_REGISTRO] = { id: fila.user_id, email: null };

    const cuerpoOriginal = (req.body && typeof req.body === 'object' ? req.body : {}) as CuerpoAtajo & { solo_prueba?: unknown };
    const soloPrueba = cuerpoOriginal.solo_prueba === true || cuerpoOriginal.solo_prueba === 'true';
    const origen = typeof cuerpoOriginal.origen === 'string' ? cuerpoOriginal.origen.trim().toLowerCase() : '';
    let cuerpo: CuerpoAtajo = { ...cuerpoOriginal, origen: origen || undefined };
    let idempotente = false;

    const cargarCuentas = async () => {
      const { data, error } = await cliente
        .from('cajitas')
        .select('id, nombre, tipo, clase_cuenta, archived_at')
        .eq('user_id', fila.user_id)
        .in('tipo', ['cuenta', 'tarjeta'])
        .is('archived_at', null);
      if (error) throw error;
      return data ?? [];
    };
    let cuenta: { id: string; nombre: string } | null = null;

    if (origen === 'nequi') {
      const idCliente = cuerpo.id ?? cuerpo.uuid ?? cuerpo.transaction_id;
      const idEstable = typeof idCliente === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idCliente);
      const claveIdempotencia = cuerpo.idempotency_key;
      if (claveIdempotencia !== undefined && (
        typeof claveIdempotencia !== 'string'
        || !claveIdempotencia.trim()
        || claveIdempotencia.length > 256
      )) {
        return fallar(400, 'La clave de idempotencia debe ser texto de hasta 256 caracteres');
      }
      const textoAviso = [cuerpo.notificacion, cuerpo.mensaje, cuerpo.texto].find((v): v is string => typeof v === 'string' && v.trim().length > 0);
      // Sin clave del Atajo no se deduce una: dos cafés iguales el mismo día
      // dan dos avisos idénticos de Nequi y son dos gastos de verdad.
      const idConClave = !idEstable && textoAviso && typeof claveIdempotencia === 'string'
        ? idDesdeClaveIdempotencia(fila.user_id, claveIdempotencia, textoAviso)
        : null;
      idempotente = idEstable || idConClave !== null;

      const normalizacion = normalizarNotificacionNequi({
        ...cuerpo,
        notificacion: textoAviso,
        ...(idConClave ? { id: idConClave } : {}),
      });
      // Nequi también notifica promociones, códigos y Transfiya pendientes:
      // nada de eso es un movimiento confirmado, y avisarlo sería ruido.
      if ('error' in normalizacion) return omitir(normalizacion.error, 'ignorar');
      cuerpo = { ...normalizacion.cuerpo, categoria: cuerpoOriginal.categoria };

      const cuentas = await cargarCuentas();
      const cuentaId = cuerpo.cuentaId;
      cuenta = seleccionarCuentaNequi(cuentas, cuentaId);
      if (!cuenta && typeof cuentaId === 'string') {
        return fallar(400, 'La cuenta seleccionada no es una billetera Nequi activa de tu usuario');
      }
      cuerpo = { ...cuerpo, cuentaId: cuenta?.id };
    } else if (origen === 'bancolombia' && [cuerpo.mensaje, cuerpo.sms, cuerpo.texto, cuerpo.notificacion].some((v) => typeof v === 'string' && v.trim())) {
      const textoSms = [cuerpo.mensaje, cuerpo.sms, cuerpo.texto, cuerpo.notificacion].find((v): v is string => typeof v === 'string' && v.trim().length > 0) ?? '';
      // El atajo salta solo con cada mensaje que dice «Bancolombia». Lo que no
      // tiene forma de aviso del banco es una conversación: ni se anota ni se
      // pregunta nada.
      const automatico = cuerpo.automatico === true
        || (typeof cuerpo.automatico === 'string' && /^(si|sí|true|1)$/i.test(cuerpo.automatico.trim()));
      if (automatico && !pareceAvisoDelBanco(textoSms)) return omitir('El mensaje no es un aviso de Bancolombia', 'ignorar');
      const lectura = normalizarMensajeBancolombia(cuerpo);
      if ('error' in lectura) {
        return lectura.motivo === 'pedir' ? fallar(400, lectura.error, { pedir_datos: true }) : omitir(lectura.error, lectura.motivo);
      }
      // El SMS trae fecha y hora al minuto: el mismo texto es el mismo
      // movimiento, así que reenviarlo no debe crear un segundo gasto.
      const idSms = typeof lectura.cuerpo.id === 'string' ? lectura.cuerpo.id : idDesdeClaveIdempotencia(fila.user_id, 'sms', textoSms, 'bancolombia');
      idempotente = true;
      const { medio, ...resto } = lectura.cuerpo;
      cuerpo = { ...resto, id: idSms };
      if (!cuerpo.cuentaId) {
        cuenta = seleccionarCuentaDeBanco(await cargarCuentas(), /bancolombia/i, medio);
        cuerpo = { ...cuerpo, cuentaId: cuenta?.id };
      }
    } else if (origen === 'bancolombia' && !cuerpo.cuentaId) {
      // Datos escritos a mano desde el atajo de Bancolombia: misma cuenta.
      cuenta = seleccionarCuentaDeBanco(await cargarCuentas(), /bancolombia/i, 'cuenta');
      cuerpo = { ...cuerpo, cuentaId: cuenta?.id };
    }

    const { data: propiasData, error: errorPropias } = await cliente
      .from('categorias').select('id, nombre').eq('user_id', fila.user_id).is('archived_at', null);
    // Sin categorías propias el movimiento igual se guarda: son una mejora, no un requisito.
    const propias: CategoriaPropia[] = errorPropias ? [] : (propiasData ?? []);
    const categoriaElegida = resolverCategoria(cuerpo.categoria ?? cuerpo.category ?? cuerpo.Categoria, propias);
    // Elegir «💰 Ingreso» en el atajo manual ya dice qué es: no hace falta
    // preguntar el tipo aparte.
    if (categoriaElegida === 'ingreso' && !(cuerpo.tipo ?? cuerpo.type ?? cuerpo.kind)) cuerpo = { ...cuerpo, tipo: 'ingreso' };

    // Validación antes de ir por el historial: un dato malo se rechaza sin más consultas.
    const previa = movimientoDesdeAtajo(cuerpo, fila.user_id, new Date(), { categoria: categoriaElegida });
    if ('error' in previa) return fallar(400, previa.error, { pedir_datos: origen === 'bancolombia' });

    let categoria = categoriaElegida;
    if (!categoria && previa.fila.kind === 'gasto') {
      const { data: historial, error: errorHistorial } = await cliente
        .from('transacciones')
        .select('description, category, kind, raw_transcript')
        .eq('user_id', fila.user_id)
        .order('created_at', { ascending: false })
        .limit(400);
      // Sin historial manda el diccionario general de comercios.
      categoria = categoriaPorHistorial(previa.fila.description, errorHistorial ? [] : ((historial ?? []) as MovimientoPrevio[]));
    }

    const resultado = movimientoDesdeAtajo(cuerpo, fila.user_id, new Date(), { categoria });
    if ('error' in resultado) return fallar(400, resultado.error);
    const filaNueva = resultado.fila;

    if (!cuenta && filaNueva.cuenta_id) {
      const cuentas = await cargarCuentas();
      cuenta = cuentas.find((c) => c.id === filaNueva.cuenta_id) ?? null;
      if (!cuenta) return fallar(400, 'La cuenta indicada no es una cuenta activa de tu usuario');
    }

    const datos = {
      tipo: filaNueva.kind,
      monto: filaNueva.amount_cop,
      comercio: filaNueva.description,
      categoria: nombreDeCategoria(filaNueva.category, propias),
      cuenta: cuenta?.nombre ?? null,
    };
    const movimiento = {
      monto: filaNueva.amount_cop,
      comercio: filaNueva.description,
      fecha: filaNueva.occurred_on,
      tipo: filaNueva.kind,
      categoria: filaNueva.category,
      categoria_nombre: datos.categoria,
      ...(cuenta ? { cuenta: cuenta.nombre } : {}),
    };

    if (soloPrueba) {
      return res.status(200).json({
        success: true,
        estado: 'prueba',
        solo_prueba: true,
        idempotencia: idempotente,
        movimiento,
        mensaje: mensajeDeRegistro(datos, 'prueba'),
      });
    }

    // Apple Pay con una tarjeta del banco avisa dos veces: por Wallet y por el
    // SMS o la notificación. El segundo aviso se reconoce y no se anota.
    if (origen === 'apple_pay' || origen === 'bancolombia' || origen === 'nequi') {
      const desde = new Date(Date.now() - MINUTOS_GEMELO * 60_000).toISOString();
      const { data: recientes, error: errorRecientes } = await cliente
        .from('transacciones')
        .select('id, cuenta_id')
        .eq('user_id', fila.user_id)
        .eq('kind', filaNueva.kind)
        .eq('amount_cop', filaNueva.amount_cop)
        .eq('occurred_on', filaNueva.occurred_on)
        .gte('created_at', desde)
        .neq('id', filaNueva.id)
        .limit(10);
      const gemelo = errorRecientes ? null : buscarGemelo(origen, filaNueva.cuenta_id, (recientes ?? []) as MovimientoReciente[]);
      if (gemelo) {
        // El aviso del banco sabe de qué cuenta salió; Apple Pay no. Se completa
        // el que ya estaba en vez de duplicarlo.
        if (filaNueva.cuenta_id && gemelo.cuenta_id === null) {
          await cliente.from('transacciones').update({ cuenta_id: filaNueva.cuenta_id }).eq('id', gemelo.id).eq('user_id', fila.user_id);
        }
        return res.status(200).json({
          success: true,
          estado: 'repetido',
          id: gemelo.id,
          repetido: true,
          movimiento,
          mensaje: mensajeDeRegistro(datos, 'repetido'),
        });
      }
    }

    const { error: errorInsertar } = await cliente.from('transacciones').insert(filaNueva);
    // Un choque de id primario es un reintento del propio Atajo repitiendo la
    // misma petición, no un fallo: el movimiento ya quedó guardado la primera
    // vez, así que se responde éxito en vez de un error que Atajos le mostraría
    // a la persona sin que haya nada roto de verdad.
    const repetido = Boolean(errorInsertar && errorInsertar.message.includes('duplicate key'));
    if (errorInsertar && !repetido) throw errorInsertar;

    // Best-effort: si esto falla no se pierde el gasto, solo la fecha de "última
    // vez usada" que se enseña en el panel.
    void cliente
      .from('llaves_atajo')
      .update({ usada_en: new Date().toISOString() })
      .eq('hash', hashLlave(llave))
      .then(() => {});

    return res.status(repetido ? 200 : 201).json({
      success: true,
      estado: repetido ? 'repetido' : 'anotado',
      id: filaNueva.id,
      repetido,
      movimiento,
      mensaje: mensajeDeRegistro(datos, repetido ? 'repetido' : 'guardado'),
    });
  } catch (error: any) {
    console.error('Error registrando movimiento de atajo:', error);
    return fallar(500, 'No se pudo registrar el movimiento. Inténtalo de nuevo.');
  }
});
