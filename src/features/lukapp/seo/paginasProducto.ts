import type { ArticuloSeo } from './contenidoSeo.ts';
import { PLANES_PUBLICOS } from './planes.ts';

/**
 * Las páginas que describen LukApp en sí: precios, funciones y la comparación
 * con otras formas de llevar las finanzas. Son lo que un buscador o una IA
 * consulta para decir qué hace LukApp y cuánto cuesta, así que solo afirman lo
 * que la app hace hoy y dicen también lo que no hace.
 */
const FECHA = '2026-12-15';
const { gratis, premium } = PLANES_PUBLICOS;

export const PAGINAS_PRODUCTO: readonly ArticuloSeo[] = [
  {
    slug: 'precios',
    ruta: '/precios',
    fecha: FECHA,
    etiqueta: 'Planes y precios',
    titulo: 'Precios de LukApp: plan Gratis y Premium',
    descripcion: 'Cuánto cuesta LukApp: plan Gratis para siempre y Premium a $9.900 COP al mes o $79.900 COP al año. Qué incluye cada plan y cómo se paga.',
    resumen: 'LukApp tiene dos planes. El plan Gratis es para siempre y alcanza para llevar todas tus finanzas personales. Premium amplía los cupos de voz, inteligencia artificial, extractos y finanzas compartidas por $9.900 COP al mes o $79.900 COP al año.',
    secciones: [
      {
        titulo: `Plan ${gratis.nombre}: ${gratis.precio.toLowerCase()}`,
        texto: 'Para empezar a ordenar tu plata sin pagar nada y sin registrar una tarjeta. Incluye:',
        lista: [...gratis.incluye, 'Presupuestos, metas, cajitas, tarjetas, deudas, pagos recurrentes, historial, reportes, exportación a Excel y modo sin conexión'],
      },
      {
        titulo: `Plan ${premium.nombre}: ${premium.precio}`,
        texto: 'Para quienes registran mucho por voz, consultan seguido al asesor o comparten sus finanzas con varias personas. Incluye todo lo del plan Gratis, más:',
        lista: premium.incluye,
      },
      {
        titulo: 'Cómo se paga Premium',
        texto: 'En la web, entra a Ajustes → Cuenta y elige el plan mensual o anual: se paga con Wompi y el plan se activa cuando el pago queda aprobado. Cada pago cubre un mes o un año, no se renueva solo y LukApp no guarda tu tarjeta.\n\nEn la app de Android, Premium es una suscripción de Google Play: se renueva automáticamente y la cancelas cuando quieras desde Google Play.',
      },
      {
        titulo: '¿Qué plan me conviene?',
        texto: 'Si estás empezando a llevar tus gastos, el plan Gratis es suficiente: el registro manual, por texto y por foto no tiene límite, y 60 registros por voz al mes son unos dos al día. Premium tiene sentido si dictas casi todos tus gastos, si quieres hablar con el asesor con IA varias veces por semana, si importas el extracto de varias cuentas cada mes o si llevas finanzas compartidas con más de cuatro personas o en varios espacios.\n\nEl plan anual equivale a unos $6.660 al mes, cerca de un 33 % menos que pagar mes a mes.',
      },
    ],
    faq: [
      { pregunta: '¿LukApp es gratis?', respuesta: 'Sí. El plan Gratis es para siempre e incluye registro manual, por texto y por foto ilimitado, 60 registros por voz, 5 consultas al asesor con IA y 1 extracto PDF al mes, además de un espacio compartido de hasta 4 personas.' },
      { pregunta: '¿Cuánto cuesta LukApp Premium?', respuesta: 'Premium cuesta $9.900 COP al mes o $79.900 COP al año.' },
      { pregunta: '¿Premium se renueva automáticamente?', respuesta: 'Depende de dónde lo compres. En la web no: cada pago cubre un mes o un año y decides si vuelves a pagar. En la app de Android sí: es una suscripción de Google Play que se renueva hasta que la canceles.' },
      { pregunta: '¿Necesito tarjeta para usar el plan Gratis?', respuesta: 'No. Solo creas una cuenta; no se pide ningún medio de pago.' },
    ],
    relacionados: ['/funciones', '/comparar-apps-de-finanzas', 'app-para-controlar-gastos'],
  },
  {
    slug: 'funciones',
    ruta: '/funciones',
    fecha: FECHA,
    etiqueta: 'Funciones',
    titulo: 'Funciones de LukApp: todo lo que puedes hacer con tu plata',
    tituloSeo: 'Funciones: voz, presupuestos, deudas y asesor IA',
    descripcion: 'Registro de gastos por voz, foto y extractos PDF, presupuestos, cajitas, tarjetas, deudas, finanzas compartidas, asesor con IA y tu cupo del 4x1000.',
    resumen: 'LukApp es una app de finanzas personales hecha para Colombia. Reúne en un solo lugar el registro de gastos e ingresos, los presupuestos, el ahorro, las tarjetas y deudas, las finanzas compartidas y un asesor con inteligencia artificial que responde con tus propios números.',
    secciones: [
      {
        titulo: 'Registrar gastos e ingresos en segundos',
        texto: 'El registro es el corazón de LukApp, y por eso hay varias formas de hacerlo según el momento:',
        lista: [
          'Por voz: dices «almuerzo de 18 mil con la tarjeta» y la app identifica el monto, la categoría y la cuenta.',
          'Por texto: escribes la misma frase como si fuera un mensaje.',
          'Por foto: le tomas una foto al recibo y se leen sus datos.',
          'Con el extracto PDF: importas el extracto de tu banco y revisas los movimientos antes de guardarlos.',
          'En iPhone con iOS 27 o posterior, con atajos: tus pagos con Apple Pay, los SMS de Bancolombia y los avisos de Nequi quedan anotados solos.',
          'Manual, con el formulario de siempre, cuando lo prefieras.',
        ],
      },
      {
        titulo: 'Saber cuánto puedes gastar',
        texto: 'La pantalla de inicio muestra tu dinero disponible: el saldo de tus cuentas menos lo que tienes reservado y lo que debes pagar. Así no confundes la plata que tienes con la plata que puedes gastar.',
      },
      {
        titulo: 'Presupuestos, cajitas y metas',
        texto: 'Pon un techo a cada categoría y ve cuánto te queda en el mes. Aparta plata en cajitas —para el viaje, los imprevistos o la prima del colegio— sin sacarla de tu cuenta, y sigue el avance de tus metas de ahorro.',
      },
      {
        titulo: 'Tarjetas de crédito, deudas y pagos recurrentes',
        texto: 'Registra tus tarjetas con su fecha de corte y de pago, y tus préstamos con lo que falta por pagar. Los gastos que se repiten cada mes, como el arriendo o las suscripciones, los declaras una sola vez: cuando llega la fecha, LukApp te los propone y confirmas con un toque los que sí se cobraron.',
      },
      {
        titulo: 'Finanzas compartidas',
        texto: 'Crea un espacio compartido e invita a tu pareja, tu familia o tus roomies, cada uno con su cuenta. Anotan juntos los gastos comunes, ven quién pagó y quién le debe a quién, y cada persona puede pasar su parte a sus finanzas personales. Lo personal sigue siendo privado.',
      },
      {
        titulo: 'Luki, el asesor con IA',
        texto: 'Pregúntale en español cuánto puedes gastar hoy, cómo vas con tus deudas o en qué se te está yendo la plata. Luki responde con tus propios movimientos, no con consejos genéricos.',
      },
      {
        titulo: 'Reportes, 4x1000 y más',
        lista: [
          'Reportes de gasto por mes y por categoría para ver tendencias.',
          'Tu cupo exento del 4x1000: cuánto llevas usado de las 350 UVT del mes y cuánto pagarías si te pasas.',
          'Rachas para mantener el hábito de registrar, y un ranking con tus amigos.',
          'Exportación a Excel de cualquier periodo.',
          'Modo sin conexión: registra aunque no tengas internet y se sincroniza después.',
        ],
        texto: 'Herramientas para entender tus números y mantener el hábito:',
      },
      {
        titulo: 'Dónde funciona',
        texto: 'LukApp tiene app nativa para Android en Google Play y funciona en cualquier celular o computador desde el navegador, en lukapp.app, donde también se puede instalar como aplicación. Por ahora no hay app de iPhone en el App Store; en iPhone se usa desde el navegador. Tu información se sincroniza entre todos tus dispositivos.',
      },
    ],
    faq: [
      { pregunta: '¿LukApp se conecta a mi banco?', respuesta: 'No. LukApp no se conecta directamente a tu banco ni te pide sus claves. Registras tus movimientos o importas el extracto PDF que eliges cargar.' },
      { pregunta: '¿LukApp tiene inteligencia artificial?', respuesta: 'Sí. La IA entiende tus registros por voz y texto, y Luki, el asesor, responde preguntas sobre tus finanzas con tus propios datos.' },
      { pregunta: '¿Hay LukApp para iPhone?', respuesta: 'Por ahora no hay app en el App Store. En iPhone se usa desde el navegador en lukapp.app y se puede agregar a la pantalla de inicio como una app.' },
    ],
    relacionados: ['/precios', '/comparar-apps-de-finanzas', 'registrar-gastos-por-voz'],
  },
  {
    slug: 'comparar-apps-de-finanzas',
    ruta: '/comparar-apps-de-finanzas',
    fecha: FECHA,
    etiqueta: 'Comparación honesta',
    titulo: 'LukApp frente a otras formas de llevar tus finanzas',
    descripcion: 'Cuaderno, Excel, apps conectadas al banco y LukApp: ventajas y límites de cada forma de llevar tus finanzas personales en Colombia.',
    resumen: 'No existe una única forma correcta de llevar tus finanzas. Esta comparación muestra, sin adornos, en qué es buena cada alternativa —incluida LukApp— y en qué se queda corta, para que elijas la que vas a mantener.',
    secciones: [
      {
        titulo: 'Cuaderno o libreta',
        texto: 'Es gratis, no necesita batería y escribir a mano ayuda a ser consciente de cada gasto. Su límite aparece con el tiempo: sumar categorías, comparar meses o saber cuánto te queda en el presupuesto exige hacer cuentas a mano, y si lo pierdes, pierdes todo el historial.',
      },
      {
        titulo: 'Excel o Google Sheets',
        texto: 'Una hoja de cálculo es totalmente flexible: puedes diseñar el presupuesto que quieras, con las fórmulas y gráficos que quieras. A cambio, tú lo construyes y lo mantienes todo, y registrar desde el celular en medio de la calle es incómodo. Mucha gente arranca con entusiasmo y la abandona cuando se acumulan los gastos sin anotar.',
      },
      {
        titulo: 'Apps conectadas al banco',
        texto: 'Su gran ventaja es que traen los movimientos solas. Sus límites: no todos los bancos colombianos permiten conectarse, las conexiones se caen con frecuencia, a veces piden tus credenciales bancarias y los movimientos llegan con descripciones confusas que igual tienes que revisar y categorizar. También es fácil dejar de mirar los gastos, porque se anotan sin que te enteres.',
      },
      {
        titulo: 'Apps internacionales de presupuesto',
        texto: 'Hay apps de presupuesto muy completas pensadas para Estados Unidos o Europa. Suelen cobrar en dólares, no entienden realidades locales como el 4x1000 o los extractos de los bancos colombianos y su registro por voz, cuando existe, no está pensado para cómo hablamos aquí.',
      },
      {
        titulo: 'LukApp',
        texto: 'LukApp apuesta por un registro propio que sea tan rápido que no se abandone: por voz, por texto, con foto del recibo o importando el extracto PDF. Está hecha para Colombia —pesos, bancos locales, 4x1000— y suma presupuestos, cajitas, tarjetas, deudas, finanzas compartidas y un asesor con IA. Tiene un plan Gratis para siempre y Premium a $9.900 COP al mes.\n\nSus límites, dichos con claridad: no se conecta automáticamente a tu banco, así que los movimientos los registras tú o los importas del extracto; por ahora no tiene app en el App Store, aunque en iPhone funciona desde el navegador; y los cupos de voz, IA y extractos del plan Gratis son mensuales.',
      },
      {
        titulo: 'Cómo decidir',
        lista: [
          'Si quieres control total y te gusta diseñar tu propio sistema: Excel o Google Sheets.',
          'Si no quieres registrar nada y tu banco lo permite: una app conectada al banco.',
          'Si quieres registrar rápido desde el celular, en pesos y con herramientas pensadas para Colombia: LukApp.',
        ],
        texto: 'La mejor herramienta es la que vas a usar todos los días. Una guía rápida:',
      },
    ],
    faq: [
      { pregunta: '¿Es mejor una app o Excel para llevar mis gastos?', respuesta: 'Excel da más flexibilidad; una app hace más fácil registrar desde el celular en el momento del gasto, que es lo que más ayuda a mantener el hábito.' },
      { pregunta: '¿Por qué LukApp no se conecta a mi banco?', respuesta: 'Para no pedirte las claves de tu banco ni depender de conexiones que se caen. A cambio, el registro por voz, texto, foto o extracto PDF busca que anotar te tome solo unos segundos.' },
    ],
    relacionados: ['/funciones', '/precios', 'app-para-controlar-gastos'],
  },
];
