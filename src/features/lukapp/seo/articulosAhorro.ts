import type { ArticuloSeo } from './contenidoSeo.ts';

/**
 * Guías de ahorro y presupuesto para búsquedas con intención clara: la prima
 * de diciembre (muy buscada en diciembre y junio), la regla 50/30/20 y el
 * fondo de emergencia. Son educativas: no recomiendan productos financieros
 * concretos y solo afirman de LukApp lo que la app hace hoy.
 */
const FECHA = '2026-12-15';

export const ARTICULOS_AHORRO: readonly ArticuloSeo[] = [
  {
    slug: 'prima-de-diciembre',
    fecha: FECHA,
    titulo: 'Prima de diciembre: cómo calcularla y en qué usarla sin arrepentirte en enero',
    tituloSeo: 'Prima de diciembre: cómo calcularla y repartirla',
    descripcion: 'Cómo se calcula la prima de diciembre en Colombia, cuándo la pagan, quién tiene derecho y cómo repartirla entre deudas, ahorro y gustos.',
    resumen: 'La prima de diciembre llega justo cuando todo invita a gastar: regalos, novenas, viajes y comidas. Por eso es tan común que en enero no quede nada y además lleguen la matrícula, el SOAT y el predial. Esta guía explica cómo se calcula la prima, quién tiene derecho a ella y cómo repartirla para disfrutar diciembre sin empezar el año en rojo.',
    secciones: [
      {
        titulo: 'Qué es la prima de servicios',
        texto: 'La prima de servicios es una prestación social que el empleador le paga a sus trabajadores con contrato laboral en Colombia. Equivale a 30 días de salario por cada año trabajado y se paga en dos partes: la mitad a más tardar el 30 de junio y la otra mitad a más tardar el 20 de diciembre.\n\nNo es un regalo ni una bonificación voluntaria: es un derecho del trabajador. Si trabajaste solo una parte del semestre, recibes la parte proporcional a los días que trabajaste.',
      },
      {
        titulo: 'Quién tiene derecho y quién no',
        texto: 'Tienen derecho a la prima todas las personas con contrato de trabajo, sea a término fijo, indefinido o por obra, sin importar cuánto ganen. Esto incluye a las trabajadoras y trabajadores del servicio doméstico.\n\nNo tienen derecho quienes trabajan con contrato de prestación de servicios, porque ese contrato no es laboral, ni quienes devengan un salario integral, porque la prima ya está incluida en ese salario. Si eres independiente, no vas a recibir prima, y por eso conviene que tú mismo apartes un poco cada mes para tener tu propia «prima» en diciembre.',
      },
      {
        titulo: 'Cómo se calcula',
        texto: 'La fórmula es sencilla: salario mensual multiplicado por los días trabajados en el semestre, dividido entre 360. Si ganas hasta dos salarios mínimos, al salario se le suma el auxilio de transporte para hacer este cálculo.\n\nUn ejemplo con un sueldo que no recibe auxilio de transporte: si ganas $5.000.000 al mes y trabajaste todo el segundo semestre (180 días), tu prima de diciembre es $5.000.000 × 180 ÷ 360 = $2.500.000. Es decir, medio salario. Si entraste a trabajar el 1 de septiembre y llevas 120 días, sería $5.000.000 × 120 ÷ 360 = $1.666.667.\n\nSi tu salario es variable o cambió durante el semestre, normalmente se usa el promedio de lo que ganaste en ese periodo. Ante cualquier duda sobre tu caso, revisa tu desprendible de pago o pregunta en el área de nómina.',
      },
      {
        titulo: 'Antes de gastarla: mira enero',
        texto: 'El error más caro con la prima es tratarla como plata extra cuando en realidad enero ya tiene dueños. Antes de comprar el primer regalo, haz una lista rápida de lo que se viene en los primeros meses del año:',
        lista: [
          'Matrículas, útiles y uniformes del colegio o la universidad.',
          'SOAT, impuesto vehicular y revisión técnico-mecánica si tienes carro o moto.',
          'Impuesto predial si tienes vivienda propia.',
          'El arriendo y los servicios de enero, que llegan igual aunque diciembre haya sido caro.',
          'Las cuotas de la tarjeta de crédito por las compras de diciembre.',
        ],
      },
      {
        titulo: 'Un plan para repartir la prima',
        texto: 'No hay una regla única, pero un reparto como este funciona para la mayoría y evita tanto el «me la gasté toda» como el «no disfruté nada»:\n\nPrimero, deudas caras. Si tienes saldo en la tarjeta de crédito o créditos de consumo con intereses altos, abonar ahí es la «inversión» con mejor rendimiento que vas a encontrar: cada peso que abonas deja de cobrar intereses.\n\nSegundo, enero. Aparta lo que calculaste para los gastos de inicio de año. Si no lo apartas ahora, va a terminar en diciembre.\n\nTercero, ahorro. Aunque sea un 10 % o un 20 %, súmalo a tu fondo de emergencia o a una meta concreta, como un viaje o la cuota inicial de algo.\n\nCuarto, disfrute. Lo que quede es tuyo para regalos, paseos y gustos, sin culpa, porque ya cubriste lo importante.',
      },
      {
        titulo: 'Un ejemplo con números',
        texto: 'Supongamos que recibes una prima de $1.250.000 y tienes $600.000 de saldo en la tarjeta de crédito. Un reparto posible: $500.000 para abonar a la tarjeta, $350.000 apartados para el SOAT y los útiles de enero, $150.000 a tu fondo de emergencia y $250.000 para regalos y salidas de diciembre.\n\nNo parece mucho para disfrutar, pero compáralo con la alternativa: gastar todo en diciembre, pagar el SOAT con la tarjeta y empezar el año debiendo más que antes. Si los regalos no te alcanzan con ese monto, es mejor ajustarlos que financiarlos a 36 cuotas.',
      },
      {
        titulo: 'Cómo hacerlo en LukApp',
        texto: 'En LukApp puedes registrar la prima como un ingreso diciendo «me pagaron la prima, un millón doscientos cincuenta» y repartirla de inmediato en cajitas: una para enero, otra para los regalos y otra para tu fondo de emergencia. Las cajitas apartan la plata sin sacarla de tu cuenta, así ves cuánto te queda libre de verdad.\n\nTambién puedes poner un presupuesto a la categoría de regalos para que la app te avise cuando te acerques al límite, y registrar en las deudas lo que debes en la tarjeta para seguir cómo baja el saldo con cada abono.',
      },
    ],
    faq: [
      { pregunta: '¿Cuándo se paga la prima de diciembre?', respuesta: 'A más tardar el 20 de diciembre. La prima de mitad de año se paga a más tardar el 30 de junio.' },
      { pregunta: '¿Cómo calculo mi prima?', respuesta: 'Multiplica tu salario mensual por los días trabajados en el semestre y divide entre 360. Si ganas hasta dos salarios mínimos, suma el auxilio de transporte al salario para el cálculo.' },
      { pregunta: '¿Los contratistas reciben prima?', respuesta: 'No. Quienes trabajan por prestación de servicios no tienen contrato laboral y por eso no reciben prima. Conviene que aparten una parte de sus ingresos cada mes para tener su propio colchón de fin de año.' },
    ],
    relacionados: ['fondo-de-emergencia', 'regla-50-30-20', 'cuentas-del-hogar'],
  },
  {
    slug: 'regla-50-30-20',
    fecha: FECHA,
    titulo: 'Regla 50/30/20: cómo repartir tu sueldo en Colombia',
    descripcion: 'Qué es la regla 50/30/20, cómo aplicarla con un sueldo colombiano, ejemplos con números y qué hacer si las necesidades pasan del 50 %.',
    resumen: 'La regla 50/30/20 es una de las formas más simples de hacer un presupuesto: la mitad de tu ingreso para lo necesario, un 30 % para tus gustos y un 20 % para ahorrar o pagar deudas. No es perfecta para todos los bolsillos, pero es un buen punto de partida para dejar de llegar justo a fin de mes.',
    secciones: [
      {
        titulo: 'Qué dice la regla',
        texto: 'La idea es dividir tu ingreso neto —lo que de verdad te llega a la cuenta después de salud, pensión y otros descuentos— en tres bolsas:',
        lista: [
          '50 % para necesidades: arriendo o cuota de vivienda, servicios, mercado, transporte, salud y las cuotas mínimas de tus deudas.',
          '30 % para gustos: salidas, domicilios, ropa que no es indispensable, suscripciones, viajes y hobbies.',
          '20 % para tu futuro: ahorro, fondo de emergencia, metas y abonos extra a deudas.',
        ],
      },
      {
        titulo: 'Un ejemplo con un sueldo colombiano',
        texto: 'Si te llegan $3.000.000 al mes, la regla sugiere $1.500.000 para necesidades, $900.000 para gustos y $600.000 para ahorro y deudas.\n\nSi te llegan $1.800.000, serían $900.000 para necesidades, $540.000 para gustos y $360.000 para ahorro. Con ingresos bajos, lo más probable es que las necesidades se coman bastante más del 50 %, y eso nos lleva al punto más importante de esta guía.',
      },
      {
        titulo: 'Cuando las necesidades pasan del 50 %',
        texto: 'En Colombia es muy común que solo el arriendo se lleve un tercio del sueldo. Si tus necesidades suman el 65 % o el 70 %, la regla no se rompe: se ajusta. Lo importante no son los números exactos, sino la lógica de fondo: primero lo necesario, luego un porcentaje fijo para tu futuro y lo que quede para tus gustos.\n\nUna versión realista puede ser 70/20/10 o 60/30/10. Lo que no conviene es dejar el ahorro en cero «mientras tanto», porque ese mientras tanto se vuelve permanente. Aunque sea el 5 %, sepáralo apenas te paguen, antes de que se mezcle con lo demás.\n\nSi tus necesidades pasan del 70 %, más que un problema de presupuesto tienes una señal de alerta: vale la pena revisar si hay un gasto fijo que puedas renegociar, como el plan del celular, la televisión por cable o un seguro que no usas.',
      },
      {
        titulo: 'Necesidad o gusto: la pregunta difícil',
        texto: 'La regla parece fácil hasta que tienes que clasificar los gastos. ¿El internet de la casa es necesidad? Si trabajas desde ahí, sí. ¿El gimnasio? Para algunos es salud, para otros un gusto. ¿El mercado? Es necesidad, pero el mercado con vinos y quesos importados tiene una parte de gusto.\n\nUna forma práctica de decidir: si mañana perdieras tu trabajo, ¿seguirías pagando ese gasto? Si la respuesta es sí, es una necesidad. Si lo cortarías sin pensarlo, es un gusto. No se trata de sentir culpa por los gustos, sino de saber cuánto pesan.',
      },
      {
        titulo: 'Cómo empezar este mes',
        texto: 'No necesitas planearlo todo de una vez. Estos pasos bastan para arrancar:',
        lista: [
          'Calcula tu ingreso neto real del mes, no tu salario de contrato.',
          'Suma tus gastos fijos de necesidades: arriendo, servicios, transporte, cuotas mínimas.',
          'Aparta el porcentaje de ahorro el mismo día que te pagan.',
          'Registra durante un mes los gastos variables para ver cuánto se va de verdad en gustos.',
          'Al final del mes compara lo planeado con lo real y ajusta los porcentajes.',
        ],
      },
      {
        titulo: 'Si te pagan por quincenas o tus ingresos varían',
        texto: 'Con pago quincenal, aplica la regla a cada quincena: la primera suele cubrir el arriendo y la segunda el resto de las necesidades, pero el ahorro se aparta en las dos. Si eres independiente y tus ingresos cambian cada mes, calcula los porcentajes sobre un mes «bajo» y lo que entre de más en los meses buenos va directo al ahorro o al fondo de emergencia. Así los meses flojos no te desarman el presupuesto.',
      },
      {
        titulo: 'La regla 50/30/20 en LukApp',
        texto: 'En LukApp puedes crear presupuestos por categoría y ver en tiempo real cuánto llevas gastado en cada una. Al registrar cada gasto por voz, texto o foto, la app lo clasifica, y en los reportes ves cuánto se fue en necesidades como el mercado y el arriendo, y cuánto en gustos como los domicilios o las salidas.\n\nPara el 20 % de ahorro, las cajitas te permiten apartar plata para tus metas sin sacarla del banco, y el dinero disponible te muestra cuánto puedes gastar sin tocar lo apartado ni tus pagos pendientes.',
      },
    ],
    faq: [
      { pregunta: '¿La regla 50/30/20 funciona en Colombia?', respuesta: 'Sí, como punto de partida. Con ingresos bajos o arriendos altos, las necesidades suelen pasar del 50 %, y está bien ajustarla a 60/30/10 o 70/20/10 sin dejar el ahorro en cero.' },
      { pregunta: '¿El 50/30/20 se calcula sobre el sueldo bruto o neto?', respuesta: 'Sobre el neto: lo que de verdad te llega a la cuenta después de los descuentos de salud, pensión y otros.' },
      { pregunta: '¿Las deudas van en el 50 % o en el 20 %?', respuesta: 'Las cuotas mínimas van en necesidades, porque son obligatorias. Los abonos extra para salir más rápido de la deuda van en el 20 %.' },
    ],
    relacionados: ['presupuesto-mensual-colombia', 'fondo-de-emergencia', 'app-para-controlar-gastos'],
  },
  {
    slug: 'fondo-de-emergencia',
    fecha: FECHA,
    titulo: 'Fondo de emergencia: cuánto ahorrar y cómo armarlo paso a paso',
    tituloSeo: 'Fondo de emergencia: cuánto ahorrar y cómo armarlo',
    descripcion: 'Qué es un fondo de emergencia, cuántos meses de gastos debería tener, dónde guardarlo en Colombia y cómo construirlo aunque tu sueldo sea ajustado.',
    resumen: 'Un fondo de emergencia es la plata que te salva cuando pasa lo que nadie planea: te quedas sin trabajo, se daña el carro o llega una cuenta médica. Sin él, cualquier imprevisto termina en la tarjeta de crédito o en un préstamo. Esta guía explica cuánto necesitas, dónde tenerlo y cómo armarlo poco a poco.',
    secciones: [
      {
        titulo: 'Para qué sirve',
        texto: 'El fondo de emergencia no es para vacaciones, ni para el celular nuevo, ni para la prima del colegio que sabías que venía. Es para lo inesperado y urgente: una incapacidad, un despido, una reparación de la casa, un viaje por una calamidad familiar.\n\nSu verdadero valor es que te da tiempo y tranquilidad. Con un fondo, perder el trabajo es un problema serio pero manejable; sin él, es una crisis desde el primer mes. Y te evita endeudarte a intereses altos justo en el peor momento.',
      },
      {
        titulo: '¿Cuánto debería tener?',
        texto: 'La recomendación más común es tener entre tres y seis meses de tus gastos esenciales. Ojo: gastos esenciales, no ingresos. Si ganas $3.000.000 pero tus necesidades básicas —arriendo, servicios, mercado, transporte, salud y cuotas mínimas— suman $1.800.000, tu meta está entre $5.400.000 y $10.800.000.\n\n¿Tres o seis? Depende de qué tan estables sean tus ingresos. Apunta más cerca de seis meses si:',
        lista: [
          'Eres independiente o trabajas por prestación de servicios.',
          'Tus ingresos varían mucho de un mes a otro.',
          'Eres el único ingreso de tu hogar o tienes personas a cargo.',
          'Trabajas en un sector donde conseguir empleo toma tiempo.',
        ],
      },
      {
        titulo: 'Dónde guardarlo',
        texto: 'El fondo de emergencia tiene que cumplir dos condiciones: estar disponible rápido y no perder valor de golpe. Por eso no conviene tenerlo en inversiones que puedan bajar justo cuando las necesitas, ni en un CDT al que no puedas acceder antes del vencimiento.\n\nLo habitual es tenerlo en una cuenta de ahorros separada de la que usas para el día a día, para que no se mezcle con tus gastos. Algunas cuentas y depósitos de bajo monto pagan intereses y permiten retirar cuando quieras; compara las condiciones de tu banco antes de elegir. Si la cuenta es la que tienes marcada como exenta del 4x1000, mover esa plata no te cuesta el impuesto mientras estés dentro del cupo.\n\nLo que no debería ser tu fondo de emergencia: el cupo de la tarjeta de crédito. Un cupo disponible no es ahorro, es deuda esperando a pasar.',
      },
      {
        titulo: 'Cómo armarlo paso a paso',
        texto: 'Seis meses de gastos suena a una montaña. Por eso conviene dividir la meta en escalones:',
        lista: [
          'Primer escalón: $500.000 o $1.000.000 para imprevistos pequeños, como una cita médica o un arreglo.',
          'Segundo escalón: un mes completo de gastos esenciales.',
          'Tercer escalón: tres meses.',
          'Meta final: seis meses, si tus ingresos son inestables.',
        ],
      },
      {
        titulo: 'De dónde sacar la plata',
        texto: 'Lo más efectivo es automatizar: el día que te pagan, pasa un monto fijo al fondo antes de gastar en cualquier otra cosa. Aunque sean $100.000 al mes, en un año son $1.200.000 que antes no tenías.\n\nAdemás del monto fijo, aprovecha los ingresos extra: una parte de la prima, el retroactivo, la devolución de impuestos o un trabajo extra. Y revisa tus gastos hormiga: si los registras durante un mes, es muy probable que encuentres una suscripción olvidada o un hábito de domicilios que, recortado a la mitad, alimenta el fondo sin que lo sientas.',
      },
      {
        titulo: 'Si tienes deudas, ¿qué va primero?',
        texto: 'Es una pregunta frecuente. Una regla práctica: arma primero el escalón pequeño de $500.000 o $1.000.000, para que el próximo imprevisto no termine en la tarjeta. Después enfócate en pagar las deudas con intereses más altos, y cuando estén controladas vuelve a crecer el fondo hasta tres o seis meses.\n\nSi lo usas, no te sientas mal: para eso existe. Solo empieza a reponerlo apenas pase la emergencia.',
      },
      {
        titulo: 'Tu fondo de emergencia en LukApp',
        texto: 'En LukApp puedes crear una meta de ahorro para tu fondo de emergencia con el monto que calculaste y seguir su avance mes a mes. Con las cajitas apartas la plata sin sacarla de tu cuenta, y el dinero disponible te muestra cuánto puedes gastar sin tocar lo que está reservado.\n\nComo registras tus gastos por voz, texto o foto, en un par de semanas sabes cuánto suman tus gastos esenciales reales y, con eso, cuánto debería tener tu fondo. Si quieres, Luki, el asesor con inteligencia artificial, puede ayudarte a pensar cuánto apartar cada mes según tus propios números.',
      },
    ],
    faq: [
      { pregunta: '¿Cuánto debe tener un fondo de emergencia?', respuesta: 'Entre tres y seis meses de tus gastos esenciales. Si eres independiente o tus ingresos varían, apunta a seis meses.' },
      { pregunta: '¿Dónde guardar el fondo de emergencia en Colombia?', respuesta: 'En un lugar donde puedas sacar la plata rápido y sin perder valor, como una cuenta de ahorros separada de la que usas a diario. No conviene tenerlo en inversiones que puedan bajar ni contar con el cupo de la tarjeta de crédito.' },
      { pregunta: '¿Primero ahorro o pago deudas?', respuesta: 'Arma primero un colchón pequeño para imprevistos, luego paga las deudas más caras y después completa el fondo de tres a seis meses.' },
    ],
    relacionados: ['regla-50-30-20', 'cuenta-exenta-4x1000', 'como-ahorrar-dinero-colombia'],
  },
];
