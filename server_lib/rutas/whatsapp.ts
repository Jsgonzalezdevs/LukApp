/**
 * El bot de WhatsApp. Dos familias de ruta:
 *
 *   /api/whatsapp/webhook — la llama Meta, sin sesión: se autentica con la firma.
 *   /api/whatsapp/{vinculo,codigo,desconectar} — las llama la app, con la sesión
 *     de la persona, para conectar o soltar su WhatsApp.
 */
import express, { Router } from 'express';
import type { CategoriaPersonal } from '../../src/features/lukapp/categorias.ts';
import type { Cajita } from '../../src/features/lukapp/data/modelos.ts';
import type { Transaction } from '../../src/features/lukapp/types.ts';
import { type ConfiguracionWhatsapp, configuracionWhatsapp, descargarAudio, marcarEscribiendo, responderWhatsapp } from '../clienteWhatsapp.ts';
import { type ClienteAdmin, MAX_BYTES_AUDIO, clienteAdmin, exigirUsuario, fechaBogotaHoy } from '../nucleo.ts';
import { consumirCupo, devolverCupo } from '../planes.ts';
import { anotarEventoServidor, responderFalloInterno } from '../registroEventos.ts';
import { mensajeCupoAgotado } from '../suscripciones.ts';
import { transcribirAudio } from '../transcripcion.ts';
import {
  AYUDA, MINUTOS_CODIGO, SOLO_TEXTO_O_VOZ, type ContextoPersona, type MensajeEntrante,
  aFilas, botonDeshacer, codigoDeConexion, correoOculto, generarCodigo, hashCodigo, idDeMovimiento,
  interpretar, leerBotonDeshacer, leerMensajes, respuestaDeRegistro, validarFirmaMeta,
} from '../whatsapp.ts';

export const rutasWhatsapp = Router();

const RUTA_WEBHOOK = '/api/whatsapp/webhook';
const SIN_CONECTAR = '👋 Soy el bot de LukApp. Para anotar tus gastos aquí, conecta tu cuenta: abre LukApp → Más → WhatsApp y toca «Conectar». Si aún no tienes cuenta, créala gratis en https://lukapp.app';
const FALLO = '⚠️ No pude anotarlo, algo falló de nuestro lado. Inténtalo de nuevo en un momento.';

// ------------------------------------------------------------------- frenos
// En memoria, como los demás limitadores: hay un solo proceso en Render.

const conteos = new Map<string, { veces: number; vence: number }>();
const MAX_CLAVES = 5_000;

/** ¿Cabe uno más en la ventana? Cada respuesta cuesta, así que nadie puede pedirlas sin límite. */
const cabe = (clave: string, maximo: number, ventanaMs: number): boolean => {
  const ahora = Date.now();
  const previo = conteos.get(clave);
  if (previo && previo.vence > ahora) {
    previo.veces += 1;
    return previo.veces <= maximo;
  }
  if (conteos.size >= MAX_CLAVES) {
    for (const [otra, conteo] of conteos) if (conteo.vence <= ahora) conteos.delete(otra);
  }
  conteos.set(clave, { veces: 1, vence: ahora + ventanaMs });
  return true;
};

const vistos = new Set<string>();
/** Meta reintenta entregas: el mismo mensaje no se contesta ni se transcribe dos veces. */
const esRepetido = (mensajeId: string): boolean => {
  if (vistos.has(mensajeId)) return true;
  vistos.add(mensajeId);
  if (vistos.size > MAX_CLAVES) vistos.delete(vistos.values().next().value!);
  return false;
};

/** Solo para pruebas. */
export const reiniciarFrenosWhatsapp = () => {
  conteos.clear();
  vistos.clear();
};

// ------------------------------------------------------------------ registro

/**
 * El webhook contesta antes de procesar, así que el registro automático no vería
 * ni quién fue ni si falló. Se anota aquí, sin el texto del mensaje.
 */
const anotar = (tipo: 'actividad' | 'error', accion: string, usuarioId: string | null, detalle: string | null = null) =>
  anotarEventoServidor({
    tipo,
    origen: 'servidor',
    usuario_id: usuarioId,
    usuario_email: null,
    accion,
    ruta: RUTA_WEBHOOK,
    estado: tipo === 'error' ? 500 : 200,
    duracion_ms: 0,
    veces: 1,
    detalle,
    version_app: null,
    dispositivo: null,
  });

const textoDe = (error: unknown): string =>
  (error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? error)).slice(0, 500);

// ------------------------------------------------------------------ procesar

type Respuesta = { texto: string; boton?: { id: string; titulo: string } };

