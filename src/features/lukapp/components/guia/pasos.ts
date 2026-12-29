import type { SectionId } from '../../sections';

/**
 * Lo que dice la guía, separado de lo que la pinta.
 *
 * Cada paso apunta a un elemento real de la app por `data-guia`. Ese atributo
 * es el contrato: la guía no sabe nada de la estructura de ninguna vista, solo
 * busca una marca. Así se puede reordenar una pantalla entera sin que la guía
 * se entere, y si la marca desaparece el paso se salta solo en vez de salir
 * flotando sin señalar nada.
 *
 * CÓMO SE ESCRIBE UN PASO
 * Está pensado para quien no lee: el dedo y el dibujo hacen el trabajo y el
 * texto solo acompaña. Un paso = una sola cosa, y el texto habla únicamente de
 * lo que está iluminado. Si hace falta mencionar algo más, es otro paso.
 * `pasos.test.ts` vigila el largo y que cada ancla exista de verdad.
 */
export interface PasoGuia {
  /** El valor de `data-guia` del elemento al que apunta. */
  ancla: string;
  /** Otra ancla, por si la primera no está: la pestaña existe siempre, el contenido no. */
  respaldo?: string;
  emoji: string;
  titulo: string;
  texto: string;
  /** Cuánto se separa el recorte del elemento. Las píldoras piden menos aire. */
  aire?: number;
  /** El radio del recorte, para que abrace la forma de lo que ilumina. */
  radio?: number;
  /** Tocar lo iluminado solo pasa al siguiente. Para lo que se mira y no se usa. */
  soloMirar?: boolean;
  /** El dedo va de lado a lado: lo señalado es toda la fila y no su centro. */
  recorrer?: boolean;
}

/**
 * EL RECORRIDO BÁSICO — sale una sola vez, al terminar la bienvenida.
 *
 * Son cuatro y no diez a propósito. Lo que alguien necesita para no estar
 * perdido el primer día es saber qué número está mirando, cómo se mete algo, y
 * por dónde se mueve. Qué hay en cada pestaña se explica al entrar a ella.
 */
export const PASOS_BASICOS: PasoGuia[] = [
  {
    ancla: 'saldo',
    emoji: '💰',
    titulo: 'Tu plata',
    texto: 'Esto es lo que tienes libre para gastar.',
    aire: 10,
    radio: 20,
    // El número lleva a Mes. Irse de Inicio en el primer paso dejaba a la guía
    // sin nada que señalar.
    soloMirar: true,
  },
  {
    ancla: 'anotar-voz',
    emoji: '🎙️',
    titulo: 'Anota hablando',
    texto: 'Toca aquí y di: «gasté 10 mil en almuerzo».',
    aire: 8,
    radio: 999,
  },
  {
    ancla: 'anotar-mano',
    emoji: '✍️',
    titulo: 'O escríbelo',
    texto: 'Toca el teclado y pon cuánto gastaste.',
    aire: 4,
    radio: 999,
  },
  {
    ancla: 'nav',
    emoji: '🧭',
    titulo: 'Muévete por aquí',
    texto: 'Cada dibujo abre una pantalla. ¡Prueba uno!',
    aire: 2,
    radio: 999,
    recorrer: true,
  },
];

/**
 * LOS GLOBOS DE EXPLORACIÓN — uno por sitio, la primera vez que se entra.
 *
 * Señalan algo de adentro que está siempre, aunque la cuenta sea nueva y no
 * haya datos. Antes señalaban la pestaña que la persona acababa de tocar
 * mientras el texto hablaba de lo que había arriba. La pestaña queda de
 * respaldo por si algún día el elemento cambia.
 */
export const PASOS_POR_SECCION: Partial<Record<SectionId, PasoGuia[]>> = {
  dinero: [{
    ancla: 'dinero-cuenta',
    respaldo: 'nav-dinero',
    emoji: '👛',
    titulo: 'Tus cuentas',
    texto: 'Cada una es un lugar donde guardas plata.',
    aire: 4,
    radio: 20,
    soloMirar: true,
  }, {
    ancla: 'dinero-agregar',
    respaldo: 'nav-dinero',
    emoji: '🆕',
    titulo: 'Crea otra cuenta',
    texto: 'Toca aquí y ponle un nombre. Nunca pedimos claves.',
    aire: 4,
    radio: 20,
  }],
  mes: [{
    ancla: 'mes-balance',
    respaldo: 'nav-mes',
    emoji: '📊',
    titulo: 'Tu mes',
    texto: 'Aquí ves cuánto te entró y cuánto gastaste.',
    aire: 8,
    radio: 20,
    soloMirar: true,
  }],
  asesor: [{
    ancla: 'asesor-pregunta',
    respaldo: 'nav-asesor',
    emoji: '🦦',
    titulo: 'Pregúntale a Luki',
    texto: 'Escribe aquí: «¿en qué gasté más?».',
    aire: 4,
    radio: 999,
  }],
  calendario: [{
    ancla: 'calendario-anadir',
    respaldo: 'nav-mes',
    emoji: '📅',
    titulo: 'Tus pagos',
    texto: 'Toca aquí para anotar uno que se repite, como el arriendo.',
    aire: 6,
    radio: 999,
  }],
  ajustes: [{
    ancla: 'mas-buscar',
    respaldo: 'nav-ajustes',
    emoji: '🔎',
    titulo: '¿Buscas algo?',
    texto: 'Toca aquí y escribe lo que necesitas.',
    aire: 4,
    radio: 16,
  }],
};
