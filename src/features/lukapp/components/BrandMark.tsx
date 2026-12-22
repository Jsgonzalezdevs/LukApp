import React from 'react';

interface BrandMarkProps {
  className?: string;
}

/**
 * La marca oficial de LukApp: el isotipo de la "U".
 *
 * Es el mismo arte que el icono instalado en la pantalla de inicio (ambos
 * salen de public/brand/), así que la cabecera y el icono del teléfono se leen
 * como una sola marca y no como dos dibujos distintos. Usa la copia liviana de
 * scripts/optimizar-imagenes.mjs: el original pesa 118 KB y aquí se pinta a
 * 32 px.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ className }) => (
  <img
    src="/brand/lukapp-isotipo-128.webp"
    alt="LukApp"
    width="128"
    height="128"
    decoding="async"
    className={className}
    style={{ objectFit: 'contain' }}
    draggable={false}
    onError={(event) => {
      event.currentTarget.onerror = null;
      event.currentTarget.src = '/lukapp-isotipo.png';
    }}
  />
);