const cargarContexto = async (cliente: ClienteAdmin, usuarioId: string): Promise<ContextoPersona> => {
  const [cajitas, categorias, historial] = await Promise.all([
    cliente.from('cajitas').select('id, nombre, tipo, archived_at').eq('user_id', usuarioId).is('archived_at', null),
    cliente.from('categorias').select('id, nombre, icon, color, created_at').eq('user_id', usuarioId).is('archived_at', null),
    cliente.from('transacciones').select('description, category, kind, raw_transcript, amount_cop, occurred_on, cuenta_id')
      .eq('user_id', usuarioId).order('created_at', { ascending: false }).limit(400),
  ]);
  // Sin cuentas ni categorías «con Nequi» o «en mascotas» se perderían en
  // silencio; sin historial solo se adivina un poco peor la categoría.
  if (cajitas.error) throw cajitas.error;
  if (categorias.error) throw categorias.error;
  return {
    cajitas: (cajitas.data ?? []).map((c) => ({ id: c.id, nombre: c.nombre, tipo: c.tipo ?? 'cajita', archivedAt: null }) as Cajita),
    categorias: (categorias.data ?? []).map((c): CategoriaPersonal => ({ id: c.id, nombre: c.nombre, icon: c.icon, color: c.color, createdAt: c.created_at, archivedAt: null })),
    historial: (historial.data ?? []).map((t) => ({
      description: t.description,
      category: t.category,
      kind: t.kind,
      rawTranscript: t.raw_transcript,
      amountCop: Number(t.amount_cop),
      occurredOn: t.occurred_on,
      cuentaId: t.cuenta_id,
    }) as Transaction),
  };
};

const conectar = async (cliente: ClienteAdmin, mensaje: MensajeEntrante, codigo: string): Promise<Respuesta> => {
  // Borrar devolviendo la fila lo hace de un solo uso aunque lleguen dos a la vez.
  const { data, error } = await cliente
    .from('whatsapp_codigos').delete().eq('hash', hashCodigo(codigo)).select('user_id, vence_en').maybeSingle();
  if (error) throw error;
  if (!data || Date.parse(data.vence_en) < Date.now()) {
    return { texto: '⌛ Ese código ya venció o ya se usó. Genera otro en LukApp → Más → WhatsApp.' };
  }
  // Este WhatsApp pudo estar en otra cuenta: se muda a la que acaba de pedirlo.
  const { error: errorSoltar } = await cliente.from('whatsapp_vinculos').delete().eq('wa_usuario', mensaje.usuario);
  if (errorSoltar) throw errorSoltar;
  const { error: errorVinculo } = await cliente.from('whatsapp_vinculos').upsert({
    user_id: data.user_id,
    wa_usuario: mensaje.usuario,
    conectado_en: new Date().toISOString(),
    usado_en: null,
  });
  if (errorVinculo) throw errorVinculo;
  anotar('actividad', 'Conectó su WhatsApp', data.user_id);
  const { data: cuenta } = await cliente.auth.admin.getUserById(data.user_id);
  return { texto: `🎉 Listo, este WhatsApp quedó conectado a ${correoOculto(cuenta?.user?.email ?? '')}.\n\n${AYUDA}` };
};

const deshacer = async (cliente: ClienteAdmin, usuarioId: string, boton: string): Promise<Respuesta> => {
  const pedido = leerBotonDeshacer(boton);
  if (!pedido) return { texto: AYUDA };
  // Los ids se recalculan con la cuenta de quien toca: nadie borra lo de otro.
  const ids = Array.from({ length: pedido.cuantos }, (_, i) => idDeMovimiento(usuarioId, pedido.mensajeId, i));
  const { data, error } = await cliente.from('transacciones').delete().eq('user_id', usuarioId).in('id', ids).select('id');
  if (error) throw error;
  const borrados = data?.length ?? 0;
  if (borrados === 0) return { texto: 'ℹ️ Ese movimiento ya no estaba en LukApp.' };
  anotar('actividad', 'Deshizo un movimiento desde WhatsApp', usuarioId);
  return { texto: borrados === 1 ? '↩️ Listo, lo borré.' : `↩️ Listo, borré los ${borrados} movimientos.` };
};

const oir = async (
  config: ConfiguracionWhatsapp,
  cliente: ClienteAdmin,
  usuarioId: string,
  mediaId: string,
  contexto: ContextoPersona,
): Promise<{ texto: string } | { respuesta: string }> => {
  // El mismo cupo del dictado de la app: es la misma transcripción.
  const cupo = await consumirCupo(cliente, usuarioId, 'dictado');
  if (!cupo.permitido) return { respuesta: `🎙️ ${mensajeCupoAgotado('dictado', cupo)} Escríbemelo y lo anoto igual.` };
  let oido: string | null = null;
  try {
    const descarga = await descargarAudio(config, mediaId, MAX_BYTES_AUDIO);
    if (!descarga) return { respuesta: '🎙️ Esa nota de voz es muy larga. Mándame una más corta o escríbemelo.' };
    const resultado = await transcribirAudio(descarga.audio, descarga.tipo, {
      entorno: process.env,
      modo: 'final',
      vocabulario: [...contexto.cajitas, ...contexto.categorias].map((c) => c.nombre).slice(0, 30),
      onError: (detalle) => console.error(detalle),
    });
    if ('text' in resultado) oido = resultado.text;
    return oido ? { texto: oido } : { respuesta: '🎙️ No pude entender la nota de voz. Inténtalo otra vez o escríbemelo.' };
  } finally {
    if (!oido) await devolverCupo(cliente, usuarioId, 'dictado');
  }
};

