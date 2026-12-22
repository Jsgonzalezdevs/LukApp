import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { Camera, Check, ChevronRight, FileText, Keyboard, Mic, PenLine, Repeat, type LucideIcon } from 'lucide-react';
import { useMovimientoReducido } from '../../lib/useMovimientoReducido';
import { CATALOGO_BASE } from '../../categorias';
import { MascotaLuki } from './MascotaLuki';
import { CURVA_SUAVE } from './curva';
import { Reveal } from './primitivas';

/* ── Voz ──────────────────────────────────────────────────────────────────
   La onda se dibuja con barras de CSS que laten a destiempo. Cada barra tiene
   su propia altura base: una onda pareja se ve como un ecualizador de equipo de
   sonido, y una irregular se ve como una voz. */
const ALTURAS_ONDA = [0.35, 0.6, 0.9, 0.55, 0.8, 1, 0.7, 0.45, 0.85, 0.6, 0.95, 0.5, 0.75, 0.4, 0.65, 0.9, 0.55, 0.8, 0.45, 0.7, 0.35, 0.6];

const VisualVoz: React.FC<{ activa: boolean }> = ({ activa }) => (
  <div className={`voz ${activa ? 'activa' : ''}`} aria-hidden>
    <div className="voz-capsula">
      <span className="voz-boton">
        <Mic size={18} strokeWidth={2.2} />
      </span>
      <span className="voz-onda">
        {ALTURAS_ONDA.map((altura, i) => (
          <i key={i} style={{ '--alto': altura, '--retraso': `${(i % 7) * -0.13}s` } as React.CSSProperties} />
        ))}
      </span>
    </div>
    <p className="voz-frase">«cuarenta mil en el almuerzo»</p>
    <div className="voz-resultado">
      <span className="voz-emoji">🍔</span>
      <span className="voz-textos">
        <strong>Almuerzo</strong>
        <small>Comida · hoy</small>
      </span>
      <span className="monto-salida">−$40.000</span>
    </div>
  </div>
);

/* ── Hábito ───────────────────────────────────────────────────────────────
   Tres semanas que se marcan una a una. Solo corre mientras se ve: veintiún
   temporizadores encadenados detrás de la pantalla son batería sin público. */
const DIAS = 21;

const VisualHabito: React.FC<{ activa: boolean }> = ({ activa }) => {
  const quieto = useMovimientoReducido();
  const [marcados, setMarcados] = useState(quieto ? DIAS : 0);

  useEffect(() => {
    if (quieto) {
      setMarcados(DIAS);
      return;
    }
    if (!activa) return;
    const espera = marcados >= DIAS ? 1600 : 380;
    const id = setTimeout(() => setMarcados((n) => (n >= DIAS ? 0 : n + 1)), espera);
    return () => clearTimeout(id);
  }, [activa, marcados, quieto]);

  return (
    <div className="habito" aria-hidden>
      <div className="habito-rejilla">
        {Array.from({ length: DIAS }, (_, i) => (
          <span key={i} className={`habito-dia ${i < marcados ? 'marcado' : ''} ${i === marcados - 1 ? 'reciente' : ''}`}>
            {i < marcados && <Check size={11} strokeWidth={3.2} />}
          </span>
        ))}
      </div>
      <p className="habito-racha">
        <strong>{marcados}</strong> {marcados === 1 ? 'día' : 'días'} seguidos
      </p>
    </div>
  );
};

/* ── Extracto ─────────────────────────────────────────────────────────── */
const FILAS_EXTRACTO = [
  { emoji: '🛒', nombre: 'Éxito Laureles', monto: '−$184.200' },
  { emoji: '🚕', nombre: 'Uber', monto: '−$15.300' },
  { emoji: '🎬', nombre: 'Netflix', monto: '−$38.900' },
];

const VisualExtracto: React.FC = () => (
  <div className="extracto" aria-hidden>
    <div className="extracto-documento">
      <FileText size={20} strokeWidth={1.8} />
      <span>Extracto.pdf</span>
    </div>
    <div className="extracto-filas">
      {FILAS_EXTRACTO.map(({ emoji, nombre, monto }) => (
        <div className="extracto-fila" key={nombre}>
          <span>{emoji}</span>
          <span className="extracto-nombre">{nombre}</span>
          <span className="monto-salida">{monto}</span>
        </div>
      ))}
      <p className="extracto-total">84 movimientos listos para revisar</p>
    </div>
  </div>
);

