import { describe, expect, it } from 'vitest';
import type { CategoriaPersonal } from '../categorias';
import { parseTransaction } from './parseTransaction';
import { parseMultipleTransactions } from './parseMultipleTransactions';
import { instruccionesVacias, pausasDeTokens, resumirInstrucciones } from './instruccionesDictado';

const cuentas = [
  { id: 'nequi', nombre: 'Nequi' },
  { id: 'bc', nombre: 'Bancolombia' },
  { id: 'nu', nombre: 'Tarjeta Nu' },
  { id: 'efectivo', nombre: 'Efectivo' },
];

const categoria = (id: string, nombre: string): CategoriaPersonal => ({
  id,
  nombre,
  icon: 'tag',
  color: '#000000',
  createdAt: '2026-01-01T00:00:00.000Z',
  archivedAt: null,
});

const categorias = [
  categoria('cat-mascotas', 'Mascotas'),
  categoria('cat-casa', 'Cosas de la casa'),
  categoria('cat-regalos', 'Regalos'),
  categoria('cat-trabajo', 'Trabajo'),
];

const leer = (texto: string) => parseTransaction(texto, cuentas, categorias);

describe('órdenes dentro del dictado', () => {
  it('obedece la frase completa: categoría, tipo y cuenta, con una descripción limpia', () => {
    const r = leer(
      'Me gasté 50 mil en comida para el perro y porfa anótalo en la categoría de mascotas y necesito que lo coloques como gasto en Nequi',
    );
    expect(r).toMatchObject({
      kind: 'gasto',
      amount: 50000,
      category: 'cat-mascotas',
      cuentaId: 'nequi',
      description: 'Comida para el perro',
      needsReview: false,
    });
    expect(r.signals.categorySource).toBe('usuario');
    expect(r.signals.cuentaSource).toBe('preposicion');
    expect(r.instrucciones).toMatchObject({ categoria: 'cat-mascotas', cuentaId: 'nequi', tipo: 'gasto' });
  });

  it('la categoría pedida gana a la palabra que haría adivinar otra', () => {
    const r = leer('me gasté 40 mil en almuerzo pero ponlo en la categoría de transporte');
    expect(r.category).toBe('transporte');
    expect(r.description).toBe('Almuerzo');
  });

  it('reconoce las categorías de fábrica por su nombre y por cómo las llama la gente', () => {
    expect(leer('anota 20 mil de almuerzo en la categoría comida').category).toBe('comida');
    expect(leer('gasté 30 mil en boletas, ponlo en ocio').category).toBe('entretenimiento');
    expect(leer('gasté 60 mil en un curso, anótalo en estudios').category).toBe('educacion');
  });

  it('una categoría propia de varias palabras', () => {
    const r = leer('compré unas sábanas por 80 mil, guárdalo en cosas de la casa, lo pagué con Nequi');
    expect(r).toMatchObject({ category: 'cat-casa', cuentaId: 'nequi', description: 'Sábanas' });
  });

  it('la cuenta con «sácalo de», «que salga de», «pagado con» y «cuenta»', () => {
    expect(leer('anota 20 mil de almuerzo, sácalo de efectivo').cuentaId).toBe('efectivo');
    expect(leer('pagué 120 mil de la luz, ponlo en servicios y que salga de Bancolombia')).toMatchObject({
      cuentaId: 'bc',
      category: 'servicios',
      description: 'La luz',
    });
    expect(leer('gasté 30 mil en un regalo para mi mamá, categoría regalos, pagado con la tarjeta Nu')).toMatchObject({
      cuentaId: 'nu',
      category: 'cat-regalos',
      description: 'Regalo para mi mamá',
    });
    expect(leer('ayer me gasté 25 mil en uber, categoría transporte, cuenta Nequi')).toMatchObject({
      cuentaId: 'nequi',
      category: 'transporte',
      description: 'Uber',
    });
  });

  it('el tipo dicho explícitamente manda', () => {
    expect(leer('pon como ingreso 200 mil que me pagaron en Nequi')).toMatchObject({ kind: 'ingreso', cuentaId: 'nequi' });
    const gasto = leer('registra un gasto de 15 mil en transporte desde Nequi');
    expect(gasto).toMatchObject({ kind: 'gasto', amount: 15000, cuentaId: 'nequi' });
    expect(gasto.signals.kindSource).toBe('keyword');
  });

  it('una categoría pedida basta para saber que es un gasto', () => {
    const r = leer('50 mil de concentrado, anótalo en mascotas');
    expect(r.kind).toBe('gasto');
    expect(r.signals.kindSource).toBe('category-implied');
    expect(r.needsReview).toBe(false);
  });

  it('«no en salud» y «en vez de» descartan una categoría', () => {
    const r = leer('me gasté 50 mil en el veterinario y porfa anótalo en mascotas, no en salud');
    expect(r.category).toBe('cat-mascotas');
    expect(r.instrucciones?.vetadas).toEqual(['salud']);
    expect(r.suggestedCategories).not.toContain('salud');

    const sinPedirOtra = leer('gasté 50 mil en almuerzo, no lo pongas en comida');
    expect(sinPedirOtra.category).not.toBe('comida');

    expect(leer('compré un regalo de 60 mil y en vez de regalos ponlo en otros').category).toBe('otros');
  });

  it('«no, mejor en…» corrige la orden anterior', () => {
    const r = leer('gasté 45 mil en almuerzo, ponlo en comida, no, mejor en trabajo');
    expect(r.category).toBe('cat-trabajo');
    expect(r.instrucciones?.vetadas).toEqual(['comida']);
  });

  it('una descripción dictada se respeta palabra por palabra', () => {
    expect(leer('me gasté 50 mil, categoría mascotas, descripción concentrado para Luna')).toMatchObject({
      description: 'Concentrado para Luna',
      category: 'cat-mascotas',
    });
    expect(leer('me gasté 30 mil en pizza, ponle de nombre pizza con los amigos y ponlo en comida')).toMatchObject({
      description: 'Pizza con los amigos',
      category: 'comida',
    });
  });

  it('avisa cuando pide una categoría o una cuenta que no existe, sin guardar en silencio', () => {
    const sinCategoria = leer('gasté 80 mil en tiquetes, anótalo en la categoría viajes');
    expect(sinCategoria.instrucciones?.categoriaNoEncontrada).toBe('viajes');
    expect(sinCategoria.needsReview).toBe(true);
    expect(sinCategoria.description).toBe('Tiquetes');

    const sinCuenta = leer('gasté 20 mil en almuerzo, sácalo de Daviplata');
    expect(sinCuenta.instrucciones?.cuentaNoEncontrada).toBe('Daviplata');
    expect(sinCuenta.cuentaId).toBeNull();
    expect(sinCuenta.needsReview).toBe(true);
  });

  it('quita la cortesía y los verbos de la descripción', () => {
    expect(leer('gasté 9 mil en arepas, ponlo en comida gracias').description).toBe('Arepas');
    expect(leer('gasté 9 mil en arepas, que quede en comida porfa')).toMatchObject({
      description: 'Arepas',
      category: 'comida',
    });
    expect(leer('me gasté 10 mil y ponlo en Nequi y en la categoría comida').description).toBe('Comida');
  });

  it('no inventa órdenes en frases corrientes', () => {
    const casos = [
      'gasté 20 mil en comida',
      'pagué la cuenta del restaurante 80 mil',
      'le pagué 50 mil a Juan a nombre de su mamá',
      'me gasté 15 mil en la tienda y en la noche fui al cine',
      'me quedé en la casa y gasté 20 mil',
      'me gasté 25 mil en comida en vez de cocinar',
      'compré un celular por un millón con la tarjeta de crédito',
    ];
    for (const texto of casos) {
      const r = leer(texto);
      expect(r.instrucciones?.categoria, texto).toBeNull();
      expect(r.instrucciones?.vetadas, texto).toEqual([]);
      expect(r.instrucciones?.categoriaNoEncontrada, texto).toBeNull();
      expect(r.instrucciones?.cuentaNoEncontrada, texto).toBeNull();
    }
  });

  it('una cuenta que no existe solo se avisa si se dio la orden', () => {
    const r = parseTransaction('compré un celular por un millón con la tarjeta Nu a seis cuotas');
    expect(r.instrucciones?.cuentaNoEncontrada).toBeNull();
  });

  it('las órdenes no se tragan la cifra', () => {
    expect(leer('anótame 50 mil de gasolina como gasto en Bancolombia').amount).toBe(50000);
    expect(leer('ponle de nombre almuerzo 20 mil, en comida').amount).toBe(20000);
  });
});

