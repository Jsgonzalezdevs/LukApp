import { useMovimientoReducido } from '../../lib/useMovimientoReducido';
import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { Bot, PiggyBank, Repeat, Target, TrendingUp, Wallet, type LucideIcon, Pause, Play } from 'lucide-react';
import { formatCop } from '../../lib/formatCop';
import { CURVA_SUAVE } from './curva';
import { Reveal } from './primitivas';
import { MascotaLuki } from './MascotaLuki';

/* ── Mockups ──────────────────────────────────────────────────────────────
   Cada pestaña dibuja su propia pantalla. Son SVG y CSS, no capturas: pesan
   nada, se ven nítidos en cualquier pantalla y siguen el tema claro/oscuro
   solo. */

const Barra: React.FC<{
  etiqueta: string;
  valor: number;
  tope: number;
  color: string;
  retraso: number;
}> = ({ etiqueta, valor, tope, color, retraso }) => {
  const quieto = useMovimientoReducido();
  const pct = Math.min((valor / tope) * 100, 100);
  const pasado = valor > tope;

  return (
    <div className="mk-barra">
      <div className="mk-barra-fila">
        <span>{etiqueta}</span>
        <span className={pasado ? 'mk-pasado' : ''}>{formatCop(valor)}</span>
      </div>
      <div className="mk-barra-riel">
        <motion.span
          className="mk-barra-lleno"
          style={{ background: color }}
          initial={quieto ? false : { width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, delay: retraso, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
    </div>
  );
};

const MockCajitas: React.FC = () => (
  <div className="mk">
    <span className="mk-titulo">Cajitas</span>
    <Barra etiqueta="Viaje a Santa Marta" valor={1850000} tope={3000000} color="#0ea5e9" retraso={0.1} />
    <Barra etiqueta="Matrícula" valor={2400000} tope={3200000} color="#8b5cf6" retraso={0.2} />
    <Barra etiqueta="Fondo de emergencia" valor={900000} tope={6000000} color="#10b981" retraso={0.3} />
    <p className="mk-nota">Apartada, la plata deja de estar disponible para el resto.</p>
  </div>
);

const MockPresupuestos: React.FC = () => (
  <div className="mk">
    <span className="mk-titulo">Presupuesto de agosto</span>
    <Barra etiqueta="Comida" valor={620000} tope={800000} color="#f59e0b" retraso={0.1} />
    <Barra etiqueta="Transporte" valor={310000} tope={400000} color="#3b82f6" retraso={0.2} />
    <Barra etiqueta="Entretenimiento" valor={280000} tope={200000} color="#ef4444" retraso={0.3} />
    <p className="mk-nota">Te avisa antes de que te pases, no después.</p>
  </div>
);

const DEUDAS = [
  { nombre: 'Visa Davivienda', saldo: 3200000, cuota: 'Corte el 15' },
  { nombre: 'Préstamo a mi mamá', saldo: 800000, cuota: 'Sin fecha' },
  { nombre: 'Celular a cuotas', saldo: 1450000, cuota: '7 de 12' }
];

const MockDeudas: React.FC = () => {
  const quieto = useMovimientoReducido();
  return (
    <div className="mk">
      <span className="mk-titulo">Deudas</span>
      {DEUDAS.map((d, i) => (
        <motion.div
          className="mk-fila"
          key={d.nombre}
          initial={quieto ? false : { opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, delay: 0.1 + i * 0.12 }}
        >
          <div className="mk-fila-texto">
            <span className="mk-fila-nombre">{d.nombre}</span>
            <span className="mk-fila-sub">{d.cuota}</span>
          </div>
          <span className="mk-fila-monto out">{formatCop(d.saldo)}</span>
        </motion.div>
      ))}
      <p className="mk-nota">A quién le debes y quién te debe, en el mismo sitio.</p>
    </div>
  );
};

const RECURRENTES = [
  { nombre: 'Arriendo', monto: 1800000, dia: '1' },
  { nombre: 'Netflix', monto: 38900, dia: '8' },
  { nombre: 'Gimnasio', monto: 120000, dia: '12' },
  { nombre: 'Internet', monto: 95000, dia: '20' }
];

const MockRecurrentes: React.FC = () => {
  const quieto = useMovimientoReducido();
  return (
    <div className="mk">
      <span className="mk-titulo">Cada mes, sin falta</span>
      {RECURRENTES.map((r, i) => (
        <motion.div
          className="mk-fila"
          key={r.nombre}
          initial={quieto ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 + i * 0.1 }}
        >
          <span className="mk-dia">{r.dia}</span>
          <div className="mk-fila-texto">
            <span className="mk-fila-nombre">{r.nombre}</span>
          </div>
          <span className="mk-fila-monto out">−{formatCop(r.monto)}</span>
        </motion.div>
      ))}
      <p className="mk-nota">Llegan en su fecha. Tú solo confirmas.</p>
    </div>
  );
};

const CHARLA = [
  { de: 'yo' as const, texto: '¿En qué se me fue la plata este mes?' },
  {
    de: 'bot' as const,
    texto: 'Comida $620.000 — un 34% más que en julio. Casi todo en domicilios entre semana.'
  },
  { de: 'yo' as const, texto: '¿Cuánto llevo en domicilios?' },
  { de: 'bot' as const, texto: '$287.400 en 19 pedidos. El promedio te da $15.100 cada uno.' }
];

const GESTOS_LUKI = [
  '/brand/luki-pensando-transparente.webp',
  '/brand/luki-sorprendida-transparente.webp'
];

const MockAnalista: React.FC = () => {
  const quieto = useMovimientoReducido();
  return (
    <div className="mk mk-chat">
      <span className="mk-titulo">Pregúntale a tus números</span>
      {CHARLA.map((m, i) => (
        <motion.div
          className={`mk-fila ${m.de}`}
          key={m.texto}
          initial={quieto ? false : { opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.15 + i * 0.35 }}
        >
          {m.de === 'bot' && (
            <MascotaLuki
              className="mk-luki"
              src={GESTOS_LUKI[Math.floor(i / 2) % GESTOS_LUKI.length]}
              alt="Luki pensando sobre tus números"
            />
          )}
          <span className={`mk-burbuja ${m.de}`}>{m.texto}</span>
        </motion.div>
      ))}
    </div>
  );
};

const MESES = [
  { mes: 'Mar', valor: 42 },
  { mes: 'Abr', valor: 58 },
  { mes: 'May', valor: 51 },
  { mes: 'Jun', valor: 73 },
  { mes: 'Jul', valor: 64 },
  { mes: 'Ago', valor: 88 }
];

const MockTendencias: React.FC = () => {
  const quieto = useMovimientoReducido();
  return (
    <div className="mk">
      <span className="mk-titulo">Gasto por mes</span>
      <div className="mk-grafico">
        {MESES.map((m, i) => (
          <div className="mk-columna" key={m.mes}>
            <motion.span
              className={`mk-columna-barra ${i === MESES.length - 1 ? 'destacada' : ''}`}
              initial={quieto ? false : { height: 0 }}
              animate={{ height: `${m.valor}%` }}
              transition={{ duration: 0.7, delay: 0.1 + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
            />
            <span className="mk-columna-mes">{m.mes}</span>
          </div>
        ))}
      </div>
      <p className="mk-nota">Seis meses de historia para ver el patrón, no el susto de hoy.</p>
    </div>
  );
};

/* ── Recorrido ────────────────────────────────────────────────────────── */

const PESTANAS: {
  clave: string;
  Icono: LucideIcon;
  etiqueta: string;
  momento: string;
  relato: string;
  titulo: string;
  texto: string;
  Mockup: React.FC;
}[] = [
  {
    clave: 'cajitas',
    Icono: PiggyBank,
    etiqueta: 'Cajitas',
    momento: 'Antes de gastarla',
    relato: '7:10 a. m. · Apartas $200.000',
    titulo: 'Aparta plata sin sacarla del banco',
    texto:
      'El viaje, la matrícula, el fondo de emergencia. Cada cajita reserva un pedazo de tu saldo para que no te lo gastes sin darte cuenta.',
    Mockup: MockCajitas
  },
  {
    clave: 'presupuestos',
    Icono: Target,
    etiqueta: 'Presupuestos',
    momento: 'Mientras decides',
    relato: '12:45 p. m. · Vas a pedir almuerzo',
    titulo: 'Un techo por categoría',
    texto:
      'Define cuánto quieres gastar en comida, transporte o rumba. Ves el progreso mientras registras, no a fin de mes cuando ya no hay nada que hacer.',
    Mockup: MockPresupuestos
  },
  {
    clave: 'deudas',
    Icono: Wallet,
    etiqueta: 'Deudas',
    momento: 'Cuando toca pagar',
    relato: '3:30 p. m. · Abonas a la tarjeta',
    titulo: 'Tarjetas y préstamos, sin perderles el hilo',
    texto:
      'Saldo de cada tarjeta, fecha de corte, y los préstamos entre amigos que siempre se olvidan. También quién te debe a ti.',
    Mockup: MockDeudas
  },
  {
    clave: 'recurrentes',
    Icono: Repeat,
    etiqueta: 'Recurrentes',
    momento: 'Antes de que se olvide',
    relato: 'Día 8 · Llega el cobro de Netflix',
    titulo: 'Lo que se repite, a un toque',
    texto:
      'Arriendo, suscripciones, gimnasio. Los declaras una vez y aparecen cada mes en su fecha, listos para confirmar.',
    Mockup: MockRecurrentes
  },
  {
    clave: 'analista',
    Icono: Bot,
    etiqueta: 'Analista',
    momento: 'Cuando algo no cuadra',
    relato: '8:20 p. m. · Preguntas por domicilios',
    titulo: 'Preguntas en español, respuestas con tus datos',
    texto:
      '«¿Cuánto llevo en domicilios?» «¿Gasté más que el mes pasado?» Responde con tus cifras, no con consejos genéricos de internet.',
    Mockup: MockAnalista
  },
  {
    clave: 'tendencias',
    Icono: TrendingUp,
    etiqueta: 'Tendencias',
    momento: 'Cuando cierra el mes',
    relato: '31 de agosto · Miras el patrón',
    titulo: 'El patrón, no el susto de hoy',
    texto:
      'Comparaciones mes a mes, categorías que crecen, gastos hormiga que no se sienten hasta que los sumas.',
    Mockup: MockTendencias
  }
];

/** Lo que dura cada momento antes de pasar solo al siguiente. Alcanza para leer
 * el título, el texto y ver terminar la animación del mockup. */
const MS_POR_MOMENTO = 7000;

/**
 * El recorrido por las funciones.
 *
 * Avanza solo mientras se ve, con una barra que se llena dentro de la pestaña
 * activa para que el cambio nunca tome por sorpresa. En cuanto el visitante
 * toca una pestaña, el recorrido automático se detiene: ya eligió lo que quiere
 * ver y quitárselo a los siete segundos sería pelear con él.
 */
export const Funciones: React.FC = () => {
  const [activa, setActiva] = useState(PESTANAS[0].clave);
  const [automatico, setAutomatico] = useState(true);
  const quieto = useMovimientoReducido();
  const recorridoRef = useRef<HTMLDivElement>(null);
  const enVista = useInView(recorridoRef, { amount: 0.4 });
  const indiceActual = Math.max(0, PESTANAS.findIndex((p) => p.clave === activa));
  const actual = PESTANAS[indiceActual];
  const { Mockup } = actual;
  const corriendo = automatico && enVista && !quieto;

  useEffect(() => {
    if (!corriendo) return;
    const id = setTimeout(() => {
      setActiva(PESTANAS[(indiceActual + 1) % PESTANAS.length].clave);
    }, MS_POR_MOMENTO);
    return () => clearTimeout(id);
  }, [corriendo, indiceActual]);

  return (
    <section className="funciones seccion seccion-gris" id="funciones">
      <div className="lp-contenedor ancho">
        <Reveal as="header" className="seccion-cabecera">
          <span className="seccion-etiqueta">Un día con tu plata</span>
          <h2 className="seccion-titulo">
            Seis momentos. <span className="tono-suave">Un mismo hilo.</span>
          </h2>
          <p className="seccion-sub">
            Desde que apartas plata en la mañana hasta que entiendes el mes completo, LukApp
            acompaña cada decisión con el contexto de la anterior.
          </p>
        </Reveal>

        <Reveal className="funciones-recorrido" delay={0.08}>
          <div ref={recorridoRef}>
            <div className="segmentado-envoltura">
              <div className="segmentado" role="group" aria-label="Momentos que LukApp acompaña">
                {PESTANAS.map(({ clave, Icono, etiqueta }) => {
                  const esActiva = clave === activa;
                  return (
                    <button
                      key={clave}
                      type="button"
                      aria-pressed={esActiva}
                      aria-controls="funciones-detalle"
                      className={`segmento ${esActiva ? 'activo' : ''}`}
                      onClick={() => {
                        setAutomatico(false);
                        setActiva(clave);
                      }}
                    >
                      {esActiva && (
                        <motion.span
                          layoutId="segmento-indicador"
                          className="segmento-indicador"
                          transition={quieto ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 }}
                        >
                          {/* Se monta de nuevo con cada momento para que la
                              barra arranque vacía junto con su temporizador. */}
                          {corriendo && (
                            <span
                              key={clave}
                              className="segmento-progreso"
                              style={{ animationDuration: `${MS_POR_MOMENTO}ms` }}
                            />
                          )}
                        </motion.span>
                      )}
                      <span className="segmento-contenido">
                        <Icono size={16} strokeWidth={2} aria-hidden />
                        {etiqueta}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {!quieto && (
              <div className="funciones-controles">
                <button type="button" className="funciones-pausa" onClick={() => setAutomatico(!automatico)}>
                  {automatico ? <Pause size={13} strokeWidth={2.4} aria-hidden /> : <Play size={13} strokeWidth={2.4} aria-hidden />}
                  {automatico ? 'Pausar recorrido' : 'Reanudar recorrido'}
                </button>
              </div>
            )}

            {/* Mientras avanza solo no se anuncia: un lector de pantalla leería
                el texto completo cada siete segundos. */}
            <div className="funciones-escena" id="funciones-detalle" aria-live={corriendo ? 'off' : 'polite'}>
              <motion.div
                key={actual.clave}
                className="funciones-texto"
                initial={quieto ? false : { opacity: 0, y: 14, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.6, ease: CURVA_SUAVE }}
              >
                <p className="funciones-meta">
                  <span>{String(indiceActual + 1).padStart(2, '0')} / {String(PESTANAS.length).padStart(2, '0')}</span>
                  <span>{actual.momento}</span>
                </p>
                <h3>{actual.titulo}</h3>
                <p className="funciones-parrafo">{actual.texto}</p>
                <p className="funciones-relato">{actual.relato}</p>
              </motion.div>

              <motion.div
                key={`${actual.clave}-visual`}
                className="funciones-visual"
                initial={quieto ? false : { opacity: 0, y: 22, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.7, ease: CURVA_SUAVE, delay: quieto ? 0 : 0.05 }}
              >
                <Mockup />
              </motion.div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