/** Lo que hay que contestar, o null para callar. */
const atender = async (config: ConfiguracionWhatsapp, cliente: ClienteAdmin, mensaje: MensajeEntrante, usuarioId: string | null): Promise<Respuesta | null> => {
  const { contenido } = mensaje;
  const codigo = contenido.tipo === 'texto' ? codigoDeConexion(contenido.texto) : null;
  if (codigo) {
    // Frena a quien pruebe códigos al azar.
    return cabe(`codigo:${mensaje.usuario}`, 5, 10 * 60_000) ? conectar(cliente, mensaje, codigo) : null;
  }
  if (!usuarioId) {
    // A un desconocido se le explica una vez por hora: cada respuesta se paga.
    return cabe(`extrano:${mensaje.usuario}`, 1, 60 * 60_000) ? { texto: SIN_CONECTAR } : null;
  }
  if (!cabe(`mensajes:${mensaje.usuario}`, 20, 60_000)) return null;

  if (contenido.tipo === 'boton') return deshacer(cliente, usuarioId, contenido.id);
  if (contenido.tipo === 'otro') return { texto: SOLO_TEXTO_O_VOZ };
  if (contenido.tipo === 'texto' && /^\s*desconectar\s*[.!]?\s*$/i.test(contenido.texto)) {
    const { error } = await cliente.from('whatsapp_vinculos').delete().eq('user_id', usuarioId);
    if (error) throw error;
    anotar('actividad', 'Desconectó su WhatsApp', usuarioId);
    return { texto: '👋 Listo, desconecté este WhatsApp. Tus movimientos siguen en LukApp y puedes volver a conectarlo cuando quieras.' };
  }

  void marcarEscribiendo(config, mensaje.id).catch(() => {});
  const contexto = await cargarContexto(cliente, usuarioId);
  let dicho: string;
  let oido: string | null = null;
  if (contenido.tipo === 'audio') {
    const resultado = await oir(config, cliente, usuarioId, contenido.mediaId, contexto);
    if ('respuesta' in resultado) return { texto: resultado.respuesta };
    dicho = oido = resultado.texto;
  } else {
    dicho = contenido.texto;
  }

  const lectura = interpretar(dicho, contexto);
  if (lectura.tipo === 'respuesta') {
    return { texto: oido ? `🎙️ «${oido.slice(0, 200)}»\n${lectura.respuesta}` : lectura.respuesta };
  }

  const hoy = fechaBogotaHoy();
  const filas = aFilas(lectura.movimientos, usuarioId, mensaje.id, hoy);
  const { error } = await cliente.from('transacciones').insert(filas);
  // Ya estaba: es una entrega repetida de Meta y la primera ya se contestó.
  if (error?.message.includes('duplicate key')) return null;
  if (error) throw error;
  anotar('actividad', 'Registró un movimiento por WhatsApp', usuarioId);
  void cliente.from('whatsapp_vinculos').update({ usado_en: new Date().toISOString() }).eq('user_id', usuarioId).then(() => {});
  return {
    texto: respuestaDeRegistro(filas, contexto, hoy, oido),
    boton: { id: botonDeshacer(filas.length, mensaje.id), titulo: '↩️ Deshacer' },
  };
};

const procesar = async (config: ConfiguracionWhatsapp, cliente: ClienteAdmin, mensaje: MensajeEntrante): Promise<void> => {
  let usuarioId: string | null = null;
  let respuesta: Respuesta | null;
  try {
    const { data, error } = await cliente.from('whatsapp_vinculos').select('user_id').eq('wa_usuario', mensaje.usuario).maybeSingle();
    if (error) throw error;
    usuarioId = data?.user_id ?? null;
    respuesta = await atender(config, cliente, mensaje, usuarioId);
  } catch (error) {
    console.error('[whatsapp] No se pudo atender un mensaje:', textoDe(error));
    anotar('error', 'Falló: anotar por WhatsApp', usuarioId, textoDe(error));
    respuesta = cabe(`fallo:${mensaje.usuario}`, 3, 60_000) ? { texto: FALLO } : null;
  }
  if (!respuesta) return;
  try {
    await responderWhatsapp(config, mensaje, respuesta);
  } catch (error) {
    console.error('[whatsapp] No se pudo contestar:', textoDe(error));
    anotar('error', 'Falló: contestar por WhatsApp', usuarioId, textoDe(error));
  }
};

