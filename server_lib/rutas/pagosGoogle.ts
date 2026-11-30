/**
 * Premium comprado con Google Play desde la app Android. Igual que con Wompi,
 * la app no decide nada: el servidor lee la compra directamente en Google y
 * solo entonces activa o retira Premium.
 */
import { Router } from 'express';
import { type ClienteAdmin, clienteAdmin, exigirUsuario } from '../nucleo.ts';
import {
  type ConfiguracionGooglePlay,
  type EstadoCompraGoogle,
  ErrorGooglePlay,
  NOTIFICACION_REVOCADA,
  PASARELA_GOOGLE_PLAY,
  PRODUCTO_PREMIUM_GOOGLE,
  coincideCuentaOfuscada,
  coincideTokenNotificaciones,
  configuracionGooglePlay,
  interpretarSuscripcionGoogle,
  leerNotificacionPubSub,
  leerSuscripcionGoogle,
  reconocerSuscripcionGoogle,
} from '../googlePlay.ts';

export const rutasPagosGoogle = Router();

/** Un rechazo con el texto que debe leer la persona en la app. */
class RechazoCompra extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'RechazoCompra';
  }
}

interface FilaCompra {
  purchase_token: string;
  user_id: string;
}

export type ResultadoSincronizacion =
  | { tipo: 'sincronizada'; estado: EstadoCompraGoogle }
  | { tipo: 'desconocida' };

const leerCompra = async (cliente: ClienteAdmin, purchaseToken: string): Promise<FilaCompra | null> => {
  const { data, error } = await cliente
    .from('compras_google_play')
    .select('purchase_token,user_id')
    .eq('purchase_token', purchaseToken)
    .maybeSingle();
  if (error) throw error;
  return (data as FilaCompra | null) ?? null;
};

const preciosPremium = async (cliente: ClienteAdmin) => {
  const { data, error } = await cliente
    .from('planes_suscripcion')
    .select('precio_mensual_cop,precio_anual_cop')
    .eq('codigo', 'premium')
    .maybeSingle();
  if (error) throw error;
  if (!data) return undefined;
  return { mensualCop: Number(data.precio_mensual_cop), anualCop: Number(data.precio_anual_cop) };
};

// Un upgrade de mensual a anual crea un purchaseToken nuevo y vence el viejo.
// Si el vencimiento del viejo retirara "todo lo de Google Play", se llevaría
// por delante el Premium recién activado por el nuevo.
const tieneOtraCompraVigente = async (cliente: ClienteAdmin, userId: string, purchaseToken: string) => {
  const { data, error } = await cliente
    .from('compras_google_play')
    .select('purchase_token')
    .eq('user_id', userId)
    .eq('estado', 'activa')
    .neq('purchase_token', purchaseToken)
    .gt('vence_en', new Date().toISOString())
    .limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
};

/**
 * La única vía que reconcilia una compra de Google con Premium: la usan la
 * verificación que pide la app y las notificaciones en tiempo real. Lee el
 * estado real en Google (nunca confía en lo que diga quien llama), lo guarda
 * y activa o retira Premium. Es idempotente: repetirla no duplica nada.
 */
