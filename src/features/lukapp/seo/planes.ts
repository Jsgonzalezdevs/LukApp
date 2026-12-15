/**
 * Los planes tal como se publican en la portada, llms.txt y los datos
 * estructurados. Son los valores de docs/FREEMIUM_Y_PAGOS.md: si el superadmin
 * cambia precios o cupos en el panel, hay que actualizarlos aquí también.
 */
export const PLANES_PUBLICOS = {
  gratis: {
    nombre: 'Gratis',
    precio: 'Gratis para siempre',
    incluye: [
      'Registro manual, por texto y por foto del recibo, sin límite',
      '1 espacio compartido de hasta 4 personas',
      '60 registros por voz al mes',
      '5 consultas al asesor con IA al mes',
      '1 extracto bancario PDF al mes',
    ],
  },
  premium: {
    nombre: 'Premium',
    precio: '$9.900 COP al mes o $79.900 COP al año',
    incluye: [
      'Espacios compartidos e integrantes ilimitados',
      '300 registros por voz al mes',
      '60 consultas al asesor con IA al mes',
      '12 extractos bancarios PDF al mes',
      'Recomendaciones mensuales con IA',
    ],
  },
} as const;
