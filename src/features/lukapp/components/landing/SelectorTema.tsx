import React, { useRef } from 'react';
import { flushSync } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Monitor, Moon, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { TEMAS } from '../../data/useTema';
import type { Tema } from '../../data/useTema';

const ICONO: Record<Tema, LucideIcon> = {
  claro: Sun,
  oscuro: Moon,
  sistema: Monitor,
};

interface SelectorTemaProps {
  tema: Tema;
  onCambiar: (tema: Tema) => void;
}

/**
 * El selector de tema del pie de la portada. Tres opciones y no un interruptor,
 * igual que `TemaToggle` en la app: con dos estados no habría forma de volver a
 * «seguir al sistema», que es lo que casi todo el mundo quiere.
 *
 * Es un grupo de radios de verdad y no tres botones sueltos: una sola parada de
 * Tab y las flechas mueven la elección, que es lo que un lector de pantalla
 * anuncia y lo que alguien con teclado espera de un control segmentado.
 */
export const SelectorTema: React.FC<SelectorTemaProps> = ({ tema, onCambiar }) => {
  const quieto = useReducedMotion();
  const botones = useRef<(HTMLButtonElement | null)[]>([]);

  const elegir = (siguiente: Tema) => {
    if (siguiente === tema) return;
    const aplicar = () => {
      // El atributo se pone aquí y no se espera al efecto de `useTema`: la
      // transición fotografía la página apenas vuelve esta función, y el efecto
      // llegaría tarde para salir en la foto nueva.
      const raiz = document.documentElement;
      if (siguiente === 'sistema') raiz.removeAttribute('data-tema');
      else raiz.setAttribute('data-tema', siguiente);
      flushSync(() => onCambiar(siguiente));
    };
    // El cambio se funde en vez de saltar de golpe. Sin la API, o con el
    // movimiento reducido, el cambio es inmediato y la portada sigue igual.
    if (!quieto && 'startViewTransition' in document) document.startViewTransition(aplicar);
    else aplicar();
  };

  const alTeclear = (evento: React.KeyboardEvent<HTMLButtonElement>, indice: number) => {
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[evento.key];
    if (!paso) return;
    evento.preventDefault();
    const destino = (indice + paso + TEMAS.length) % TEMAS.length;
    elegir(TEMAS[destino].id);
    botones.current[destino]?.focus();
  };

  return (
    <div className="selector-tema" role="radiogroup" aria-label="Tema">
      {TEMAS.map((opcion, indice) => {
        const activa = opcion.id === tema;
        const Icono = ICONO[opcion.id];
        return (
          <button
            key={opcion.id}
            ref={(nodo) => {
              botones.current[indice] = nodo;
            }}
            type="button"
            role="radio"
            aria-checked={activa}
            tabIndex={activa ? 0 : -1}
            className={`selector-tema-opcion ${activa ? 'activa' : ''}`}
            onClick={() => elegir(opcion.id)}
            onKeyDown={(evento) => alTeclear(evento, indice)}
          >
            {/* Una sola pastilla que viaja entre opciones: así se lee como un
                control segmentado y no como tres botones que se encienden. */}
            {activa && (
              <motion.span
                layoutId="selector-tema-marca"
                className="selector-tema-marca"
                transition={quieto ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 40 }}
                aria-hidden
              />
            )}
            <Icono className="selector-tema-icono" size={14} strokeWidth={2.2} aria-hidden />
            <span className="selector-tema-nombre">{opcion.label}</span>
          </button>
        );
      })}
    </div>
  );
};
