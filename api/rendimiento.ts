import { dispositivoDeUA, esBot } from '../src/lib/analitica';
import { limpiarEnvio } from '../src/lib/rendimientoWeb';

/**
 * Guarda lo que tardó LukApp en cargar en el teléfono de alguien.
 *
 * Vive en el borde de Vercel por las mismas razones que /api/visita: es el
 * mismo origen que el sitio (los bloqueadores casi no lo tocan), no despierta
 * a Render por tráfico anónimo y escribe con la clave publicable, que gracias
 * a la política de `rendimiento_web` solo puede insertar.
 *
 * El user agent se usa para decir celular, tableta o computador y se descarta
 * aquí: a la tabla llega solo esa palabra.
 */
export const config = { runtime: 'edge' };

/** Más que esto no cabe en un envío legítimo de seis métricas. */
const MAX_BYTES = 4096;

/** Nunca se le cuenta nada al que llama: ni si se guardó, ni por qué no. */
const listo = () => new Response(null, { status: 204 });

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response(null, { status: 405 });

  const ua = req.headers.get('user-agent') ?? '';
  if (esBot(ua)) return listo();

  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const clave =
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !clave) return listo();

  let texto: string;
  try {
    texto = await req.text();
  } catch {
    return listo();
  }
  if (texto.length > MAX_BYTES) return listo();

  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return listo();
  }

  const envio = limpiarEnvio(cuerpo);
  if (!envio) return listo();

  const dispositivo = dispositivoDeUA(ua);
  const filas = envio.muestras.map((muestra) => ({
    vista: envio.vista,
    metrica: muestra.metrica,
    valor: muestra.valor,
    navegacion: muestra.navegacion,
    superficie: envio.superficie,
    dispositivo,
    conexion: envio.conexion,
    instalada: envio.instalada,
    version: envio.version,
  }));

  try {
    await fetch(`${url}/rest/v1/rendimiento_web`, {
      method: 'POST',
      headers: {
        apikey: clave,
        Authorization: `Bearer ${clave}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(filas),
    });
  } catch {
    // Que medir falle jamás puede notarse desde la app.
  }

  return listo();
}