// ------------------------------------------------------------------- webhook

/** Meta llama una vez aquí al configurar el webhook, para comprobar que es nuestro. */
rutasWhatsapp.get(RUTA_WEBHOOK, (req, res) => {
  const config = configuracionWhatsapp(process.env);
  const reto = req.query['hub.challenge'];
  if (!config || req.query['hub.mode'] !== 'subscribe' || req.query['hub.verify_token'] !== config.tokenVerificacion || typeof reto !== 'string') {
    return res.status(403).json({ error: 'Verificación rechazada.' });
  }
  return res.status(200).type('text/plain').send(reto);
});

rutasWhatsapp.post(RUTA_WEBHOOK, async (req, res) => {
  const config = configuracionWhatsapp(process.env);
  const cliente = clienteAdmin();
  if (!config || !cliente) return res.status(503).json({ error: 'El bot de WhatsApp no está configurado.' });
  if (!validarFirmaMeta(config.secretoApp, req.get('x-hub-signature-256'), (req as express.Request & { rawBody?: Buffer }).rawBody)) {
    anotar('error', 'Falló: aviso de WhatsApp con firma inválida', null, 'Revisa WHATSAPP_APP_SECRET en Render si pasa con cada mensaje.');
    return res.status(401).json({ error: 'Firma inválida.' });
  }
  // Se contesta ya: transcribir tarda segundos y Meta reintenta lo que demora.
  res.status(200).json({ ok: true });

  const { mensajes, sinIdentidad } = leerMensajes(req.body, config.numeroId);
  if (sinIdentidad > 0) anotar('error', 'Falló: mensaje de WhatsApp sin identidad', null, 'Meta no mandó from_user_id ni contacts[].user_id.');
  // En orden: si alguien manda dos seguidos, las respuestas salen igual.
  for (const mensaje of mensajes) if (!esRepetido(mensaje.id)) await procesar(config, cliente, mensaje);
});

// ----------------------------------------------------------------------- app

/** El usuario de la sesión, o null si ya se contestó con el error. */
const conSesion = async (req: express.Request, res: express.Response): Promise<{ cliente: ClienteAdmin; usuarioId: string } | null> => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  const cliente = clienteAdmin();
  if (!token) res.status(401).json({ error: 'Inicia sesión para conectar tu WhatsApp.' });
  else if (!cliente) res.status(503).json({ error: 'El servidor no está configurado.' });
  else {
    const acceso = await exigirUsuario(cliente, token);
    if (!('error' in acceso)) return { cliente, usuarioId: acceso.userId };
    res.status(acceso.status).json({ error: acceso.error });
  }
  return null;
};

rutasWhatsapp.get('/api/whatsapp/vinculo', async (req, res) => {
  const sesion = await conSesion(req, res);
  if (!sesion) return;
  const { data, error } = await sesion.cliente
    .from('whatsapp_vinculos').select('conectado_en, usado_en').eq('user_id', sesion.usuarioId).maybeSingle();
  if (error) return responderFalloInterno(res, error, 'No se pudo consultar tu WhatsApp. Intenta de nuevo en un momento.');
  return res.status(200).json({ vinculo: data ?? null });
});

rutasWhatsapp.post('/api/whatsapp/codigo', async (req, res) => {
  const sesion = await conSesion(req, res);
  if (!sesion) return;
  if (!configuracionWhatsapp(process.env)) return res.status(503).json({ error: 'El bot de WhatsApp todavía no está activo.' });
  const codigo = generarCodigo();
  const { error } = await sesion.cliente.from('whatsapp_codigos').upsert({
    user_id: sesion.usuarioId,
    hash: hashCodigo(codigo),
    vence_en: new Date(Date.now() + MINUTOS_CODIGO * 60_000).toISOString(),
  });
  if (error) return responderFalloInterno(res, error, 'No se pudo crear el código. Intenta de nuevo en un momento.');
  return res.status(200).json({ codigo, minutos: MINUTOS_CODIGO });
});

rutasWhatsapp.post('/api/whatsapp/desconectar', async (req, res) => {
  const sesion = await conSesion(req, res);
  if (!sesion) return;
  const { error } = await sesion.cliente.from('whatsapp_vinculos').delete().eq('user_id', sesion.usuarioId);
  if (error) return responderFalloInterno(res, error, 'No se pudo desconectar tu WhatsApp. Intenta de nuevo en un momento.');
  return res.status(200).json({ success: true });
});
