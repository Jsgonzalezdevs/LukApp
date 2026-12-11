import { describe, expect, it } from 'vitest';
import { continuarDeuda, leerMontoConversacion } from './conversacionDeuda';
import { responderAsesor, detectarMovimiento, reconstruirConsultaDeuda, partirEnMovimientos, type AsesorContext } from './asesorBot';
import { LEXICO_VACIO } from './aprendizaje';
import type { Cajita } from '../data/modelos';
import type { Transaction } from '../types';
import { bogotaDate, shiftMonth } from './localDate';

describe('conversación guiada de deuda', () => {
  const cajita: Cajita = { id: 'mac', nombre: 'MacBook Air M5', tipo: 'cajita', icon: 'Wallet', metaCop: 5000000, tasaEaPct: null, archivedAt: null, createdAt: '' };
  it('usa el saldo de la cajita indicada sin confundir M5 con un monto', () => {
    const r = responderAsesor('Lo que tengo de ahorro en la cajita de la MacBook Air M5', [], [cajita], { mac: 1500000 }, [], LEXICO_VACIO, {
      ultimoAsunto: null, ultimaFecha: null, conversacionDeuda: { deuda: 900000, pendiente: 'ahorros' },
    });
    expect(r.newContext.conversacionDeuda).toMatchObject({ ahorros: 1500000, pendiente: 'reserva' });
    expect(r.text).toContain('MacBook Air M5');
    expect(r.action).toBeUndefined();
  });
  it('distingue saldo cero, saldo ausente y nombres duplicados', () => {
    const estado = { deuda: 900000, pendiente: 'ahorros' as const };
    const pregunta = 'Mi ahorro en la cajita MacBook Air M5';
    expect(continuarDeuda(pregunta, estado, [cajita], { mac: 0 }).estado?.ahorros).toBe(0);
    expect(continuarDeuda(pregunta, estado, [cajita], {}).estado?.ahorros).toBeUndefined();
    expect(continuarDeuda(pregunta, estado, [cajita, { ...cajita, id: 'otra' }], { mac: 500 }).respuesta).toContain('varias cajitas');
    expect(continuarDeuda(pregunta, estado, [{ ...cajita, archivedAt: '2026-01-01' }], { mac: 500 }).estado?.ahorros).toBeUndefined();
  });
  it.each(['No perdón, eran 900.000', 'Perdón, son 900 mil', 'Eran 900000', 'Corrijo: 900000', 'Me equivoqué, eran 900000'])('corrige el dato anterior sin responder la pregunta siguiente: %s', texto => {
    const inicial = continuarDeuda('90000', { pendiente: 'deuda' });
    const r = continuarDeuda(texto, inicial.estado);
    expect(r.estado?.deuda).toBe(900000);
    expect(r.estado?.ahorros).toBeUndefined();
    expect(r.estado?.pendiente).toBe('ahorros');
    expect(r.respuesta).toContain('corregí');
  });
  it('corrige ahorros y reserva, pero un monto simple responde la pregunta pendiente', () => {
    const deuda = continuarDeuda('900000', { pendiente: 'deuda' });
    const ahorros = continuarDeuda('1000000', deuda.estado);
    const corregido = continuarDeuda('No perdón, eran 2000000', ahorros.estado);
    expect(corregido.estado).toMatchObject({ deuda: 900000, ahorros: 2000000, pendiente: 'reserva' });
    const reserva = continuarDeuda('500000', corregido.estado);
    expect(continuarDeuda('Eran 700000', reserva.estado).estado?.reserva).toBe(700000);
  });
  it('no adivina qué corregir cuando no hay un dato anterior', () => {
    const r = continuarDeuda('No perdón, eran 900000', { pendiente: 'deuda' });
    expect(r.estado?.deuda).toBeUndefined();
  });
  it.each(['El saldo total es 900000', 'Mi deuda es 900 mil pesos.', 'El saldo pendiente es $900.000', 'Son 900000', 'En total son 900 mil'])('acepta una respuesta natural: %s', texto => {
    const r = continuarDeuda(texto, { pendiente: 'deuda', ingresosInciertos: true });
    expect(r.estado?.deuda).toBe(900000);
    expect(r.estado?.pendiente).toBe('ahorros');
    expect(r.respuesta).not.toContain('Cuánto debes en total');
    expect(r.respuesta).not.toContain('situación laboral');
  });
  it('avanza con ahorros y reserva expresados en frases', () => {
    const ahorro = continuarDeuda('Tengo ahorrado 1,5 millones', { deuda: 900000, pendiente: 'ahorros' });
    expect(ahorro.estado?.ahorros).toBe(1500000);
    const reserva = continuarDeuda('Necesito conservar 500 mil pesos.', ahorro.estado);
    expect(reserva.estado?.reserva).toBe(500000);
    expect(reserva.estado?.pendiente).toBeUndefined();
  });
  it.each(['La cuota es 70000', 'No sé, entre 500000 y 900000', 'La tasa es 2%', 'No debo 900000'])('no sustituye el saldo con datos ambiguos: %s', texto => {
    const r = continuarDeuda(texto, { pendiente: 'deuda' });
    expect(r.estado?.deuda).toBeUndefined();
    expect(r.respuesta).toContain('no alcancé a entender');
  });
  it.each([['70000', 70000], ['$700.000', 700000], ['1,5 millones', 1500000], ['70 mil', 70000], ['0', 0]])('interpreta %s', (texto, esperado) => {
    expect(leerMontoConversacion(String(texto))).toBe(esperado);
  });
  it.each(['enero 2027', '2% mensual', '70000 y 50000', '-50', '1.5', 'no sé'])('no inventa un monto con %s', texto => {
    expect(leerMontoConversacion(texto)).toBeNull();
  });
  it('recuerda tres turnos, compara y permite corregir sin registrar', () => {
    let contexto: AsesorContext = { ultimoAsunto: null, ultimaFecha: null };
    const enviar = (texto: string) => {
      expect(detectarMovimiento(texto, [], [], [], LEXICO_VACIO, contexto).propuesta).toBeNull();
      const r = responderAsesor(texto, [], [], {}, [], LEXICO_VACIO, contexto);
      contexto = r.newContext;
      expect(r.action).toBeUndefined();
      expect(r.actions).toBeUndefined();
      return r;
    };
    enviar('Me recomiendas pagar mi deuda con ahorros, mi contrato termina en enero');
    expect(enviar('700 mil').newContext.conversacionDeuda?.pendiente).toBe('ahorros');
    expect(enviar('1 millón').newContext.conversacionDeuda?.pendiente).toBe('reserva');
    const comparacion = enviar('500 mil');
    expect(comparacion.text).toContain('$200.000');
    expect(comparacion.text).toContain('menos de lo que quieres guardar');
    expect(contexto.conversacionDeuda?.ingresosInciertos).toBe(true);
    expect(enviar('reserva: 800 mil').text).toContain('$800.000');
    enviar('Cancelar');
    expect(contexto.conversacionDeuda).toBeUndefined();
    expect(responderAsesor('Pagué 70 mil en comida', [], [], {}, [], LEXICO_VACIO, contexto).action?.amount).toBe(70000);
  });
  it('acepta datos etiquetados juntos y no ofrece usar una reserva inexistente', () => {
    const r = continuarDeuda('deuda: 700 mil; ahorros: 200 mil; reserva: 500 mil');
    expect(r.estado).toMatchObject({ deuda: 700000, ahorros: 200000, reserva: 500000 });
    expect(r.respuesta).toContain('no te alcanza para abonar');
    expect(r.respuesta).toContain('necesitas guardar **$500.000** y cuentas con **$200.000**');
  });
  it('no trata cuotas ambiguas como saldo total y permite cambiar a un gasto', () => {
    const r = continuarDeuda('Mi deuda tiene una cuota de 70000');
    expect(r.estado?.deuda).toBeUndefined();
    const siguiente = continuarDeuda('Pagué 70000 en comida', r.estado);
    expect(siguiente.estado).toBeUndefined();
    expect(siguiente.respuesta).toBeNull();
  });
  describe('usa las tarjetas y deudas que la persona ya registró', () => {
    const base = { icon: 'CreditCard', metaCop: null, tasaEaPct: null, archivedAt: null, createdAt: '' };
    const visa: Cajita = { ...base, id: 'visa', nombre: 'Visa Davivienda', tipo: 'tarjeta' };
    const master: Cajita = { ...base, id: 'master', nombre: 'Mastercard Bancolombia', tipo: 'tarjeta' };
    const prestamo: Cajita = { ...base, id: 'prestamo', nombre: 'Préstamo mamá', tipo: 'deuda' };
    const pagada: Cajita = { ...base, id: 'pagada', nombre: 'Falabella', tipo: 'tarjeta' };
    const cajitas = [visa, master, prestamo, pagada];
    const balances = { visa: 1200000, master: 800000, prestamo: 500000, pagada: 0 };
    const inicio = 'Mira siento que tengo una deuda muy grande, ya viene diciembre y quiero ver como me puedo cuadrar, hoy me llega mi pago con prima pero no se si pagarlo todo';

    it('muestra lo registrado al pedir el saldo y suma las tarjetas cuando se las nombra', () => {
      const primera = continuarDeuda(inicio, undefined, cajitas, balances);
      expect(primera.estado?.pendiente).toBe('deuda');
      expect(primera.respuesta).toContain('«Visa Davivienda» $1.200.000');
      expect(primera.respuesta).toContain('en total **$2.500.000**');
      expect(primera.respuesta).not.toContain('Falabella');
      const r = continuarDeuda('Pues el saldo son las de mis tarjetas de credito', primera.estado, cajitas, balances);
      expect(r.estado).toMatchObject({ deuda: 2000000, pendiente: 'ahorros' });
      expect(r.respuesta).toContain('Tomé **$2.000.000** del saldo registrado de tus tarjetas de crédito');
      expect(r.respuesta).not.toContain('no alcancé a entender');
    });
    it('un «sí» a la lista usa el total de todas las deudas', () => {
      const primera = continuarDeuda(inicio, undefined, cajitas, balances);
      expect(continuarDeuda('Sí', primera.estado, cajitas, balances).estado?.deuda).toBe(2500000);
    });
    it('«todas mis deudas» en la primera frase ya toma el total', () => {
      const r = continuarDeuda('Ayúdame a pagar todas mis deudas', undefined, cajitas, balances);
      expect(r.estado).toMatchObject({ deuda: 2500000, pendiente: 'ahorros' });
      expect(r.respuesta).toContain('prima');
    });
    it('una deuda nombrada se usa sola y una cifra escrita manda sobre lo registrado', () => {
      expect(continuarDeuda('Me conviene pagar el préstamo mamá?', undefined, cajitas, balances).estado?.deuda).toBe(500000);
      expect(continuarDeuda('El saldo de mis tarjetas es 3 millones', { pendiente: 'deuda' }, cajitas, balances).estado?.deuda).toBeUndefined();
      expect(continuarDeuda('3 millones', { pendiente: 'deuda' }, cajitas, balances).estado?.deuda).toBe(3000000);
    });
    it('pregunta cuál si dice «la tarjeta» y hay varias', () => {
      const r = continuarDeuda('Me recomiendas pagar la tarjeta', undefined, cajitas, balances);
      expect(r.estado?.deuda).toBeUndefined();
      expect(r.respuesta).toContain('varias tarjetas');
      expect(continuarDeuda('La Visa Davivienda', r.estado, cajitas, balances).estado?.deuda).toBe(1200000);
    });
    it('avisa si no hay tarjetas registradas en vez de decir que no entendió', () => {
      const r = continuarDeuda('Son las de mis tarjetas', { pendiente: 'deuda' }, [prestamo], balances);
      expect(r.estado?.deuda).toBeUndefined();
      expect(r.respuesta).toContain('No tengo tarjetas de crédito con saldo registradas');
    });
    it('la prima cuenta como dinero disponible', () => {
      expect(continuarDeuda('La prima es 2 millones', { deuda: 900000, pendiente: 'ahorros' }).estado?.ahorros).toBe(2000000);
    });
    it('suma ahorros y prima dichos en la misma frase', () => {
      const r = continuarDeuda('Tengo 600.000 en ahorros y espero que me llegue 1.400.000 en prima', { deuda: 1972382, pendiente: 'ahorros' }, cajitas, balances);
      expect(r.estado).toMatchObject({ deuda: 1972382, ahorros: 2000000, pendiente: 'reserva' });
      expect(r.respuesta).toContain('Sumé **$600.000** de ahorros y **$1.400.000** de prima: cuentas con **$2.000.000**');
      expect(r.respuesta).toContain('todavía no te llega');
      expect(r.respuesta).not.toContain('no alcancé a entender');
    });
    it.each([
      ['Tengo 600 mil ahorrados y una prima de 1,4 millones', 2000000],
      ['Mis ahorros son 600 mil', 600000],
      ['Ahorros: 600 mil, prima: 1 millón', 1600000],
      ['Tengo 2 millones en cesantías', 2000000],
    ])('lee el dinero disponible en «%s»', (texto, esperado) => {
      expect(continuarDeuda(texto, { deuda: 900000, pendiente: 'ahorros' }).estado?.ahorros).toBe(esperado);
    });
    it('no cuenta el sueldo, una cuota ni un interés como dinero disponible', () => {
      for (const texto of ['Mi sueldo es 2 millones', 'La cuota es 70000 y la tasa 2%']) {
        const r = continuarDeuda(texto, { deuda: 900000, pendiente: 'ahorros' });
        expect(r.estado?.ahorros).toBeUndefined();
        expect(r.respuesta).toContain('600 mil en ahorros y 1,4 millones de prima');
      }
    });
    it('responderAsesor le pasa las deudas registradas a la consulta', () => {
      const contexto: AsesorContext = { ultimoAsunto: null, ultimaFecha: null, conversacionDeuda: { pendiente: 'deuda' } };
      const r = responderAsesor('Pues el saldo son las de mis tarjetas de credito', [], cajitas, balances, [], LEXICO_VACIO, contexto);
      expect(r.newContext.conversacionDeuda?.deuda).toBe(2000000);
      expect(r.action).toBeUndefined();
    });
  });
  it.each(['No pagué 70000', 'Mi sueldo es 1500000', 'Tengo ahorrado 200000', 'No registres 70000 en comida'])('no propone registrar %s', texto => {
    expect(detectarMovimiento(texto, [], [], [], LEXICO_VACIO, { ultimoAsunto: null, ultimaFecha: null }).propuesta).toBeNull();
  });
});

