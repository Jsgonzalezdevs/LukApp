/**
 * Las preguntas frecuentes de la portada. Se muestran en la portada (React),
 * en el HTML estático de index.html y en su FAQPage: una prueba exige que los
 * tres digan exactamente lo mismo. Solo afirman lo que la app hace hoy.
 *
 * Viven aparte del resto del contenido para que la portada las muestre sin
 * bajar de paso el texto de todos los artículos del blog.
 */
export const PREGUNTAS_PORTADA: readonly { pregunta: string; respuesta: string }[] = [
  { pregunta: '¿Qué es LukApp?', respuesta: 'LukApp es una app de finanzas personales hecha para Colombia. Registras gastos e ingresos por voz, texto o foto; organizas presupuestos, metas, tarjetas y deudas; consultas a un asesor con IA y llevas finanzas compartidas en pareja o en familia.' },
  { pregunta: '¿LukApp es gratis?', respuesta: 'Sí. El plan Gratis es para siempre e incluye registro manual, por texto y por foto sin límite, 60 registros por voz y 5 consultas al asesor con IA al mes, 1 extracto PDF al mes y un espacio compartido de hasta 4 personas.' },
  { pregunta: '¿Cuánto cuesta LukApp Premium?', respuesta: 'Premium cuesta $9.900 COP al mes o $79.900 COP al año. Suma espacios compartidos ilimitados, 300 registros por voz, 60 consultas al asesor con IA y 12 extractos PDF al mes, además de recomendaciones mensuales con IA. En la web se paga con Wompi y no se renueva solo; en la app de Android es una suscripción de Google Play que se renueva hasta que la canceles.' },
  { pregunta: '¿Puedo registrar gastos por voz?', respuesta: 'Sí. Dices algo como «almuerzo de 45 mil con la tarjeta» y LukApp identifica el monto, la categoría y la cuenta del movimiento. Siempre puedes revisarlo antes de guardarlo.' },
  { pregunta: '¿Puedo llevar las finanzas en pareja o con mi familia?', respuesta: 'Sí. Creas un espacio compartido e invitas a tu pareja, tu familia o tus roomies, cada uno con su cuenta. Anotan juntos los gastos comunes, ven quién pagó y quién le debe a quién, y cada persona puede pasar su parte a sus finanzas personales.' },
  { pregunta: '¿Qué hace el asesor con IA?', respuesta: 'Luki, el asesor de LukApp, responde preguntas en español sobre tus propias finanzas: cuánto puedes gastar hoy, cómo vas con tus deudas o en qué se te está yendo la plata.' },
  { pregunta: '¿LukApp se conecta a mi banco?', respuesta: 'No. LukApp no se conecta directamente a tu banco ni te pide sus claves. Tú registras tus movimientos o importas el extracto PDF que eliges cargar.' },
  { pregunta: '¿Necesito una cuenta?', respuesta: 'Sí. Creas una cuenta gratis para proteger tu información y sincronizarla entre tus dispositivos. La app también funciona sin conexión.' },
  { pregunta: '¿Puedo usar LukApp en el celular?', respuesta: 'Sí. En Android la descargas desde Google Play. En iPhone, por ahora, la usas desde el navegador y puedes instalarla en tu pantalla de inicio como una app.' },
];
