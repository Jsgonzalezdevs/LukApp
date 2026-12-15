import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { BrandWordmark } from './BrandWordmark';
import { Hero } from './landing/Hero';
import { InsigniaGooglePlay } from './landing/InsigniaGooglePlay';
import { MascotaLuki } from './landing/MascotaLuki';
import { Navegacion } from './landing/Navegacion';
import { Reveal } from './landing/primitivas';
import { SelectorTema } from './landing/SelectorTema';
import { useTema } from '../data/useTema';
import type { Tema } from '../data/useTema';
import '../styles/LandingLukApp.css';
import { guardarConsentimientoAnalitica, pideConsentimientoAnalitica, registrarVisita } from '../../../lib/visita';
import { UVT_POR_DEFECTO } from '../lib/gmf';

/* El hero y la navegación forman el primer viewport y llegan con el paquete
   inicial. Estas secciones viven por debajo: separarlas reduce el JS crítico
   sin volver a mostrar un fallback distinto antes de la portada. */
const Manifiesto = lazy(() => import('./landing/Manifiesto').then(({ Manifiesto }) => ({ default: Manifiesto })));
const DemoParser = lazy(() => import('./landing/DemoParser').then(({ DemoParser }) => ({ default: DemoParser })));
const Destacados = lazy(() => import('./landing/Destacados').then(({ Destacados }) => ({ default: Destacados })));
const Funciones = lazy(() => import('./landing/Funciones').then(({ Funciones }) => ({ default: Funciones })));
const SeccionApplePay = lazy(() => import('./landing/SeccionApplePay').then(({ SeccionApplePay }) => ({ default: SeccionApplePay })));
const Cupo4x1000 = lazy(() => import('./landing/Cupo4x1000').then(({ Cupo4x1000 }) => ({ default: Cupo4x1000 })));
const PlanesYPreguntas = lazy(() => import('./landing/PlanesYPreguntas').then(({ PlanesYPreguntas }) => ({ default: PlanesYPreguntas })));

/** Descarga cada sección cuando está cerca de ser visible, no al montar la
 * portada. Así el primer viewport no compite con el resto de la landing por
 * CPU, parseo y memoria, algo especialmente caro en teléfonos. */
const SeccionDiferida: React.FC<{ children: React.ReactNode; altura?: string }> = ({ children, altura = 'min(72vh, 560px)' }) => {
  const [activa, setActiva] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activa || !ref.current) return;
    // En navegadores antiguos la portada debe seguir completa: la sección se
    // carga de una vez en vez de depender de una API de observación opcional.
    if (!('IntersectionObserver' in window)) {
      setActiva(true);
      return;
    }
    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (entrada.isIntersecting) {
          setActiva(true);
          observador.disconnect();
        }
      },
      { rootMargin: '800px 0px' },
    );
    observador.observe(ref.current);
    return () => observador.disconnect();
  }, [activa]);

  return <div ref={ref} style={!activa ? { minHeight: altura } : undefined}>{activa && <Suspense fallback={null}>{children}</Suspense>}</div>;
};

/* La barra del navegador del celular se tiñe con `theme-color`. El del HTML es
   el de la app —crema y morado— porque el mismo index sirve a las dos, y sobre
   el blanco y el negro de la portada se veía como una franja ajena. */
const COLOR_BARRA_NAVEGADOR = { claro: '#ffffff', oscuro: '#000000' } as const;

const useColorBarraNavegador = (tema: Tema) => {
  useEffect(() => {
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const originales = metas.map((meta) => meta.content);
    metas.forEach((meta) => {
      // Con un tema elegido a mano, las dos etiquetas dicen lo mismo: la de
      // `media` oscura seguiría al sistema y pintaría la barra al revés.
      const oscura = tema === 'sistema' ? meta.media.includes('dark') : tema === 'oscuro';
      meta.content = oscura ? COLOR_BARRA_NAVEGADOR.oscuro : COLOR_BARRA_NAVEGADOR.claro;
    });
    // Al salir de la portada hacia la app, la app recupera su color.
    return () => metas.forEach((meta, i) => {
      meta.content = originales[i];
    });
  }, [tema]);
};

interface LandingProps {
  onGetStarted?: () => void;
  onLogin?: () => void;
}

