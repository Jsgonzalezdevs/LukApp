import React from 'react';
import { IMAGEN_GOOGLE_PLAY, URL_GOOGLE_PLAY, enAppNativa } from './googlePlay';

interface InsigniaGooglePlayProps {
  /** La clase del contenedor, que es quien pone el margen y el tamaño. */
  className: string;
  /** El pie está lejos del primer viewport: su imagen puede esperar. */
  diferida?: boolean;
}

/**
 * El distintivo oficial de Google Play, sin redibujarlo ni recolorearlo: así
 * lo piden las normas de marca de Google. Abre la ficha en la misma pestaña,
 * porque en Android ese enlace lo toma la app de Play Store, y una pestaña
 * nueva quedaría atrás en blanco.
 */
export const InsigniaGooglePlay: React.FC<InsigniaGooglePlayProps> = ({ className, diferida = false }) => {
  if (enAppNativa()) return null;
  return (
    <div className={className}>
      <a className="insignia-google-play" href={URL_GOOGLE_PLAY}>
        <img
          src={IMAGEN_GOOGLE_PLAY}
          alt="Descargar en Google Play"
          width="646"
          height="250"
          loading={diferida ? 'lazy' : undefined}
          decoding="async"
        />
      </a>
    </div>
  );
};
