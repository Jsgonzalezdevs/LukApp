/**
 * Las llamadas a la API de WhatsApp de Meta (Cloud API): contestar, marcar como
 * leído y bajar una nota de voz. Aquí no se decide nada; eso está en whatsapp.ts.
 */
import type { MensajeEntrante } from './whatsapp.ts';

const GRAPH = 'https://graph.facebook.com/v27.0';
const LIMITE_MS = 15_000;
/** Topes de Meta: un cuerpo o un botón más largos rechazan el mensaje entero. */
const MAX_CUERPO = 1024;
const MAX_ID_BOTON = 256;

export interface ConfiguracionWhatsapp {
  token: string;
  numeroId: string;
  secretoApp: string;
  tokenVerificacion: string;
}

/** Sin las cuatro, el bot está apagado: a medias aceptaría mensajes que no puede contestar. */
export const configuracionWhatsapp = (
  entorno: Record<string, string | undefined>,
): ConfiguracionWhatsapp | null => {
  const token = entorno.WHATSAPP_TOKEN?.trim();
  const numeroId = entorno.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const secretoApp = entorno.WHATSAPP_APP_SECRET?.trim();
  const tokenVerificacion = entorno.WHATSAPP_VERIFY_TOKEN?.trim();
  return token && numeroId && secretoApp && tokenVerificacion
    ? { token, numeroId, secretoApp, tokenVerificacion }
    : null;
};

const publicar = async (config: ConfiguracionWhatsapp, cuerpo: Record<string, unknown>): Promise<void> => {
  const respuesta = await fetch(`${GRAPH}/${config.numeroId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(LIMITE_MS),
    body: JSON.stringify({ messaging_product: 'whatsapp', ...cuerpo }),
  });
  if (!respuesta.ok) {
    throw new Error(`WhatsApp respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 300)}`);
  }
};

/** Contesta a quien escribió, con un botón opcional. Cada llamada cuenta para la cuota de Meta. */
export const responderWhatsapp = (
  config: ConfiguracionWhatsapp,
  mensaje: Pick<MensajeEntrante, 'usuario' | 'telefono'>,
  respuesta: { texto: string; boton?: { id: string; titulo: string } },
): Promise<void> => {
  const texto = respuesta.texto.length > MAX_CUERPO ? `${respuesta.texto.slice(0, MAX_CUERPO - 1)}…` : respuesta.texto;
  // Quien oculta su número solo se puede contestar por su id, que va en otro campo.
  const destino = mensaje.telefono ? { to: mensaje.telefono } : { recipient: mensaje.usuario };
  const boton = respuesta.boton && respuesta.boton.id.length <= MAX_ID_BOTON ? respuesta.boton : null;
  return publicar(config, {
    recipient_type: 'individual',
    ...destino,
    ...(boton
      ? {
          type: 'interactive',
          interactive: {
            type: 'button',
            body: { text: texto },
            action: { buttons: [{ type: 'reply', reply: { id: boton.id, title: boton.titulo } }] },
          },
        }
      : { type: 'text', text: { body: texto, preview_url: false } }),
  });
};

/** Chulos azules y «escribiendo…» mientras se procesa. No es un mensaje: no se cobra. */
export const marcarEscribiendo = (config: ConfiguracionWhatsapp, mensajeId: string): Promise<void> =>
  publicar(config, { status: 'read', message_id: mensajeId, typing_indicator: { type: 'text' } });

/** El audio de una nota de voz, o null si pesa más de lo permitido. */
export const descargarAudio = async (
  config: ConfiguracionWhatsapp,
  mediaId: string,
  maxBytes: number,
): Promise<{ audio: Blob; tipo: string } | null> => {
  const cabeceras = { Authorization: `Bearer ${config.token}` };
  const ficha = await fetch(`${GRAPH}/${encodeURIComponent(mediaId)}?phone_number_id=${config.numeroId}`, {
    headers: cabeceras,
    signal: AbortSignal.timeout(LIMITE_MS),
  });
  if (!ficha.ok) throw new Error(`WhatsApp no entregó la ficha del audio (${ficha.status})`);
  const { url, mime_type: tipo, file_size: peso } = (await ficha.json()) as { url?: string; mime_type?: string; file_size?: string | number };
  if (!url) throw new Error('WhatsApp no entregó la dirección del audio');
  if (Number(peso) > maxBytes) return null;

  const archivo = await fetch(url, { headers: cabeceras, signal: AbortSignal.timeout(LIMITE_MS) });
  if (!archivo.ok) throw new Error(`WhatsApp no entregó el audio (${archivo.status})`);
  const datos = await archivo.arrayBuffer();
  if (datos.byteLength > maxBytes) return null;
  // «audio/ogg; codecs=opus» → «audio/ogg», que es lo que mira la transcripción.
  const limpio = (tipo ?? 'audio/ogg').split(';')[0]!.trim();
  return { audio: new Blob([datos], { type: limpio }), tipo: limpio };
};
