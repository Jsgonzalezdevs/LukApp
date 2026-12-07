#!/usr/bin/env node
/**
 * Genera public/lukapp-og.png, la imagen que sale al pegar lukapp.app en un
 * chat o una red social (Open Graph, 1200×630).
 *
 *   node scripts/og/generar_og.mjs                    # versión clara, la publicada
 *   node scripts/og/generar_og.mjs oscuro /tmp/x.png  # la negra, para comparar
 *
 * Levanta Vite, abre scripts/og/tarjeta.html en un Chromium sin ventana
 * (Chrome, Brave, Edge o Chromium; el que haya, o NAVEGADOR_OG=/ruta) y le
 * toma la foto al doble de resolución para luego reducirla con `sips`: así la
 * letra y el borde del teléfono quedan suaves.
 *
 * Hay que volver a correrlo cuando cambie el Inicio o el hero de la portada,
 * porque la tarjeta copia el teléfono de ahí. Y después subir el `?v=` con que
 * index.html pide la imagen: los chats guardan la vista previa por URL, y sin
 * cambiarla seguirían mostrando la vieja.
 *
 * El navegador se maneja por el protocolo de DevTools y no con su atajo
 * `--screenshot`: con `--virtual-time-budget` y el socket de recarga de Vite
 * abierto, ese atajo se quedaba esperando para siempre.
 */
import { spawn, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as esperar } from 'node:timers/promises';
import { createServer } from 'vite';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TEMA = process.argv[2] === 'oscuro' ? 'oscuro' : 'claro';
/* La negra no se publica: sin ruta propia va a la carpeta temporal y no a public/. */
const SALIDA = resolve(
  process.argv[3] ?? (TEMA === 'oscuro' ? join(tmpdir(), 'lukapp-og-oscuro.png') : join(RAIZ, 'public', 'lukapp-og.png')),
);
/* WhatsApp deja de mostrar la imagen si pasa de unos 300 KB. */
const LIMITE_KB = 300;
const ANCHO = 1200;
const ALTO = 630;

const CANDIDATOS = [
  process.env.NAVEGADOR_OG,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
];

const navegador = CANDIDATOS.find((ruta) => ruta && existsSync(ruta));
if (!navegador) {
  console.error('No encontré Chrome, Brave, Edge ni Chromium. Indica uno con NAVEGADOR_OG=/ruta/al/binario.');
  process.exit(1);
}

const temporal = await mkdtemp(join(tmpdir(), 'lukapp-og-'));
let servidor;
let proceso;

try {
  servidor = await createServer({ root: RAIZ, logLevel: 'error', server: { port: 5199, strictPort: false } });
  await servidor.listen();
  const base = servidor.resolvedUrls.local[0];
  const url = new URL(`scripts/og/tarjeta.html?tema=${TEMA}`, base).href;

  /* Un perfil temporal: si el navegador ya está abierto, no choca con él. */
  proceso = spawn(
    navegador,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${join(temporal, 'perfil')}`,
      '--remote-debugging-port=0',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  const puerto = await puertoDeDevTools(join(temporal, 'perfil', 'DevToolsActivePort'));
  const objetivos = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json();
  const pagina = objetivos.find((o) => o.type === 'page');
  const cdp = await conectar(pagina.webSocketDebuggerUrl);

  await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: ANCHO, height: ALTO, deviceScaleFactor: 2, mobile: false });
  await cdp('Page.navigate', { url });

  /* La tarjeta marca el <body> cuando ya cargó Poppins y pintó; luego se
     espera a que las filas de la lista terminen su entrada. */
  await esperarHasta(cdp, "document.body?.dataset.lista === 'si'", 'la tarjeta no terminó de cargar');
  await esperarHasta(cdp, 'document.getAnimations().length === 0', 'las animaciones no terminaron');
  await esperar(400);

  const { data } = await cdp('Page.captureScreenshot', {
    format: 'png',
    clip: { x: 0, y: 0, width: ANCHO, height: ALTO, scale: 1 },
  });
  const doble = join(temporal, 'tarjeta@2x.png');
  await writeFile(doble, Buffer.from(data, 'base64'));
  execFileSync('sips', ['-z', String(ALTO), String(ANCHO), doble, '--out', SALIDA], { stdio: 'ignore' });

  const kb = Math.round((await stat(SALIDA)).size / 1024);
  console.log(`Lista: ${relative(RAIZ, SALIDA)} (${ANCHO}×${ALTO}, ${kb} KB)`);
  if (kb > LIMITE_KB) {
    console.error(`Pesa más de ${LIMITE_KB} KB: WhatsApp podría no mostrarla. Simplifica la tarjeta o redúcela.`);
    process.exitCode = 1;
  }
} finally {
  proceso?.kill();
  await servidor?.close();
  await rm(temporal, { recursive: true, force: true });
}

async function puertoDeDevTools(archivo) {
  for (let intento = 0; intento < 150; intento++) {
    try {
      const [puerto] = (await readFile(archivo, 'utf8')).split('\n');
      if (puerto) return puerto;
    } catch {
      /* Todavía no lo escribe. */
    }
    await esperar(100);
  }
  throw new Error('El navegador no abrió el puerto de DevTools.');
}

async function conectar(direccion) {
  const socket = new WebSocket(direccion);
  await new Promise((listo, fallo) => {
    socket.onopen = listo;
    socket.onerror = () => fallo(new Error('No pude conectar con el navegador.'));
  });
  let siguiente = 0;
  const pendientes = new Map();
  socket.onmessage = ({ data }) => {
    const mensaje = JSON.parse(data);
    const espera = pendientes.get(mensaje.id);
    if (!espera) return;
    pendientes.delete(mensaje.id);
    if (mensaje.error) espera.fallo(new Error(mensaje.error.message));
    else espera.listo(mensaje.result);
  };
  return (metodo, parametros = {}) =>
    new Promise((listo, fallo) => {
      const id = ++siguiente;
      pendientes.set(id, { listo, fallo });
      socket.send(JSON.stringify({ id, method: metodo, params: parametros }));
    });
}

async function esperarHasta(cdp, expresion, motivo) {
  const limite = Date.now() + 30_000;
  while (Date.now() < limite) {
    const { result } = await cdp('Runtime.evaluate', { expression: expresion, returnByValue: true });
    if (result.value === true) return;
    await esperar(150);
  }
  throw new Error(`Se acabó el tiempo: ${motivo}.`);
}