describe('frases de situación, montos con puntos y conversaciones reabiertas', () => {
  const base = { icon: 'CreditCard', metaCop: null, tasaEaPct: null, archivedAt: null, createdAt: '' };
  const visa: Cajita = { ...base, id: 'visa', nombre: 'Visa Davivienda', tipo: 'tarjeta' };
  const master: Cajita = { ...base, id: 'master', nombre: 'Mastercard Bancolombia', tipo: 'tarjeta' };
  const deudas = [visa, master];
  const saldos = { visa: 1172382, master: 800000 };
  const limpio: AsesorContext = { ultimoAsunto: null, ultimaFecha: null };
  const frase = 'Tengo 600.000 en ahorros y espero que me llegue 1.400.000 en prima';
  const historial = [
    'Mira siento que tengo una deuda muy grande, ya viene diciembre y quiero ver como me puedo cuadrar y quitarme todas mis deudas, hoy me llega mi pago con prima pero no se si pagarlo todo',
    'Pues el saldo son las de mis tarjetas de credito',
  ];

  it('la frase exacta nunca propone registrar nada, sin importar el camino', () => {
    const r = responderAsesor(frase, [], [], {}, [], LEXICO_VACIO, limpio);
    expect(r.action).toBeUndefined();
    expect(r.actions).toBeUndefined();
    expect(r.text).toContain('no registré ningún movimiento');
    expect(r.text).not.toContain('$600');
    expect(detectarMovimiento(frase, [], [], [], LEXICO_VACIO, limpio).propuesta).toBeNull();
  });
  it('con deudas registradas, la frase abre la consulta con el dinero ya puesto', () => {
    const r = responderAsesor(frase, [], deudas, saldos, [], LEXICO_VACIO, limpio);
    expect(r.action).toBeUndefined();
    expect(r.newContext.conversacionDeuda).toMatchObject({ ahorros: 2000000, pendiente: 'deuda' });
    expect(r.text).toContain('no registré ningún movimiento');
    expect(r.text).toContain('Sumé **$600.000** de ahorros y **$1.400.000** de prima');
    expect(r.text).toContain('en total **$1.972.382**');
    const sigue = responderAsesor('Sí', [], deudas, saldos, [], LEXICO_VACIO, r.newContext);
    expect(sigue.newContext.conversacionDeuda).toMatchObject({ deuda: 1972382, ahorros: 2000000, pendiente: 'reserva' });
  });
  it('al reabrir la conversación sigue esperando los ahorros y entiende la frase', () => {
    const estado = reconstruirConsultaDeuda(historial, deudas, saldos);
    expect(estado).toMatchObject({ deuda: 1972382, pendiente: 'ahorros' });
    const r = responderAsesor(frase, [], deudas, saldos, [], LEXICO_VACIO, { ...limpio, conversacionDeuda: estado });
    expect(r.newContext.conversacionDeuda).toMatchObject({ deuda: 1972382, ahorros: 2000000, pendiente: 'reserva' });
    expect(r.text).toContain('Sumé **$600.000** de ahorros y **$1.400.000** de prima: cuentas con **$2.000.000**');
    expect(r.text).toContain('cuánto quieres guardar');
    expect(r.action).toBeUndefined();
    expect(r.actions).toBeUndefined();
    const final = responderAsesor('500 mil', [], deudas, saldos, [], LEXICO_VACIO, r.newContext);
    expect(final.text).toContain('Puedes abonar hasta **$1.500.000**');
  });
  it('no reconstruye consultas cerradas ni conversaciones de otros temas', () => {
    expect(reconstruirConsultaDeuda([...historial, 'cancelar'], deudas, saldos)).toBeUndefined();
    expect(reconstruirConsultaDeuda(['Pagué 50 mil en comida', 'cuanto gaste este mes'], deudas, saldos)).toBeUndefined();
    expect(reconstruirConsultaDeuda([...historial, 'Tengo 2 millones de ahorros', 'reserva 500 mil'], deudas, saldos)).toBeUndefined();
  });
  it.each(['Tengo que guardar 500 mil', 'Debo dejar 500 mil', 'Quiero conservar 500.000'])('entiende la reserva dicha como «%s»', (texto) => {
    expect(continuarDeuda(texto, { deuda: 1972382, ahorros: 2000000, pendiente: 'reserva' }).estado?.reserva).toBe(500000);
  });
  it('partir una frase conserva los puntos y comas de los montos', () => {
    expect(partirEnMovimientos(frase)).toEqual(['Tengo 600.000 en ahorros', 'espero que me llegue 1.400.000 en prima']);
    expect(partirEnMovimientos('Gasté 1,5 millones en arriendo, 20.000 en taxi y 3.500 en pan')).toEqual(['Gasté 1,5 millones en arriendo', '20.000 en taxi', '3.500 en pan']);
  });
  it('varios movimientos con puntos de miles se leen completos', () => {
    const r = detectarMovimiento('Gasté 600.000 en mercado y 1.400.000 en arriendo', [], [], [], LEXICO_VACIO, limpio);
    expect(r.propuesta?.actions?.map((a) => a.amount)).toEqual([600000, 1400000]);
    expect(r.propuesta?.actions?.some((a) => a.description.includes('000'))).toBe(false);
    const respuesta = responderAsesor('Gasté 600.000 en mercado y 1.400.000 en arriendo', [], [], {}, [], LEXICO_VACIO, limpio);
    expect([respuesta.action, ...(respuesta.actions ?? [])].filter(Boolean).map((a) => a!.amount).sort()).toEqual([1400000, 600000]);
  });
  it('si mezcla un movimiento con su situación, solo propone el movimiento', () => {
    const r = detectarMovimiento('Gasté 50.000 en comida y tengo 200.000 en Nequi', [], [], [], LEXICO_VACIO, limpio);
    expect(r.propuesta?.action?.amount ?? r.propuesta?.actions?.[0]?.amount).toBe(50000);
    expect(r.propuesta?.actions ?? []).toHaveLength(0);
  });
  it.each(['Me pagaron la prima de 1.400.000', 'Me llegó la prima de 1.400.000', 'Recibí 600.000 de cesantías'])('un ingreso que ya pasó sí se propone: %s', (texto) => {
    const r = detectarMovimiento(texto, [], [], [], LEXICO_VACIO, limpio);
    expect(r.propuesta).not.toBeNull();
    expect(r.intent.kind).toBe('ingreso');
  });
  it.each(['Tengo que pagar 500 mil de arriendo', 'Me van a pagar 2 millones el viernes', 'Tengo 300.000 en Nequi', 'Espero 1.400.000 de prima'])('una situación o algo futuro no se propone: %s', (texto) => {
    expect(detectarMovimiento(texto, [], [], [], LEXICO_VACIO, limpio).propuesta).toBeNull();
    const r = responderAsesor(texto, [], [], {}, [], LEXICO_VACIO, limpio);
    expect(r.action).toBeUndefined();
    expect(r.actions).toBeUndefined();
  });
});