export const sincronizarCompraGoogle = async (
  cliente: ClienteAdmin,
  config: ConfiguracionGooglePlay,
  entrada: { purchaseToken: string; usuario?: string; tipoNotificacion?: number | null },
): Promise<ResultadoSincronizacion> => {
  const { purchaseToken } = entrada;
  const existente = await leerCompra(cliente, purchaseToken);
  if (entrada.usuario && existente && existente.user_id !== entrada.usuario) {
    throw new RechazoCompra('Esta compra de Google Play ya está ligada a otra cuenta de LukApp.', 409);
  }
  // Una notificación de un token que nadie verificó todavía no tiene dueño
  // conocido: la cuenta ofuscada es un hash y no se puede invertir. La app lo
  // verificará al abrir, porque la compra seguirá sin reconocer.
  const userId = entrada.usuario ?? existente?.user_id;
  if (!userId) return { tipo: 'desconocida' };

  let crudo: unknown;
  try {
    crudo = await leerSuscripcionGoogle(config, purchaseToken);
  } catch (error) {
    if (error instanceof ErrorGooglePlay && [400, 404, 410].includes(error.status)) {
      throw new RechazoCompra('Google Play no reconoce esa compra.', 400);
    }
    throw error;
  }

  let compra = interpretarSuscripcionGoogle(crudo);
  if (compra.valorCop === null) compra = interpretarSuscripcionGoogle(crudo, await preciosPremium(cliente));
  if (entrada.tipoNotificacion === NOTIFICACION_REVOCADA) compra = { ...compra, estado: 'revocada' };

  if (compra.productId !== PRODUCTO_PREMIUM_GOOGLE || !compra.ciclo) {
    throw new RechazoCompra('Esa compra no corresponde a LukApp Premium.', 400);
  }
  // Ata la compra a la cuenta que la hizo: un purchaseToken filtrado no sirve
  // para activar Premium en otra cuenta.
  if (!coincideCuentaOfuscada(userId, compra.cuentaOfuscada)) {
    throw new RechazoCompra('Esta compra se hizo con otra cuenta de LukApp.', 403);
  }

  const fila = {
    purchase_token: purchaseToken,
    user_id: userId,
    product_id: compra.productId,
    plan_base: compra.ciclo,
    ultimo_order_id: compra.orderId,
    estado: compra.estado,
    vence_en: compra.venceEn,
    reconocida: compra.reconocida,
    actualizada_en: new Date().toISOString(),
  };
  if (existente) {
    const { error } = await cliente.from('compras_google_play').update(fila)
      .eq('purchase_token', purchaseToken).eq('user_id', userId);
    if (error) throw error;
  } else {
    const { error } = await cliente.from('compras_google_play').insert(fila);
    if (error?.code === '23505') {
      // Dos verificaciones simultáneas del mismo token: gana la primera, y
      // esta solo continúa si es de la misma persona.
      const ganadora = await leerCompra(cliente, purchaseToken);
      if (ganadora?.user_id !== userId) {
        throw new RechazoCompra('Esta compra de Google Play ya está ligada a otra cuenta de LukApp.', 409);
      }
    } else if (error) {
      throw error;
    }
  }

  if (compra.estado === 'activa') {
    if (!compra.orderId || !compra.valorCop) {
      throw new Error('Google no devolvió el pedido o el precio de la suscripción.');
    }
    const ahora = new Date();
    let venceEn = compra.venceEn;
    let referencia = compra.orderId;
    if (compra.enGracia) {
      // En gracia el último pedido pagado ya se usó y su fecha quedó atrás.
      // Una referencia propia evita que la RPC devuelva esa fila vencida; al
      // recuperarse el pago llega un pedido nuevo que reemplaza esta.
      referencia = `${compra.orderId}:gracia`;
      if (!venceEn || Date.parse(venceEn) <= ahora.getTime() + 3_600_000) {
        venceEn = new Date(ahora.getTime() + 3 * 86_400_000).toISOString();
      }
    }
    const { error } = await cliente.rpc('activar_premium_pasarela', {
      p_usuario: userId,
      p_ciclo: compra.ciclo,
      p_pasarela: PASARELA_GOOGLE_PLAY,
      p_referencia_externa: referencia,
      p_valor_cobrado_cop: compra.valorCop,
      p_inicia_en: ahora.toISOString(),
      p_vence_en: venceEn,
    });
    if (error) throw new Error(error.message || 'No se pudo activar Premium con Google Play.');

    if (!fila.reconocida) {
      try {
        await reconocerSuscripcionGoogle(config, compra.productId, purchaseToken);
        await cliente.from('compras_google_play').update({ reconocida: true })
          .eq('purchase_token', purchaseToken);
      } catch (error) {
        // Premium ya quedó activo. Si reconocer falla, la app reintenta al
        // abrir (la compra sigue sin reconocer) y esta función lo vuelve a intentar.
        console.error('[google-play] No se pudo reconocer la compra:', error instanceof Error ? error.message : error);
      }
    }
  } else if (compra.estado !== 'pendiente') {
    // Pendiente no tiene nada que quitar. En espera, vencida o revocada sí.
    if (!(await tieneOtraCompraVigente(cliente, userId, purchaseToken))) {
      const motivo = compra.estado === 'revocada'
        ? 'Google Play reembolsó y revocó la suscripción.'
        : compra.estado === 'en_espera'
          ? 'Google Play suspendió la suscripción por un pago pendiente o una pausa.'
          : 'La suscripción de Google Play venció.';
      const { error } = await cliente.rpc('finalizar_premium_pasarela', {
        p_usuario: userId,
        p_pasarela: PASARELA_GOOGLE_PLAY,
        p_motivo: motivo,
      });
      if (error) throw new Error(error.message || 'No se pudo finalizar Premium de Google Play.');
    }
  }

  return { tipo: 'sincronizada', estado: compra.estado };
};