describe('órdenes con varios movimientos', () => {
  it('«anótalos» y «sácalos» valen para todos', () => {
    const r = parseMultipleTransactions(
      'gasté 20 mil en pan y 10 mil en leche y anótalos en mercado y sácalos de Nequi',
      cuentas,
      categorias,
    );
    expect(r).toHaveLength(2);
    for (const mov of r) expect(mov).toMatchObject({ category: 'mercado', cuentaId: 'nequi' });
    expect(r.map((m) => m.description)).toEqual(['Pan', 'Leche']);
  });

  it('«todo en mercado» al final vale para todos', () => {
    const r = parseMultipleTransactions('gasté 20 mil en pan, 10 mil en leche, todo en mercado', cuentas, categorias);
    expect(r.map((m) => m.category)).toEqual(['mercado', 'mercado']);
  });

  it('una orden en singular suelta al final es del movimiento de antes', () => {
    const r = parseMultipleTransactions(
      'gasté 20 mil en almuerzo y 15 mil en concentrado y anótalo en mascotas',
      cuentas,
      categorias,
    );
    expect(r.map((m) => m.category)).toEqual(['comida', 'cat-mascotas']);
  });

  it('cada movimiento conserva su propia orden', () => {
    const r = parseMultipleTransactions(
      'anótame 50 mil de gasolina como gasto en Bancolombia y otros 20 mil de peaje en efectivo',
      cuentas,
      categorias,
    );
    expect(r.map((m) => m.cuentaId)).toEqual(['bc', 'efectivo']);
    expect(r[0].description).toBe('Gasolina');
  });
});

