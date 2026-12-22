import React, { Suspense, useEffect, useRef, useState } from 'react';

/** Cuánto se deja quieta la portada, ya cargada, antes de traer lo que falta. */
const MS_DE_CALMA = 3500;
/** Lo que se espera a que aparezca la sección de un enlace antes de desistir. */
const MS_PARA_LLEGAR = 5000;
const PENDIENTE = 'data-seccion-pendiente';

/**
 * Descarga cada sección cuando está cerca de ser visible, no al montar la
 * portada. Así el primer viewport no compite con el resto de la landing por
 * CPU, parseo y memoria, algo especialmente caro en teléfonos.
 *
 * El hueco conserva su alto mientras el código de la sección llega. Antes lo
 * perdía apenas se activaba: la siguiente sección subía, quedaba cerca, se
 * activaba también, y la portada terminaba bajando las seis de una vez.
 */
export const SeccionDiferida: React.FC<{ children: React.ReactNode; altura?: string; ya?: boolean }> = ({
  children, altura = 'min(72vh, 560px)', ya = false,
}) => {
  const [cerca, setCerca] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const activa = ya || cerca;

  useEffect(() => {
    if (activa || !ref.current) return;
    // En navegadores antiguos la portada debe seguir completa: la sección se
    // carga de una vez en vez de depender de una API de observación opcional.
    if (!('IntersectionObserver' in window)) {
      setCerca(true);
      return;
    }
    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (entrada?.isIntersecting) {
          setCerca(true);
          observador.disconnect();
        }
      },
      { rootMargin: '500px 0px' },
    );
    observador.observe(ref.current);
    return () => observador.disconnect();
  }, [activa]);

  const hueco = <div style={{ minHeight: altura }} {...{ [PENDIENTE]: '' }} />;
  return <div ref={ref}>{activa ? <Suspense fallback={hueco}>{children}</Suspense> : hueco}</div>;
};

/**
 * Cuándo dejar de diferir y traer todas las secciones: con la portada ya quieta
 * —para que al bajar no haya huecos— o si alguien toca un enlace del menú a una
 * sección que todavía no existe. En ese segundo caso, además, la lleva hasta
 * allá: el navegador lo intentó al tocar y no encontró a dónde ir.
 */
export const useTodasLasSecciones = (): boolean => {
  const [todas, setTodas] = useState(() => window.location.hash.length > 1);

  useEffect(() => {
    if (todas) return;
    const traer = () => setTodas(true);
    window.addEventListener('hashchange', traer);

    // Quien pidió ahorrar datos solo baja lo que de verdad mira.
    const ahorra = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const alCargar = () => { if (!ahorra) espera = setTimeout(traer, MS_DE_CALMA); };
    if (document.readyState === 'complete') alCargar();
    else window.addEventListener('load', alCargar, { once: true });

    return () => {
      window.removeEventListener('hashchange', traer);
      window.removeEventListener('load', alCargar);
      if (espera) clearTimeout(espera);
    };
  }, [todas]);

  useEffect(() => {
    if (!todas) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const limite = performance.now() + MS_PARA_LLEGAR;
    let cuadro = 0;
    const llegar = () => {
      // Se espera a que no quede ningún hueco: las secciones de arriba cambian
      // de alto al llegar y correrían de sitio a la que se está buscando.
      const falta = document.querySelector(`[${PENDIENTE}]`) !== null;
      if (falta && performance.now() < limite) cuadro = requestAnimationFrame(llegar);
      else document.getElementById(id)?.scrollIntoView();
    };
    llegar();
    return () => cancelAnimationFrame(cuadro);
  }, [todas]);

  return todas;
};