/* ── Apple Pay ────────────────────────────────────────────────────────── */
const VisualApplePay: React.FC = () => (
  <div className="tarjeta-pago" aria-hidden>
    <div className="tarjeta-pago-plastico">
      <span className="tarjeta-pago-chip" />
      <span className="tarjeta-pago-numero">•••• 4821</span>
    </div>
    <span className="tarjeta-pago-sello vidrio">
      <Check size={14} strokeWidth={3} />
      Anotado en LukApp
    </span>
  </div>
);

/* ── Panorama ─────────────────────────────────────────────────────────────
   Nombre, emoji y color salen del catálogo de la app, no de aquí: si mañana
   «Hogar» cambia de color dentro de LukApp, la portada no puede quedarse
   enseñando el de antes. */
const PANORAMA: { clave: string; monto: string; alto: number }[] = [
  { clave: 'hogar', monto: '420K', alto: 0.92 },
  { clave: 'transporte', monto: '352K', alto: 0.8 },
  { clave: 'mercado', monto: '328K', alto: 0.74 },
  { clave: 'comida', monto: '292K', alto: 0.66 },
  { clave: 'servicios', monto: '185K', alto: 0.46 },
  { clave: 'entretenimiento', monto: '130K', alto: 0.34 },
  { clave: 'salud', monto: '94K', alto: 0.26 },
];

const CATEGORIAS = PANORAMA.map(({ clave, monto, alto }) => {
  const { emoji, nombre, color } = CATALOGO_BASE.de(clave);
  return { emoji, nombre, color, monto, alto };
});

const VisualPanorama: React.FC<{ activa: boolean }> = ({ activa }) => {
  const quieto = useMovimientoReducido();
  return (
    <div className="panorama" aria-hidden>
      {CATEGORIAS.map(({ emoji, nombre, monto, alto, color }, i) => (
        <div className="panorama-columna" key={nombre}>
          <span className="panorama-monto">{monto}</span>
          <span className="panorama-riel">
            {/* Se anima la altura y no `scaleY`: escalar aplastaría las esquinas
                redondeadas de las barras bajas hasta volverlas óvalos. */}
            <motion.span
              className="panorama-barra"
              style={{ background: `linear-gradient(to top, ${color}, color-mix(in srgb, ${color} 55%, white))` }}
              initial={quieto ? false : { height: '0%' }}
              animate={{ height: activa || quieto ? `${alto * 100}%` : '0%' }}
              transition={{ duration: 1.1, delay: 0.15 + i * 0.07, ease: CURVA_SUAVE }}
            />
          </span>
          <span className="panorama-emoji">{emoji}</span>
          <span className="panorama-nombre">{nombre}</span>
        </div>
      ))}
    </div>
  );
};

/* ── Las demás formas ─────────────────────────────────────────────────── */
const OTRAS_FORMAS: { Icono: LucideIcon; texto: string }[] = [
  { Icono: Camera, texto: 'Foto del recibo' },
  { Icono: Keyboard, texto: 'Escribiendo' },
  { Icono: Repeat, texto: 'Recurrentes' },
  { Icono: PenLine, texto: 'A mano' },
];

/** Voz, Apple Pay y extracto tienen su propia tarjeta; estas son el resto. */
const TOTAL_FORMAS = 3 + OTRAS_FORMAS.length;

const NUMEROS = ['', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];

/**
 * Lo esencial de LukApp en una sola cuadrícula.
 *
 * Reemplaza tres secciones que contaban lo mismo por partes —las tres columnas
 * animadas, la banda de cifras y la lista de formas de anotar—. Juntas, el
 * visitante ve el producto entero de un vistazo; separadas, tenía que armarlo
 * él bajando tres pantallas. Cada celda dice una sola cosa y la demuestra con
 * su dibujo, sin párrafos que expliquen el dibujo.
 */
