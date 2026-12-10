import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { consultarModeloIA } from './consultaIA.ts';
import { MODELOS_GROQ_ASESOR } from './proveedoresIA.ts';

/** Un proveedor que nunca contesta: solo se rinde cuando lo cancelan. */
const nuncaContesta = vi.fn((_url: string, init?: RequestInit) =>
  new Promise<Response>((_resolver, rechazar) => {
    init?.signal?.addEventListener('abort', () => rechazar(new Error('cancelada')));
  }));

describe('consultarModeloIA — tope total de la cadena de respaldos', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    nuncaContesta.mockClear();
    vi.stubGlobal('fetch', nuncaContesta);
    for (const llave of ['GROQ_API_KEY', 'XAI_API_KEY', 'DEEPSEEK_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY']) {
      vi.stubEnv(llave, 'llave-de-prueba');
    }
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('se rinde al llegar al tope en vez de recorrer todos los proveedores', async () => {
    const inicio = Date.now();
    let fin = 0;
    const consulta = consultarModeloIA({ systemPrompt: 's', userPrompt: 'u', timeoutMs: 12_000, limiteTotalMs: 30_000 })
      .finally(() => { fin = Date.now(); });
    await vi.advanceTimersByTimeAsync(120_000);
    const resultado = await consulta;

    expect(resultado.texto).toBe('');
    expect(fin - inicio).toBeLessThanOrEqual(30_000);
    // 12 s + 12 s + los 6 s que quedan: tres intentos, y ninguno más allá del tope.
    expect(nuncaContesta).toHaveBeenCalledTimes(Math.min(3, MODELOS_GROQ_ASESOR.length));
    expect(resultado.fallos.some((fallo) => fallo.includes('Se acabó el tiempo'))).toBe(true);
  });

  it('el último intento solo recibe el tiempo que queda, no su límite completo', async () => {
    const inicio = Date.now();
    let fin = 0;
    const consulta = consultarModeloIA({ systemPrompt: 's', userPrompt: 'u', timeoutMs: 12_000, limiteTotalMs: 15_000 })
      .finally(() => { fin = Date.now(); });
    await vi.advanceTimersByTimeAsync(60_000);
    await consulta;
    // 12 s del primero y 3 s del segundo: termina a los 15 s, no a los 24.
    expect(fin - inicio).toBe(15_000);
  });
});