export const LandingLukApp: React.FC<LandingProps> = ({
  onGetStarted,
  onLogin
}) => {
  const [mostrarConsentimientoAnalitica, setMostrarConsentimientoAnalitica] = useState(pideConsentimientoAnalitica);
  // El mismo tema que se elige dentro de la app, guardado en el mismo sitio:
  // quien ya lo escogió allá ve la portada igual, y al revés.
  const { tema, setTema } = useTema();
  useColorBarraNavegador(tema);

  const handleGetStarted = () => {
    onGetStarted?.();
  };

  return (
    <div className="landing-finanzas">
      {mostrarConsentimientoAnalitica && (
        <aside className="consentimiento vidrio" aria-label="Preferencia de analítica">
          <p className="consentimiento-titulo">Términos y privacidad</p>
          <p className="consentimiento-texto">
            Al aceptar, confirmas que conoces nuestros <a href="/legal#terminos">Términos y condiciones</a> y nuestra{' '}
            <a href="/legal#privacidad">Política de privacidad</a>, incluida la analítica opcional descrita allí.
          </p>
          <div className="consentimiento-acciones">
            <button
              type="button"
              className="boton-pill pequeno"
              onClick={() => {
                guardarConsentimientoAnalitica(true);
                setMostrarConsentimientoAnalitica(false);
                registrarVisita();
              }}
            >
              Aceptar
            </button>
            <button
              type="button"
              className="boton-secundario pequeno"
              onClick={() => {
                guardarConsentimientoAnalitica(false);
                setMostrarConsentimientoAnalitica(false);
              }}
            >
              Declinar
            </button>
          </div>
        </aside>
      )}
      <a className="saltar-contenido" href="#contenido-principal">
        Saltar al contenido principal
      </a>

      <Navegacion onLogin={onLogin} />

      <main id="contenido-principal">
        <Hero onGetStarted={handleGetStarted} />
        <SeccionDiferida altura="60vh">
          <Manifiesto />
        </SeccionDiferida>
        <SeccionDiferida>
          <DemoParser />
        </SeccionDiferida>
        <SeccionDiferida>
          <Destacados />
        </SeccionDiferida>
        <SeccionDiferida>
          <Funciones />
        </SeccionDiferida>
        <SeccionDiferida>
          <SeccionApplePay />
        </SeccionDiferida>
        <SeccionDiferida>
          <Cupo4x1000 />
        </SeccionDiferida>

        {/* Se carga aparte pero no espera al scroll, como las secciones
            diferidas: es texto que los buscadores deben leer aunque nadie baje
            hasta aquí. */}
        <Suspense fallback={null}>
          <PlanesYPreguntas onGetStarted={handleGetStarted} />
        </Suspense>

        {/* El cierre no se difiere: es una imagen y dos botones, y diferirlo
            dejaba un hueco en blanco justo donde el visitante decide. */}
        <section className="cierre seccion seccion-gris" aria-labelledby="titulo-cierre">
          <Reveal className="lp-contenedor cierre-contenido">
            <MascotaLuki className="cierre-luki" />
            <h2 id="titulo-cierre" className="seccion-titulo">
              Tu plata, bajo control. <span className="tono-suave">Desde hoy.</span>
            </h2>
            <p className="seccion-sub">Crea tu cuenta gratis y anota tu primer gasto en segundos.</p>
            <div className="cierre-acciones">
              <button type="button" className="boton-pill grande" onClick={handleGetStarted}>
                Empieza gratis
              </button>
              <button type="button" className="enlace-flecha" onClick={() => onLogin?.()}>
                Ya tengo cuenta
                <ChevronRight size={18} strokeWidth={2.2} aria-hidden />
              </button>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="pie">
        <div className="lp-contenedor">
          {/* Las notas al pie, como en las páginas de producto: lo que una
              promesa de arriba necesita para ser exacta va aquí, completo, en
              vez de llenar de asteriscos los titulares. */}
          <div className="pie-notas">
            <p>
              LukApp no se conecta directamente a tu banco. Tú decides qué movimientos registrar y qué extracto
              PDF importar; los extractos se leen con ayuda de IA y siempre los revisas antes de guardarlos.
            </p>
            <p>
              Los cálculos del 4×1000 usan la UVT de {UVT_POR_DEFECTO.anio} ({UVT_POR_DEFECTO.fuente}). El registro
              automático con Apple Pay requiere un iPhone compatible y la app Atajos de Apple. Google Play y el
              logotipo de Google Play son marcas comerciales de Google LLC.
            </p>
          </div>

          <div className="pie-columnas">
            <div className="pie-marca">
              <BrandWordmark className="pie-logo" />
              <p>Tu dinero, bajo control.</p>
              <InsigniaGooglePlay className="pie-tienda" diferida />
            </div>
            <div className="pie-columna">
              <h2>Explora</h2>
              <a href="#demo">Pruébalo</a>
              <a href="#funciones">Funciones</a>
              <a href="#apple-pay">Apple Pay</a>
              <a href="#cuatro-por-mil">4×1000</a>
              <a href="/funciones">Todas las funciones</a>
              <a href="/precios">Precios</a>
              <a href="/comparar-apps-de-finanzas">Comparar apps</a>
              <a href="/blog">Blog</a>
            </div>
            <div className="pie-columna">
              <h2>Legal</h2>
              <a href="/legal#privacidad">Política de privacidad</a>
              <a href="/legal#terminos">Términos y condiciones</a>
              <a href="/legal#almacenamiento">Almacenamiento y analítica</a>
              <a href="/legal#datos">Tus derechos sobre los datos</a>
              <a href="/eliminar-datos">Solicitar eliminación de datos</a>
            </div>
            <div className="pie-columna">
              <h2>Contacto</h2>
              <a href="mailto:jsgonzalezdevs@gmail.com">jsgonzalezdevs@gmail.com</a>
              <a href="https://www.instagram.com/lukapp.app/" target="_blank" rel="noopener noreferrer">Instagram</a>
            </div>
          </div>

          <div className="pie-base">
            <div className="pie-base-textos">
              <p>© 2026 LukApp. Todos los derechos reservados.</p>
              <p>Hecha para Colombia.</p>
            </div>
            <SelectorTema tema={tema} onCambiar={setTema} />
          </div>
        </div>
      </footer>
    </div>
  );
};