describe('órdenes sin verbo de orden', () => {
  it.each([
    'almuerzo 25 mil va en trabajo',
    'almuerzo 25 mil esto es de trabajo',
    'almuerzo 25 mil es para la categoría trabajo',
    'almuerzo 25 mil márcalo como trabajo',
    'almuerzo 25 mil échalo a trabajo',
    '25 mil almuerzo en trabajo',
  ])('«%s» queda en Trabajo con la descripción limpia', (texto) => {
    expect(leer(texto)).toMatchObject({ category: 'cat-trabajo', description: 'Almuerzo' });
  });

  it('«en <categoría>» al final cuenta si antes dijo qué compró', () => {
    expect(leer('fui a cine 30 mil en ocio')).toMatchObject({ category: 'entretenimiento', description: 'Fui a cine' });
    expect(leer('mercado 200 mil a cosas de la casa')).toMatchObject({ category: 'cat-casa', description: 'Mercado' });
  });

  it('pero «gasté 15 mil en comida» sigue siendo una frase normal, sin orden', () => {
    const r = leer('gasté 15 mil en comida');
    expect(r).toMatchObject({ category: 'comida', description: 'Comida' });
    expect(r.instrucciones?.categoria).toBeNull();
  });

  it('«en casa» o «en el trabajo» son lugares, no órdenes', () => {
    expect(leer('cena 40 mil en casa').instrucciones?.categoria).toBeNull();
    expect(leer('almuerzo 25 mil en el trabajo').instrucciones?.categoria).toBeNull();
  });

  it('«no es comida, es transporte» y «transporte, no comida»', () => {
    expect(leer('40 mil de uber no es comida es transporte')).toMatchObject({ category: 'transporte', description: 'Uber' });
    expect(leer('40 mil de uber, transporte no comida')).toMatchObject({ category: 'transporte', description: 'Uber' });
  });

  it('«con plata de Nequi» nombra la cuenta', () => {
    expect(leer('almuerzo 25 mil con plata de nequi')).toMatchObject({ cuentaId: 'nequi', description: 'Almuerzo' });
  });

  it('«márcalo como ingreso» y «de descripción pon…»', () => {
    expect(leer('me devolvieron 50 mil márcalo como ingreso')).toMatchObject({ kind: 'ingreso', description: 'Me devolvieron' });
    expect(leer('80 mil y de descripción pon cumple mamá').description).toBe('Cumple mamá');
  });

  it('«el constructor» es una palabra más, no una propiedad de JavaScript', () => {
    expect(leer('el constructor 200 mil').description).toBe('El constructor');
    expect(leer('le pagué al constructor 200 mil ponlo en casa').category).toBe('hogar');
  });
});