describe('una conversación que suena a persona', () => {
  const base = { icon: 'CreditCard', metaCop: null, tasaEaPct: null, archivedAt: null, createdAt: '' };
  const visa: Cajita = { ...base, id: 'visa', nombre: 'Visa Davivienda', tipo: 'tarjeta', tasaEaPct: 28.5 };
  const master: Cajita = { ...base, id: 'master', nombre: 'Mastercard Bancolombia', tipo: 'tarjeta', tasaEaPct: 24 };
  const deudas = [visa, master];
  const saldos = { visa: 1172382, master: 800000 };
  const mes = bogotaDate().slice(0, 7);
  const gasto = (meses: number, monto: number): Transaction => ({
    id: `g${meses}`, kind: 'gasto', amountCop: monto, category: 'comida', description: 'mercado',
    occurredOn: `${shiftMonth(mes, -meses)}-10`, cuentaId: null, rawTranscript: '', createdAt: '',
  });
  // 1,2 millones, 1 millón y 800 mil: promedio de un millón al mes.
  const historial = [gasto(1, 1200000), gasto(2, 1000000), gasto(3, 800000), gasto(0, 9000000)];
  const enReserva: AsesorContext = {
    ultimoAsunto: null, ultimaFecha: null,
    conversacionDeuda: { deuda: 1972382, ahorros: 2000000, pendiente: 'reserva', deudaIds: ['visa', 'master'], dineroPorLlegar: true },
  };
  const airFryer = 'Eso no lo se me encantaria comprar una air fryer para regalo de mis papas que puede estar costando como 300000 entonces no se que hacer';

  it('entiende «no sé» y la air fryer, y propone cuánto guardar con sus gastos reales', () => {
    const r = responderAsesor(airFryer, historial, deudas, saldos, [], LEXICO_VACIO, enReserva);
    expect(r.text).not.toContain('no alcancé a entender');
    expect(r.text).toContain('Aparto **$300.000** para la air fryer para tus papás');
    expect(r.text).toContain('Tranqui, lo calculamos juntos');
    expect(r.text).toContain('en un mes gastas unos **$1.000.000**');
    expect(r.text).toContain('serían **$1.300.000**');
    expect(r.text).not.toContain('Deuda: **');
    expect(r.suggestions).toEqual(['Sí', 'Cancelar']);
    expect(r.action).toBeUndefined();
    expect(r.newContext.conversacionDeuda).toMatchObject({ pendiente: 'reserva', reservaSugerida: 1300000, compromisos: [{ descripcion: 'la air fryer para tus papás', monto: 300000 }] });

    const final = responderAsesor('Sí', historial, deudas, saldos, [], LEXICO_VACIO, r.newContext);
    expect(final.newContext.conversacionDeuda).toMatchObject({ reserva: 1300000, pendiente: undefined });
    expect(final.text).toContain('Guardas **$1.300.000**: **$1.000.000** para tus gastos y **$300.000** de la air fryer para tus papás');
    expect(final.text).toContain('Puedes abonar hasta **$700.000**');
    expect(final.text).toContain('Te quedarían **$1.272.382** por pagar');
    expect(final.text).toContain('Empieza por «Visa Davivienda», que es la que más interés cobra (28,5% E.A.)');
    expect(final.text).toContain('Espera a que ese pago esté en tu cuenta');
    expect(final.suggestions).toEqual(['Terminar consulta']);
  });
  it('sin gastos registrados, guía el cálculo y suma la compra a lo que diga', () => {
    const r = responderAsesor(airFryer, [], deudas, saldos, [], LEXICO_VACIO, enReserva);
    expect(r.text).toContain('Piensa en lo que gastas en un mes normal');
    expect(r.text).toContain('Después le sumo **$300.000** de la air fryer para tus papás');
    expect(r.suggestions).toEqual(['No sé', 'Cancelar']);
    const final = responderAsesor('1 millón', [], deudas, saldos, [], LEXICO_VACIO, r.newContext);
    expect(final.newContext.conversacionDeuda?.reserva).toBe(1300000);
  });
  it('corrige el precio de la compra en vez de apartarla dos veces', () => {
    const r = responderAsesor(airFryer, historial, deudas, saldos, [], LEXICO_VACIO, enReserva);
    for (const correccion of ['La air fryer cuesta 250 mil', 'mejor cuesta 250000']) {
      const c = responderAsesor(correccion, historial, deudas, saldos, [], LEXICO_VACIO, r.newContext);
      expect(c.newContext.conversacionDeuda?.compromisos).toEqual([{ descripcion: 'la air fryer para tus papás', monto: 250000 }]);
      expect(c.newContext.conversacionDeuda?.reservaSugerida).toBe(1250000);
      expect(c.text).toContain('Corregí el precio de la air fryer para tus papás');
    }
  });
  it('confirma solo el dato nuevo, sin repetir el resumen', () => {
    const r = continuarDeuda('1 millón', { deuda: 900000, pendiente: 'ahorros' });
    expect(r.respuesta).toContain('Perfecto, cuentas con **$1.000.000**.');
    expect(r.respuesta).not.toContain('Deuda: **');
    expect(r.respuesta).toContain('Última pregunta');
  });
  it('al terminar, una pregunta de otro tema sale de la consulta en vez de repetir el resultado', () => {
    const final = responderAsesor('500 mil', [], deudas, saldos, [], LEXICO_VACIO, enReserva);
    expect(final.newContext.conversacionDeuda?.pendiente).toBeUndefined();
    const otra = responderAsesor('cuanto gaste en comida este mes', historial, deudas, saldos, [], LEXICO_VACIO, final.newContext);
    expect(otra.newContext.conversacionDeuda).toBeUndefined();
    expect(otra.text).not.toContain('Listo, con tus números');
    const corrige = responderAsesor('quiero guardar 600 mil', [], deudas, saldos, [], LEXICO_VACIO, final.newContext);
    expect(corrige.text).toContain('Guardas **$600.000**');
    const termina = responderAsesor('Terminar consulta', [], deudas, saldos, [], LEXICO_VACIO, final.newContext);
    expect(termina.newContext.conversacionDeuda).toBeUndefined();
    expect(termina.text).toContain('Cerramos la consulta');
  });
  it('sin tasas registradas aconseja igual y explica cómo afinarlo', () => {
    const sinTasa = [{ ...visa, tasaEaPct: null }, { ...master, tasaEaPct: null }];
    const final = responderAsesor('500 mil', [], sinTasa, saldos, [], LEXICO_VACIO, enReserva);
    expect(final.text).toContain('Si registras la tasa de cada tarjeta en Deudas, te digo cuál es');
  });
  it('un precio con «vale» u «ok» no se confunde con una compra', () => {
    const r = continuarDeuda('vale, 500 mil', { deuda: 900000, ahorros: 2000000, pendiente: 'reserva' });
    expect(r.estado?.compromisos).toBeUndefined();
  });
});

