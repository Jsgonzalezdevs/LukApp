import React, { useEffect, useState } from 'react';
import { BrandWordmark } from '../BrandWordmark';

/* «Aprende» antes apuntaba a #finanzas-personales, un ancla que solo existe en
   el HTML estático para buscadores: en la portada de React el enlace no llevaba
   a ninguna parte. El blog sí es una ruta real. */
const ENLACES = [
  { href: '#demo', texto: 'Pruébalo', titulo: 'Probar la app de finanzas' },
  { href: '#funciones', texto: 'Funciones', titulo: 'Conocer las funciones de LukApp' },
  { href: '#apple-pay', texto: 'Apple Pay', titulo: 'Configurar Apple Pay con LukApp' },
  { href: '#cuatro-por-mil', texto: '4×1000', titulo: 'Calcular el 4x1000' },
  { href: '/blog', texto: 'Aprende', titulo: 'Aprender sobre finanzas personales' },
];

interface NavegacionProps {
  onLogin?: () => void;
}

/**
 * La barra de arriba.
 *
 * En reposo es casi invisible: el logo y unos enlaces sobre el mismo blanco del
 * hero, para que la primera vista sea solo el titular y el teléfono. En cuanto
 * la página baja, se recoge en una cápsula de vidrio que flota separada del
 * borde — el mismo gesto con el que iOS convierte sus barras en material —, y
 * así deja de tapar contenido sin desaparecer.
 */
export const Navegacion: React.FC<NavegacionProps> = ({ onLogin }) => {
  const [compacta, setCompacta] = useState(false);
  const [sobreOscuro, setSobreOscuro] = useState(false);
  const [abierta, setAbierta] = useState(false);

  /* `passive` porque el handler no llama a preventDefault y sin eso Chrome
     bloquea el hilo de scroll en móvil. La lectura va dentro de un rAF para
     medir una vez por fotograma aunque la rueda dispare diez eventos. */
  useEffect(() => {
    let pendiente = 0;
    const medir = () => {
      pendiente = 0;
      setCompacta(window.scrollY > 8);
      /* Sobre el capítulo negro el vidrio claro se volvía una franja gris
         sucia. La barra pasa a vidrio oscuro mientras ese capítulo está
         debajo de ella, igual que las barras del sistema sobre contenido
         oscuro. Las secciones se cargan tarde, así que se buscan cada vez. */
      const bajoLaBarra = 32;
      const oscuras = document.querySelectorAll('.landing-finanzas .seccion-oscura');
      setSobreOscuro(
        Array.from(oscuras).some((seccion) => {
          const caja = seccion.getBoundingClientRect();
          return caja.top <= bajoLaBarra && caja.bottom >= bajoLaBarra;
        }),
      );
    };
    const alScroll = () => {
      if (!pendiente) pendiente = requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener('scroll', alScroll, { passive: true });
    window.addEventListener('resize', alScroll, { passive: true });
    return () => {
      cancelAnimationFrame(pendiente);
      window.removeEventListener('scroll', alScroll);
      window.removeEventListener('resize', alScroll);
    };
  }, []);

  /* Con la hoja abierta la página de atrás no debe desplazarse: en un celular
     el dedo que intenta bajar la lista movía el hero por detrás del vidrio. */
  useEffect(() => {
    if (!abierta) return;
    const raiz = document.documentElement;
    const anterior = raiz.style.overflow;
    raiz.style.overflow = 'hidden';
    const alTeclado = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') setAbierta(false);
    };
    window.addEventListener('keydown', alTeclado);
    return () => {
      raiz.style.overflow = anterior;
      window.removeEventListener('keydown', alTeclado);
    };
  }, [abierta]);

  const cerrar = () => setAbierta(false);

  return (
    <header className={`nav ${compacta ? 'compacta' : ''} ${sobreOscuro && !abierta ? 'sobre-oscuro' : ''} ${abierta ? 'abierta' : ''}`}>
      <nav className="nav-capsula" aria-label="Navegación principal">
        <a className="nav-logo" href="/" aria-label="Inicio de LukApp">
          <BrandWordmark className="logo" />
        </a>

        <div className="nav-enlaces">
          {ENLACES.map(({ href, texto, titulo }) => (
            <a href={href} key={href} title={titulo}>
              {texto}
            </a>
          ))}
        </div>

        <div className="nav-acciones">
          <button type="button" className="nav-entrar" onClick={() => onLogin?.()}>
            Acceder
          </button>
          <a className="boton-pill pequeno" href="/registro" title="Crear una cuenta en LukApp">
            Crear cuenta
          </a>
        </div>

        <button
          type="button"
          className="nav-hamburguesa"
          onClick={() => setAbierta((valor) => !valor)}
          aria-label={abierta ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={abierta}
          aria-controls="nav-hoja"
        >
          <span aria-hidden />
          <span aria-hidden />
        </button>
      </nav>

      {/* La hoja del celular. Está siempre montada y se oculta con `inert`:
          así la transición de entrada y salida puede correr en CSS, y mientras
          está cerrada ni el teclado ni un lector de pantalla caen dentro. */}
      <div id="nav-hoja" className="nav-hoja" inert={!abierta}>
        <div className="nav-hoja-enlaces">
          {ENLACES.map(({ href, texto, titulo }, indice) => (
            <a href={href} key={href} title={titulo} onClick={cerrar} style={{ '--orden': indice } as React.CSSProperties}>
              {texto}
            </a>
          ))}
        </div>
        <div className="nav-hoja-acciones">
          <a className="boton-pill" href="/registro" onClick={cerrar}>
            Crear cuenta gratis
          </a>
          <button
            type="button"
            className="boton-secundario"
            onClick={() => {
              cerrar();
              onLogin?.();
            }}
          >
            Acceder
          </button>
        </div>
      </div>
    </header>
  );
};