describe('órdenes para un movimiento en particular', () => {
  const varios = (texto: string) => parseMultipleTransactions(texto, cuentas, categorias);

  it('«el primero en trabajo y el segundo en transporte»', () => {
    const r = varios('almuerzo 25 mil y taxi 12 mil, el primero en trabajo y el segundo en transporte');
    expect(r.map((t) => [t.description, t.category])).toEqual([
      ['Almuerzo', 'cat-trabajo'],
      ['Taxi', 'transporte'],
    ]);
  });

  it('«el último sácalo de Nequi» solo toca el último', () => {
    const r = varios('almuerzo 25 mil y taxi 12 mil y mercado 80 mil, el último sácalo de nequi');
    expect(r.map((t) => t.cuentaId)).toEqual([null, null, 'nequi']);
  });

  it('lo dirigido le gana a un «todo en…»', () => {
    const r = varios('almuerzo 25 mil y taxi 12 mil todo en trabajo, el segundo en transporte');
    expect(r.map((t) => t.category)).toEqual(['cat-trabajo', 'transporte']);
  });

  it('«los dos en trabajo» vale para los dos', () => {
    const r = varios('almuerzo 25 mil y taxi 12 mil los dos en trabajo');
    expect(r.map((t) => [t.description, t.category])).toEqual([
      ['Almuerzo', 'cat-trabajo'],
      ['Taxi', 'cat-trabajo'],
    ]);
  });

  it('una línea suelta pegada al final también es una orden', () => {
    const r = varios('almuerzo 25 mil\ntaxi 12 mil\ntodo de nequi');
    expect(r.map((t) => t.cuentaId)).toEqual(['nequi', 'nequi']);
  });

  it('«la segunda vez fue 40 mil» no es una orden', () => {
    expect(leer('la segunda vez fue 40 mil').instrucciones?.dirigidas).toEqual([]);
  });
});

describe('resumirInstrucciones en una lista de varios', () => {
  it('dice dónde quedó lo que no se pudo cumplir', () => {
    const lineas = resumirInstrucciones(
      { ...instruccionesVacias(), categoriaNoEncontrada: 'viajes', cuentaNoEncontrada: 'Daviplata' },
      { kind: 'gasto', category: 'otros', cuentaId: null, description: 'Tiquetes' },
      () => 'Otros',
      () => null,
      'lista',
    );
    expect(lineas.map((l) => l.texto)).toEqual([
      'No tienes una categoría «viajes»: quedó en Otros.',
      'No encontré la cuenta «Daviplata»: no se moverá ningún saldo.',
    ]);
  });
});

describe('pausasDeTokens', () => {
  it('marca la pausa en el último token de cada pieza', () => {
    expect(pausasDeTokens('gasté 20mil, ponlo en comida.')).toEqual([false, false, true, false, false, true]);
  });
});