const leerConfiguracion = (): ConfiguracionGooglePlay | null => {
  try {
    return configuracionGooglePlay();
  } catch (error) {
    console.error('[google-play] Configuración incompleta:', error instanceof Error ? error.message : error);
    return null;
  }
};

// La app llama aquí después de cada compra y, al abrir, por cada compra que
// siga sin reconocer. Por eso todo el camino es idempotente.
rutasPagosGoogle.post('/api/pagos/google/verificar', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Debes iniciar sesión para activar Premium.' });
  const cliente = clienteAdmin();
  const config = leerConfiguracion();
  if (!cliente || !config) {
    return res.status(503).json({ error: 'Los pagos con Google Play todavía no están disponibles. Intenta más tarde.' });
  }

  const cuerpo = (req.body ?? {}) as { purchaseToken?: unknown; productId?: unknown };
  const purchaseToken = typeof cuerpo.purchaseToken === 'string' ? cuerpo.purchaseToken.trim() : '';
  if (purchaseToken.length < 10 || purchaseToken.length > 1000) {
    return res.status(400).json({ error: 'Falta la información de la compra.' });
  }
  if (cuerpo.productId !== PRODUCTO_PREMIUM_GOOGLE) {
    return res.status(400).json({ error: 'Esa compra no corresponde a LukApp Premium.' });
  }

  try {
    const acceso = await exigirUsuario(cliente, token);
    if ('error' in acceso) return res.status(acceso.status).json({ error: 'Tu sesión venció. Vuelve a iniciar sesión.' });

    const resultado = await sincronizarCompraGoogle(cliente, config, { purchaseToken, usuario: acceso.userId });
    if (resultado.tipo !== 'sincronizada') throw new Error('La compra no quedó sincronizada.');
    if (resultado.estado === 'activa' || resultado.estado === 'pendiente') {
      return res.status(200).json({ ok: true, estado: resultado.estado });
    }
    return res.status(422).json({
      error: resultado.estado === 'en_espera'
        ? 'Tu suscripción está en pausa o tiene un pago pendiente en Google Play.'
        : 'Esta suscripción ya no está activa en Google Play.',
    });
  } catch (error) {
    if (error instanceof RechazoCompra) return res.status(error.status).json({ error: error.message });
    console.error('[google-play] Error verificando compra:', error instanceof Error ? error.message : error);
    return res.status(502).json({ error: 'No pudimos confirmar tu compra con Google Play. Intenta de nuevo en un momento.' });
  }
});

// Pub/Sub entrega aquí las notificaciones en tiempo real de Play. Reintenta
// ante cualquier respuesta que no sea 2xx, así que solo se devuelve error
// cuando reintentar puede servir (Google o la base caídos).
rutasPagosGoogle.post('/api/pagos/google/notificaciones', async (req, res) => {
  const esperado = process.env.GOOGLE_PLAY_RTDN_TOKEN;
  const cliente = clienteAdmin();
  const config = leerConfiguracion();
  if (!esperado || !cliente || !config) {
    return res.status(503).json({ error: 'Las notificaciones de Google Play no están configuradas.' });
  }
  if (!coincideTokenNotificaciones(esperado, req.query.token)) {
    console.warn('[google-play] Notificación con token inválido.');
    return res.status(401).json({ error: 'No autorizado.' });
  }

  const notificacion = leerNotificacionPubSub(req.body);
  if (notificacion.tipo === 'ignorar') return res.status(200).json({ ok: true, ignorado: notificacion.motivo });
  if (notificacion.paquete && notificacion.paquete !== config.paquete) {
    return res.status(200).json({ ok: true, ignorado: 'otro paquete' });
  }

  try {
    const resultado = await sincronizarCompraGoogle(cliente, config, {
      purchaseToken: notificacion.purchaseToken,
      tipoNotificacion: notificacion.tipoNotificacion,
    });
    return res.status(200).json({ ok: true, ...(resultado.tipo === 'sincronizada' ? { estado: resultado.estado } : { ignorado: 'compra desconocida' }) });
  } catch (error) {
    if (error instanceof RechazoCompra) {
      // Token inválido, otro producto u otra cuenta: reintentar no lo arregla.
      console.warn('[google-play] Notificación descartada:', error.message);
      return res.status(200).json({ ok: true, ignorado: 'rechazada' });
    }
    console.error('[google-play] Error procesando notificación:', error instanceof Error ? error.message : error);
    return res.status(500).json({ error: 'No se pudo procesar la notificación.' });
  }
});
