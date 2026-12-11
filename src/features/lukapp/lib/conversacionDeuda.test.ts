import { describe, expect, it } from 'vitest';
import { continuarDeuda, leerMontoConversacion } from './conversacionDeuda';
import { responderAsesor, detectarMovimiento, type AsesorContext } from './asesorBot';
import { LEXICO_VACIO } from './aprendizaje';
import type { Cajita } from '../data/modelos';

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
    expect(r.respuesta).not.toContain('Cuál es el saldo total');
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
    expect(r.respuesta).toContain('No pude identificar');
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
    expect(comparacion.text).toContain('por debajo de la reserva');
    expect(contexto.conversacionDeuda?.ingresosInciertos).toBe(true);
    expect(enviar('reserva: 800 mil').text).toContain('$800.000');
    enviar('Cancelar');
    expect(contexto.conversacionDeuda).toBeUndefined();
    expect(responderAsesor('Pagué 70 mil en comida', [], [], {}, [], LEXICO_VACIO, contexto).action?.amount).toBe(70000);
  });
  it('acepta datos etiquetados juntos y no ofrece usar una reserva inexistente', () => {
    const r = continuarDeuda('deuda: 700 mil; ahorros: 200 mil; reserva: 500 mil');
    expect(r.estado).toMatchObject({ deuda: 700000, ahorros: 200000, reserva: 500000 });
    expect(r.respuesta).toContain('máximo **$0**');
    expect(r.respuesta).toContain('supera tus ahorros');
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
      expect(r.respuesta).not.toContain('No pude identificar');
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
      expect(r.respuesta).toContain('Sumé **$600.000** de ahorros y **$1.400.000** de prima: **$2.000.000**');
      expect(r.respuesta).toContain('todavía no te llega');
      expect(r.respuesta).not.toContain('No pude identificar');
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
