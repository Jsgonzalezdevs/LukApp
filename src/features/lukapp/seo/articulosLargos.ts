import type { ArticuloSeo } from './contenidoSeo.ts';

/**
 * Guías largas para las búsquedas genéricas que hoy LukApp no gana: «app para
 * controlar gastos», «finanzas en pareja», «cuentas de la casa», «cuenta exenta
 * del 4x1000» y «registrar gastos por voz». Cada una responde la pregunta de
 * verdad antes de hablar de LukApp, y solo afirma lo que la app hace hoy.
 *
 * El slug de «organizar-gastos-en-pareja» se conserva: Google ya lo conoce.
 */
const FECHA = '2026-12-15';

export const ARTICULOS_LARGOS: readonly ArticuloSeo[] = [
  {
    slug: 'app-para-controlar-gastos',
    fecha: FECHA,
    titulo: 'App para controlar gastos: cómo elegir una que sí vas a usar',
    tituloSeo: 'Cómo elegir una app para controlar tus gastos',
    descripcion: 'Qué debe tener una app para controlar gastos en Colombia: registro rápido, presupuestos, privacidad, pesos colombianos y un plan gratis de verdad.',
    resumen: 'Casi todo el mundo ha descargado alguna vez una app para controlar gastos y la ha abandonado a las dos semanas. El problema rara vez es la falta de funciones: es que anotar cada compra cuesta más esfuerzo del que la app devuelve. Esta guía te ayuda a elegir una que encaje con tu forma de vivir y a usarla lo suficiente para que te sirva.',
    secciones: [
      {
        titulo: 'Por qué la mayoría abandona su app de gastos',
        texto: 'Llevar las cuentas funciona por acumulación: un gasto anotado no dice nada, pero tres meses de gastos anotados muestran exactamente a dónde se va tu plata. Por eso lo que más importa en una app para controlar gastos no es cuántos gráficos tiene, sino qué tan fácil es registrar el próximo movimiento.\n\nSi anotar un tinto de $4.000 te toma abrir la app, buscar la categoría, escribir el valor y elegir la cuenta, lo vas a dejar para después. Y «después» suele ser nunca. Los gastos pequeños son justamente los que más se olvidan y, sumados, los que más pesan a fin de mes.',
      },
      {
        titulo: 'Lo que debe tener una buena app para controlar gastos',
        texto: 'Antes de descargar cualquier aplicación, revisa que cumpla con lo básico. Si falla en alguno de estos puntos, probablemente la vas a dejar de usar:',
        lista: [
          'Registro en segundos: por voz, por texto libre o con la foto del recibo, no solo con formularios.',
          'Categorías claras que puedas ajustar, sin una lista interminable que te haga dudar.',
          'Presupuestos por categoría que te avisen cuando te acercas al límite.',
          'Varias cuentas: efectivo, cuenta de ahorros, tarjeta de crédito, Nequi o Daviplata.',
          'Reportes que muestren tendencias mes a mes, no solo el gasto de hoy.',
          'Que funcione en pesos colombianos y entienda cosas locales como el 4x1000.',
          'Que puedas exportar tus datos y eliminarlos cuando quieras.',
        ],
      },
      {
        titulo: '¿Conectada al banco o con registro propio?',
        texto: 'Hay dos grandes familias de apps de finanzas. Las primeras se conectan a tu banco y traen los movimientos solas. Las segundas, como LukApp, no se conectan a tu banco: tú registras los movimientos o importas el extracto que decides cargar.\n\nLa conexión automática suena más cómoda, pero tiene costos. En Colombia no todos los bancos permiten conectarse con aplicaciones externas, las conexiones se caen con frecuencia y muchas veces debes entregar tus credenciales a un tercero. Además, los movimientos llegan con descripciones confusas que igual tienes que revisar.\n\nEl registro propio te obliga a mirar cada gasto, y eso tiene un efecto que la conexión automática no da: te das cuenta de lo que gastas en el momento en que lo gastas. Si ese registro toma tres segundos por voz, la diferencia en comodidad casi desaparece.',
      },
      {
        titulo: 'Cómo empezar sin abrumarte',
        texto: 'El error más común es querer organizar toda tu vida financiera el primer día. Empieza pequeño:',
        lista: [
          'Semana 1: registra todo lo que gastes, sin juzgar ni intentar cambiar nada.',
          'Semana 2: revisa en qué categorías se fue la plata y cuál te sorprendió.',
          'Semana 3: pon un presupuesto solo a esa categoría que te sorprendió.',
          'Semana 4: agrega tus pagos fijos (arriendo, servicios, suscripciones) para saber cuánto te queda libre de verdad.',
        ],
      },
      {
        titulo: 'Qué hace distinta a LukApp',
        texto: 'LukApp es una app de finanzas personales hecha en y para Colombia. Puedes decir «almuerzo de 18 mil con la tarjeta» y la app identifica el monto, la categoría y la cuenta; también puedes escribirlo como un mensaje o tomarle una foto al recibo. Si prefieres registrar un mes completo de una vez, puedes importar el extracto PDF de tu banco.\n\nAdemás de los presupuestos por categoría, tiene cajitas para apartar plata sin sacarla del banco, control de tarjetas de crédito con fecha de corte y de pago, deudas, pagos recurrentes y el seguimiento de tu cupo exento del 4x1000. Luki, el asesor con inteligencia artificial, responde preguntas sobre tus propios números, como cuánto puedes gastar hoy sin afectar tus pagos.\n\nEl plan Gratis es para siempre e incluye registro manual, por texto y por foto sin límite. Funciona como app de Android desde Google Play y en cualquier celular o computador desde el navegador.',
      },
    ],
    faq: [
      { pregunta: '¿Cuál es la mejor app para controlar gastos en Colombia?', respuesta: 'La que vas a usar todos los días. Busca una que registre gastos en segundos, maneje pesos colombianos y tus distintas cuentas, y tenga un plan gratis útil. LukApp cumple esos puntos y además registra gastos por voz.' },
      { pregunta: '¿Hay apps para controlar gastos gratis?', respuesta: 'Sí. LukApp tiene un plan Gratis para siempre con registro manual, por texto y por foto ilimitado, 60 registros por voz y 5 consultas al asesor con IA al mes.' },
      { pregunta: '¿Es seguro usar una app de gastos?', respuesta: 'Depende de cómo maneje tus datos. LukApp no se conecta a tu banco ni te pide sus claves, y puedes solicitar la eliminación de tus datos en cualquier momento desde lukapp.app/eliminar-datos.' },
    ],
    relacionados: ['/funciones', 'registrar-gastos-por-voz', '/precios'],
  },
  {
    slug: 'organizar-gastos-en-pareja',
    fecha: FECHA,
    titulo: 'Finanzas en pareja: cómo organizar los gastos sin pelear',
    tituloSeo: 'Finanzas en pareja: cómo dividir los gastos',
    descripcion: 'Cómo dividir gastos en pareja, a partes iguales o según el ingreso, qué compartir, cómo llevar las cuentas juntos y hablar de plata sin peleas.',
    resumen: 'La plata es una de las principales causas de discusión en pareja, y casi nunca es por falta de dinero: es por falta de acuerdos. Organizar las finanzas en pareja no significa juntar todo en una sola cuenta. Significa decidir juntos qué se comparte, cómo se divide y cómo van a saber, sin adivinar, quién pagó qué.',
    secciones: [
      {
        titulo: 'Primero, la conversación',
        texto: 'Antes de hablar de porcentajes o aplicaciones, hablen de cómo cada uno ve la plata. Una persona puede venir de una casa donde todo se compartía y otra de una donde cada quien respondía por lo suyo. Ninguna forma es incorrecta, pero si no lo hablan, cada uno va a esperar algo distinto.\n\nAlgunas preguntas que ayudan: ¿cuánto gana cada uno, más o menos? ¿Tienen deudas? ¿Qué metas quieren alcanzar juntos en el próximo año? ¿Qué gastos son innegociables para cada uno? No se trata de un interrogatorio, sino de que ninguno se lleve sorpresas después.',
      },
      {
        titulo: 'Tres formas de dividir los gastos',
        texto: 'No hay un único modelo correcto. Estos son los tres más comunes; elijan el que se sienta justo para ambos:',
        lista: [
          'Mitad y mitad (50/50): cada uno pone lo mismo para los gastos comunes. Es simple y funciona bien cuando los ingresos son parecidos.',
          'Proporcional a los ingresos: si uno gana el 60 % del total de la pareja, aporta el 60 % de los gastos comunes. Es más justo cuando los ingresos son muy distintos.',
          'Por responsabilidades: uno paga el arriendo y el otro el mercado y los servicios, buscando que el total quede equilibrado. Es práctico, pero exige revisar de vez en cuando que siga parejo.',
        ],
      },
      {
        titulo: 'Qué compartir y qué no',
        texto: 'Lo más sano para muchas parejas es un modelo mixto: un conjunto de gastos comunes que se llevan juntos y unas finanzas personales que cada uno maneja con autonomía.\n\nLos gastos comunes suelen incluir arriendo o cuota de vivienda, servicios, internet, mercado, mascotas, salidas juntos y metas compartidas como un viaje. Los gastos personales —la ropa, los regalos para el otro, los gustos de cada uno— pueden quedarse fuera. Así nadie tiene que justificar cada compra y el dinero común queda claro.',
      },
      {
        titulo: 'Lleven la cuenta de quién pagó qué',
        texto: 'El problema más común no es el acuerdo, sino el seguimiento. Uno pagó el mercado, el otro el domicilio del viernes, el primero el gas… y a fin de mes nadie sabe quién le debe a quién. Las cuentas mentales generan la sensación de que uno siempre pone más, aunque no sea cierto.\n\nAnotar cada gasto común en un lugar que los dos puedan ver resuelve casi todo. No hace falta una hoja de cálculo compleja: basta con registrar qué se compró, cuánto costó y quién lo pagó, y que el saldo entre los dos se calcule solo.',
      },
      {
        titulo: 'Una revisión corta al mes',
        texto: 'Reserven quince minutos al mes para mirar juntos los gastos comunes. ¿Se cumplió el presupuesto del mercado? ¿Hay alguna suscripción que ya no usan? ¿Cómo va el ahorro para el viaje? Hablen de decisiones, no de culpas: el objetivo es ajustar el próximo mes, no ganar una discusión sobre el anterior.',
      },
      {
        titulo: 'Cómo hacerlo con LukApp',
        texto: 'LukApp tiene espacios compartidos pensados exactamente para esto. Creas un espacio, invitas a tu pareja con su propia cuenta y los dos anotan ahí los gastos comunes. La app muestra quién pagó cada cosa y quién le debe a quién, y cada persona puede pasar su parte del gasto a sus finanzas personales con un toque.\n\nTus finanzas personales siguen siendo tuyas: tu pareja solo ve lo que anotan en el espacio compartido. El plan Gratis incluye un espacio compartido de hasta cuatro personas, así que también sirve para la familia o los roomies.',
      },
    ],
    faq: [
      { pregunta: '¿Es mejor dividir los gastos 50/50 o proporcional?', respuesta: 'Si ganan parecido, 50/50 es simple y justo. Si los ingresos son muy distintos, dividir en proporción a lo que gana cada uno suele sentirse más equitativo.' },
      { pregunta: '¿Hay que tener una cuenta bancaria conjunta?', respuesta: 'No. Muchas parejas mantienen sus cuentas separadas y solo llevan juntos el registro de los gastos comunes.' },
      { pregunta: '¿Mi pareja puede ver todos mis gastos en LukApp?', respuesta: 'No. En un espacio compartido solo se ve lo que anotan ahí. Tus finanzas personales siguen siendo privadas.' },
    ],
    relacionados: ['cuentas-del-hogar', '/funciones', '/precios'],
  },
  {
    slug: 'cuentas-del-hogar',
    fecha: FECHA,
    titulo: 'Cómo llevar las cuentas de la casa: guía del presupuesto del hogar',
    tituloSeo: 'Cuentas de la casa: guía del presupuesto del hogar',
    descripcion: 'Cómo organizar las cuentas del hogar en Colombia: arriendo, servicios, mercado, imprevistos y ahorro, con un método simple para toda la familia.',
    resumen: 'Llevar las cuentas de la casa es distinto a llevar tus gastos personales: hay más personas, más pagos fijos y más imprevistos. La buena noticia es que el método es el mismo para un apartamento de dos personas que para una familia de cinco: saber cuánto entra, apartar primero lo obligatorio y darle un límite a lo demás.',
    secciones: [
      {
        titulo: '1. Haz la lista de todos los gastos fijos',
        texto: 'Empieza por lo que llega cada mes sin falta. Revisa tus extractos y recibos de los últimos tres meses para no olvidar nada:',
        lista: [
          'Vivienda: arriendo o cuota del crédito hipotecario y administración.',
          'Servicios públicos: agua, luz y gas. Usa un promedio, porque cambian mes a mes.',
          'Conectividad: internet, plan de celular y televisión.',
          'Educación: pensión del colegio, transporte escolar, cursos.',
          'Salud y seguros: medicina prepagada, pólizas, EPS si eres independiente.',
          'Suscripciones: plataformas de streaming, música, aplicaciones y gimnasio.',
          'Deudas: cuotas de tarjetas de crédito y préstamos.',
        ],
      },
      {
        titulo: '2. Estima los gastos variables',
        texto: 'Mercado, transporte, gasolina, domicilios, salidas y aseo cambian cada mes, pero tienen un rango. Revisa cuánto gastaste en cada uno en los últimos tres meses y usa el promedio como punto de partida.\n\nEl mercado suele ser el gasto variable más grande de un hogar. Partirlo en compras grandes quincenales y compras pequeñas de la semana ayuda a controlarlo, porque las compras pequeñas («pasé por la tienda por pan y salí con $40.000») son las que más se escapan.',
      },
      {
        titulo: '3. Aparta un fondo para imprevistos',
        texto: 'La lavadora se daña, el carro necesita llantas, alguien se enferma. En una casa los imprevistos no son la excepción, son parte del presupuesto. Si no les reservas plata, terminan en la tarjeta de crédito.\n\nUna regla práctica es apartar una cantidad fija cada mes, aunque sea pequeña, hasta tener el equivalente a uno o dos meses de gastos fijos. No tiene que estar en otra cuenta: basta con saber cuánto de tu saldo ya tiene ese destino y no tocarlo.',
      },
      {
        titulo: '4. Decide quién aporta y cómo',
        texto: 'Si en la casa hay más de un ingreso, definan cómo se reparte. Algunas familias juntan todo; otras ponen un aporte fijo o proporcional a lo que gana cada uno para los gastos comunes y el resto queda para cada persona. Lo importante es que todos sepan qué les toca y que el registro de lo pagado esté a la vista de todos.',
      },
      {
        titulo: '5. Revisa una vez por semana',
        texto: 'Un presupuesto que solo se mira a fin de mes llega tarde. Cinco minutos cada domingo bastan para ver si el mercado va por encima de lo planeado, si se acerca el pago de algún servicio o si hay que frenar los domicilios. Corregir a mitad de mes es mucho más fácil que arreglar el hueco cuando ya pasó.',
      },
      {
        titulo: 'Las cuentas de la casa en LukApp',
        texto: 'En LukApp puedes registrar los pagos que se repiten cada mes para confirmarlos con un toque cuando llega la fecha, poner un presupuesto a cada categoría y apartar plata en cajitas —por ejemplo, una para imprevistos y otra para la prima del colegio— sin sacarla del banco. El inicio te muestra el dinero disponible: tu saldo menos lo reservado y lo que tienes por pagar.\n\nSi los gastos de la casa se comparten, un espacio compartido permite que todos anoten lo que pagan y que la app calcule quién le debe a quién. El plan Gratis incluye un espacio de hasta cuatro personas.',
      },
    ],
    faq: [
      { pregunta: '¿Qué porcentaje del ingreso se debe gastar en vivienda?', respuesta: 'Como referencia, intenta que la vivienda no supere un tercio del ingreso del hogar. Si pasa de ahí, queda poco margen para imprevistos y ahorro.' },
      { pregunta: '¿Cómo controlo el gasto del mercado?', respuesta: 'Ponle un presupuesto mensual, divídelo por semanas y registra cada compra, incluidas las pequeñas de la tienda. Revisar cada semana te deja corregir a tiempo.' },
      { pregunta: '¿Puedo llevar las cuentas de la casa con varias personas?', respuesta: 'Sí. En LukApp, un espacio compartido permite que cada integrante anote lo que paga y ver quién le debe a quién.' },
    ],
    relacionados: ['organizar-gastos-en-pareja', 'presupuesto-mensual-colombia', '/funciones'],
  },
  {
    slug: 'cuenta-exenta-4x1000',
    fecha: FECHA,
    titulo: 'Cuenta exenta del 4x1000: cómo funciona el cupo de 350 UVT',
    tituloSeo: 'Cuenta exenta del 4x1000: cupo de 350 UVT',
    descripcion: 'Cómo funciona la exención del 4x1000 (GMF) en Colombia: el cupo mensual de 350 UVT, cuánto es en pesos en 2026 y qué cambió desde diciembre de 2024.',
    resumen: 'El gravamen a los movimientos financieros, más conocido como 4x1000, cobra $4 por cada $1.000 que mueves en ciertas operaciones. Pero cada persona tiene un cupo mensual de retiros exentos. Entender cómo funciona ese cupo, y lo que cambió desde diciembre de 2024, puede ahorrarte plata cada mes.',
    secciones: [
      {
        titulo: 'Qué es el 4x1000',
        texto: 'El GMF es un impuesto del 0,4 % sobre las transacciones financieras gravadas, como los retiros y las transferencias desde tus cuentas. En la práctica: si retiras o transfieres $1.000.000 y la operación está gravada, pagas $4.000. En tus extractos puede aparecer como GMF, gravamen o 4x1000.',
      },
      {
        titulo: 'El cupo exento de 350 UVT',
        texto: 'El Estatuto Tributario (artículo 879, numeral 1) exime del 4x1000 los retiros de cuentas de ahorro, depósitos electrónicos y tarjetas prepago hasta 350 UVT al mes por persona. Lo que pase de ese tope sí paga el impuesto.\n\nCon la UVT de 2026 en $52.374, el cupo exento equivale a $18.330.900 al mes. Para la mayoría de personas, eso significa que sus movimientos del día a día no deberían pagar 4x1000, siempre que la exención esté bien marcada.',
      },
      {
        titulo: 'Qué cambió desde el 13 de diciembre de 2024',
        texto: 'Antes había que decirle al banco cuál era la única cuenta exenta, y los retiros de cualquier otra cuenta pagaban el impuesto aunque no hubieras usado el cupo. Desde el 13 de diciembre de 2024, el cupo es de la persona y no de una cuenta: se puede repartir entre varias cuentas, incluso en bancos distintos. El tope sigue siendo de 350 UVT en total al mes.\n\nEn la práctica, conviene confirmar con cada banco que tus cuentas estén marcadas para usar el beneficio y revisar el extracto los primeros meses para verificar que no te estén cobrando.',
      },
      {
        titulo: 'Un ejemplo con números',
        texto: 'Imagina que en un mes retiras y transfieres $3.500.000 entre tu cuenta de nómina y una cuenta de ahorros en otro banco. Como el total está muy por debajo de $18.330.900, esos movimientos no deberían pagar 4x1000, siempre que tus cuentas estén marcadas para usar el beneficio.\n\nAhora imagina un mes excepcional en el que mueves $20.000.000 porque pagaste la cuota inicial de un carro. Solo paga el excedente: $20.000.000 menos $18.330.900 son $1.669.100, y el 0,4 % de eso son unos $6.676. Sin la exención, el impuesto sobre el total habría sido de $80.000. Por eso vale la pena revisar que el beneficio esté activo antes de un movimiento grande.',
      },
      {
        titulo: 'Cómo saber si te están cobrando de más',
        texto: 'Revisa tus extractos y busca los cobros de GMF. Si tus retiros del mes no superan el cupo y aun así aparece el cobro, puede que la cuenta no esté marcada como exenta. Algunos puntos a revisar:',
        lista: [
          'Suma los retiros y transferencias del mes en todas tus cuentas de ahorro.',
          'Compara el total con el cupo de 350 UVT del año.',
          'Si hay cobros por debajo del cupo, pregúntale a tu banco si la exención está activa.',
          'Recuerda que las cuentas corrientes y algunas operaciones tienen reglas distintas.',
        ],
      },
      {
        titulo: 'Lleva la cuenta de tu cupo en LukApp',
        texto: 'En LukApp, la pantalla Impuesto 4x1000 te muestra cuánto del cupo exento llevas usado en el mes y, si te pasas, cuánto pagarías aproximadamente, con la UVT del año. Como registras tus movimientos por cuenta, es más fácil ver cuándo te acercas al tope.\n\nEsta información es orientativa. Las condiciones de cada exención dependen de la normativa vigente y de tu entidad financiera; ante dudas, consulta con tu banco o con un profesional tributario.',
      },
    ],
    faq: [
      { pregunta: '¿Cuánto es el cupo exento del 4x1000 en 2026?', respuesta: 'Son 350 UVT al mes. Con la UVT de 2026 en $52.374, equivale a $18.330.900 mensuales en retiros exentos por persona.' },
      { pregunta: '¿Puedo tener varias cuentas exentas del 4x1000?', respuesta: 'Desde el 13 de diciembre de 2024 el cupo es de la persona y se puede repartir entre varias cuentas, incluso en distintos bancos, sin superar 350 UVT al mes en total.' },
      { pregunta: '¿LukApp cobra o paga el 4x1000?', respuesta: 'No. LukApp no mueve dinero; solo te ayuda a calcular el impuesto y a seguir tu cupo exento con los movimientos que registras.' },
    ],
    relacionados: ['calcular-4x1000', 'importar-extractos-bancarios', '/funciones'],
  },
  {
    slug: 'registrar-gastos-por-voz',
    fecha: FECHA,
    titulo: 'Registrar gastos por voz: la forma más rápida de llevar tus cuentas',
    tituloSeo: 'Registrar gastos por voz: cómo funciona',
    descripcion: 'Cómo funciona registrar gastos por voz con inteligencia artificial, por qué ayuda a no abandonar el presupuesto y cómo hacerlo en LukApp.',
    resumen: 'Mucha gente deja de llevar sus gastos porque anotarlos es tedioso. Registrar gastos por voz cambia eso: dices lo que compraste en una frase, como se lo contarías a un amigo, y la app hace el resto. Tres segundos en lugar de un formulario.',
    secciones: [
      {
        titulo: 'Cómo funciona',
        texto: 'Tocas el micrófono y dices algo como «almuerzo de 18 mil con la tarjeta» o «me pagaron 2 millones de la quincena». Una inteligencia artificial entiende la frase y separa los datos: el valor, si es gasto o ingreso, la categoría, la cuenta y la fecha. Antes de guardar, ves el movimiento armado y puedes corregir lo que haga falta.\n\nLa clave es que no tienes que hablarle a la app con un formato especial. Puedes decir «cuarenta mil», «40 lucas» o «$40.000»; «ayer» o «el sábado»; «en efectivo» o «con la tarjeta».',
      },
      {
        titulo: 'Por qué la voz ayuda a no abandonar',
        texto: 'Un hábito se mantiene cuando es fácil. Registrar un gasto con formulario implica abrir la app, elegir la categoría, escribir el monto y escoger la cuenta: cuatro decisiones pequeñas que, repetidas diez veces al día, se vuelven una carga. Con la voz, el esfuerzo se reduce a una frase.\n\nAdemás, al registrar en el momento de la compra no dependes de tu memoria al final del día. Los gastos pequeños —el tinto, el parqueadero, la propina— quedan anotados y dejan de ser la fuga invisible de tu presupuesto.',
      },
      {
        titulo: 'Un día cualquiera, registrado por voz',
        texto: 'Así se ve en la práctica. A las 7:40 compras un tinto y un pandebono camino al trabajo: «tinto y pandebono, 7 mil». Al mediodía: «almuerzo de 18 mil con la tarjeta». En la tarde pagas el parqueadero: «parqueadero 6 mil». En la noche pides un domicilio: «domicilio de hamburguesas, 52 mil con la tarjeta de crédito».\n\nCuatro frases, menos de un minuto en total, y al final del día tienes $83.000 registrados en sus categorías y cuentas correctas. Sin la voz, lo más probable es que solo hubieras anotado el domicilio, el gasto grande, y los otros $31.000 se habrían perdido. Multiplica eso por treinta días y entiendes por qué el mes nunca cuadra.',
      },
      {
        titulo: 'Consejos para registrar mejor por voz',
        texto: 'La voz funciona mejor cuando la frase trae lo esencial. Algunos consejos:',
        lista: [
          'Di el valor y qué compraste: «mercado de 230 mil».',
          'Menciona la cuenta si no es la de siempre: «con la tarjeta de crédito».',
          'Si fue otro día, dilo: «ayer pagué el gas, 48 mil».',
          'Puedes registrar ingresos igual: «me consignaron 500 mil del arriendo».',
          'Revisa el resultado antes de guardar las primeras veces, hasta que te acostumbres.',
        ],
      },
      {
        titulo: 'Otras formas rápidas de registrar',
        texto: 'No siempre puedes hablar en voz alta. Por eso conviene que la app te dé alternativas igual de rápidas: escribir la misma frase como si fuera un mensaje, tomar una foto del recibo para que se lean los datos o importar el extracto PDF del banco para registrar un mes entero de una vez.',
      },
      {
        titulo: 'Registrar por voz en LukApp',
        texto: 'LukApp nació alrededor del registro por voz. El botón del micrófono está siempre a la mano en la pantalla de inicio, entiende cómo hablamos en Colombia y anota en pesos colombianos. Si usas iPhone, también puedes configurar un atajo para que cada pago con Apple Pay quede registrado solo.\n\nEl plan Gratis incluye 60 registros por voz al mes y Premium 300. El registro por texto, por foto y manual no tiene límite en ningún plan.',
      },
    ],
    faq: [
      { pregunta: '¿Qué app permite registrar gastos por voz en Colombia?', respuesta: 'LukApp permite registrar gastos e ingresos por voz en pesos colombianos. Dices la frase y la app identifica el monto, la categoría y la cuenta.' },
      { pregunta: '¿Registrar por voz es gratis?', respuesta: 'Sí. El plan Gratis de LukApp incluye 60 registros por voz al mes. Premium amplía el cupo a 300 al mes.' },
      { pregunta: '¿Y si la app entiende mal lo que dije?', respuesta: 'Antes de guardar ves el movimiento armado y puedes corregir el valor, la categoría o la cuenta.' },
    ],
    relacionados: ['app-para-controlar-gastos', '/funciones', 'controlar-gastos-personales'],
  },
];