export const Destacados: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  /* Las animaciones de las celdas se encienden y apagan con la sección: al
     salir de pantalla se detienen, al volver arrancan donde estaban. */
  const enVista = useInView(ref, { amount: 0.15 });

  return (
    <section className="destacados seccion" id="destacados">
      <div className="lp-contenedor ancho">
        <Reveal as="header" className="seccion-cabecera">
          <span className="seccion-etiqueta">Todo en un lugar</span>
          <h2 className="seccion-titulo">
            Lo que necesitas. <span className="tono-suave">Nada que sobre.</span>
          </h2>
        </Reveal>

        <div className="bento" ref={ref}>
          <Reveal as="article" className="bento-celda ancha bento-voz">
            <div className="bento-cabecera">
              <h3 className="bento-titulo">Habla y queda anotado.</h3>
              <p className="bento-texto">
                Mantén el botón y cuenta el gasto en voz alta. LukApp lo transcribe, le pone categoría
                y lo registra.
              </p>
            </div>
            <VisualVoz activa={enVista} />
          </Reveal>

          <Reveal as="article" className="bento-celda" delay={0.06}>
            <div className="bento-cabecera">
              <h3 className="bento-titulo">Crea el hábito.</h3>
              <p className="bento-texto">Cuando anotar toma segundos, de verdad lo haces.</p>
            </div>
            <VisualHabito activa={enVista} />
          </Reveal>

          <Reveal as="article" className="bento-celda">
            <div className="bento-cabecera">
              <h3 className="bento-titulo">El extracto, leído por ti.</h3>
              <p className="bento-texto">
                Sube el PDF de cualquier banco colombiano. La IA identifica cada movimiento y tú lo
                revisas antes de importar.
              </p>
            </div>
            <VisualExtracto />
          </Reveal>

          <Reveal as="article" className="bento-celda bento-applepay" delay={0.06}>
            <div className="bento-cabecera">
              <h3 className="bento-titulo">Apple Pay, automático.</h3>
              <p className="bento-texto">Cada pago con tu iPhone se anota solo con Atajos.</p>
              <a className="enlace-flecha pequeno" href="#apple-pay">
                Cómo activarlo
                <ChevronRight size={16} strokeWidth={2.2} aria-hidden />
              </a>
            </div>
            <VisualApplePay />
          </Reveal>

          <Reveal as="article" className="bento-celda bento-luki" delay={0.12}>
            <div className="bento-cabecera">
              <h3 className="bento-titulo">Pregúntale a Luki.</h3>
              <p className="bento-texto">Responde con tus cifras, no con consejos genéricos.</p>
            </div>
            <div className="luki-charla" aria-hidden>
              <span className="luki-burbuja yo">¿Cuánto llevo en domicilios?</span>
              <div className="luki-respuesta">
                <MascotaLuki
                  className="luki-avatar"
                  src="/brand/luki-pensando-transparente.webp"
                  alt="Luki pensando sobre tus números"
                />
                <span className="luki-burbuja bot">$287.400 en 19 pedidos este mes.</span>
              </div>
            </div>
          </Reveal>

          <Reveal as="article" className="bento-celda ancha bento-panorama">
            <div className="bento-cabecera">
              <h3 className="bento-titulo">Ve el panorama completo.</h3>
              <p className="bento-texto">
                En qué se va tu plata, mes a mes. Los gastos hormiga aparecen antes de que duelan.
              </p>
            </div>
            <VisualPanorama activa={enVista} />
          </Reveal>

          <Reveal as="article" className="bento-celda bento-formas" delay={0.06}>
            <div className="bento-cabecera">
              <p className="bento-cifra">{TOTAL_FORMAS}</p>
              <h3 className="bento-titulo">
                {NUMEROS[TOTAL_FORMAS].replace(/^./, (l) => l.toUpperCase())} formas de anotar.
              </h3>
              <p className="bento-texto">Usa la que te quede más fácil hoy.</p>
            </div>
            <ul className="formas-chips">
              {OTRAS_FORMAS.map(({ Icono, texto }) => (
                <li key={texto}>
                  <Icono size={15} strokeWidth={2} aria-hidden />
                  {texto}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </section>
  );
};