describe('aclaraciones a mitad de la consulta y preguntas aparte', () => {
  const base = { icon: 'CreditCard', metaCop: null, tasaEaPct: null, archivedAt: null, createdAt: '' };
  const visa: Cajita = { ...base, id: 'visa', nombre: 'Visa Davivienda', tipo: 'tarjeta' };
  const master: Cajita = { ...base, id: 'master', nombre: 'Mastercard Bancolombia', tipo: 'tarjeta' };
  const prestamo: Cajita = { ...base, id: 'prestamo', nombre: 'Préstamo mamá', tipo: 'deuda' };
  const saldos = { visa: 1172382, master: 800000, prestamo: 500000 };
  const limpio: AsesorContext = { ultimoAsunto: null, ultimaFecha: null };
  const primero = 'Mira siento que tengo una deuda muy grande, ya viene diciembre y quiero ver como me puedo cuadrar y quitarme todas mis deudas, hoy me llega mi pago con prima pero no se si pagarlo todo';

  it('«son las de mis tarjetas» después de tomar todas las deudas confirma en vez de no entender', () => {
    const inicio = responderAsesor(primero, [], [visa, master], saldos, [], LEXICO_VACIO, limpio);
    expect(inicio.newContext.conversacionDeuda).toMatchObject({ deuda: 1972382, pendiente: 'ahorros' });
    const r = responderAsesor('Pues el saldo son las de mis tarjetas de credito', [], [visa, master], saldos, [], LEXICO_VACIO, inicio.newContext);
    expect(r.text).not.toContain('no alcancé a entender');
    expect(r.text).toContain('Sí, ya estoy usando el saldo de tus tarjetas de crédito: **$1.972.382**');
    expect(r.text).toContain('¿Con cuánto dinero cuentas');
    expect(r.sinRespuestaPropia).toBeUndefined();
    expect(r.newContext.conversacionDeuda).toMatchObject({ deuda: 1972382, pendiente: 'ahorros' });
  });
  it('si también había un préstamo, «solo mis tarjetas» cambia la deuda', () => {
    const inicio = responderAsesor(primero, [], [visa, master, prestamo], saldos, [], LEXICO_VACIO, limpio);
    expect(inicio.newContext.conversacionDeuda?.deuda).toBe(2472382);
    const r = responderAsesor('Pues el saldo son las de mis tarjetas de credito', [], [visa, master, prestamo], saldos, [], LEXICO_VACIO, inicio.newContext);
    expect(r.text).toContain('Listo, ahora tomo solo tus tarjetas de crédito');
    expect(r.newContext.conversacionDeuda).toMatchObject({ deuda: 1972382, deudaIds: ['visa', 'master'], pendiente: 'ahorros' });
  });
  it('una pregunta aparte se le pasa a la IA sin perder la consulta', () => {
    const contexto: AsesorContext = { ...limpio, conversacionDeuda: { deuda: 1972382, pendiente: 'ahorros' } };
    const r = responderAsesor('Eres una IA?', [], [visa, master], saldos, [], LEXICO_VACIO, contexto);
    expect(r.sinRespuestaPropia).toBe(true);
    // Si no hay IA, esta respuesta queda de respaldo y la consulta sigue esperando.
    expect(r.text).toContain('¿Con cuánto dinero cuentas');
    expect(r.newContext.conversacionDeuda).toMatchObject({ deuda: 1972382, pendiente: 'ahorros' });
    const sigue = responderAsesor('Seguir con mi consulta', [], [visa, master], saldos, [], LEXICO_VACIO, r.newContext);
    expect(sigue.text).toContain('Dale, sigamos.');
    expect(sigue.sinRespuestaPropia).toBeUndefined();
    expect(sigue.newContext.conversacionDeuda?.pendiente).toBe('ahorros');
  });
});
