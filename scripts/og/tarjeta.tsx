/**
 * La tarjeta para compartir: lo primero que alguien ve de LukApp cuando le
 * pegan el enlace en un chat. Antes era la «U» sola sobre morado; sin nombre
 * ni promesa, no decía qué era ni por qué abrirlo.
 *
 * El teléfono es el mismo `MockupTelefono` del hero, no una captura pegada:
 * si el Inicio cambia, basta con volver a correr `generar_og.sh` para que la
 * tarjeta lo copie. Se pinta con movimiento reducido para que salga el mes ya
 * lleno y quieto, y no un fotograma a medio teclear.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import '../../src/features/lukapp/styles/LandingLukApp.css';
import { MockupTelefono } from '../../src/features/lukapp/components/landing/MockupTelefono';

const tema = new URLSearchParams(window.location.search).get('tema') === 'oscuro' ? 'oscuro' : 'claro';
document.documentElement.setAttribute('data-tema', tema);

/* `useMovimientoReducido` le pregunta al navegador en cada render. Contestarle
   aquí deja la foto igual en cualquier máquina, tenga o no activado el ajuste. */
const matchMediaOriginal = window.matchMedia.bind(window);
window.matchMedia = (consulta: string) => {
  const respuesta = matchMediaOriginal(consulta);
  if (consulta.includes('prefers-reduced-motion')) Object.defineProperty(respuesta, 'matches', { value: true });
  return respuesta;
};

const estilos = `
  .og {
    position: relative;
    width: 1200px;
    height: 630px;
    min-height: 0;
    overflow: hidden;
  }

  .og-texto {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 84px;
    z-index: 2;
    display: flex;
    flex-direction: column;
    justify-content: center;
    width: 600px;
  }

  /* El logotipo tal cual lo entregó diseño: sin recolorear ni deformar. */
  .og-logo {
    display: block;
    align-self: flex-start;
    width: auto;
    height: 70px;
    margin-bottom: 40px;
  }

  .og-frase {
    margin: 0;
    color: var(--lp-ink);
    font-size: 92px;
    font-weight: 700;
    line-height: 1.02;
    letter-spacing: -0.042em;
    white-space: nowrap;
  }

  .og-frase .hero-frase-acento {
    display: inline-block;
  }

  .og-sub {
    margin: 26px 0 0;
    color: var(--lp-ink-soft);
    font-size: 27px;
    font-weight: 500;
    line-height: 1.3;
    letter-spacing: -0.016em;
  }

  .og-dominio {
    align-self: flex-start;
    margin-top: 34px;
    padding: 9px 20px 10px;
    border-radius: 999px;
    background: var(--lp-relleno);
    color: var(--lp-acento);
    font-size: 22px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  /* El resplandor del hero, detrás del teléfono. */
  .og-aura {
    position: absolute;
    top: -40px;
    left: 470px;
    width: 900px;
    height: 720px;
    background: var(--lp-aura);
    filter: blur(40px);
  }

  /* El teléfono entra por abajo como en la portada: lo que se corta es lo que
     dice que hay más. Baja lo justo para que el corte caiga en la lista y no
     en la barra de anotar, que asomaba a medias como una mancha rosada. */
  .og-telefono {
    position: absolute;
    top: 88px;
    left: 748px;
    z-index: 1;
  }

  .og .telefono-envoltura {
    --escala: 0.92;
  }

  /* El aviso de la portada montado en el canto del teléfono: la frase dicha y
     el gasto ya anotado, que es todo lo que la tarjeta tiene que contar. Va
     debajo del titular, que llega casi hasta el teléfono: a su altura lo
     tapaba. Así cubre el comienzo de la lista, como una notificación que
     acaba de llegar encima de ella. */
  .og .hero-aviso.og-aviso {
    top: 462px;
    right: auto;
    left: 500px;
    display: flex;
    z-index: 3;
  }

  /* Casi opaco: en una miniatura, el vidrio dejaba leer «Odontólogo» a través
     del monto y los dos textos se mezclaban. */
  .og .og-aviso.vidrio {
    background: var(--lp-vidrio-solido);
  }
`;

export const Tarjeta = () => (
  <div className="landing-finanzas og">
    <style>{estilos}</style>

    <div className="og-aura" aria-hidden />

    <div className="og-texto">
      <img className="og-logo" src="/brand/lukapp-wordmark.png" alt="LukApp" />
      <h1 className="og-frase">
        Habla.
        <br />
        <span className="hero-frase-acento">Queda anotado.</span>
      </h1>
      <p className="og-sub">
        Cuenta tus gastos en voz alta
        <br />y LukApp los anota por ti.
      </p>
      <span className="og-dominio">lukapp.app</span>
    </div>

    <div className="og-telefono">
      <MockupTelefono />
    </div>

    <div className="hero-aviso og-aviso vidrio" aria-hidden>
      <span className="hero-aviso-icono" style={{ background: 'rgb(245 158 11 / 0.16)' }}>🍔</span>
      <span className="hero-aviso-texto">
        <strong>Almuerzo</strong>
        <small>Comida · anotado por voz</small>
      </span>
      <span className="hero-aviso-monto monto-salida">−$45.000</span>
    </div>
  </div>
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Tarjeta />
  </StrictMode>,
);

/* La señal para quien toma la foto: letras cargadas y dos fotogramas pintados. */
void document.fonts.ready.then(() =>
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.setAttribute('data-lista', 'si'))),
);
