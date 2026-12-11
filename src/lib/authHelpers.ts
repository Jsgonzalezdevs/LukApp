/**
 * Normalizar y validar un correo. Lo usa loginValidation.ts, que la app
 * Android cita como origen de sus reglas (dominio/Contrasena.kt).
 */

export function normalizeEmail(email: string | undefined | null): string {
  return (email?.trim() ?? '').toLowerCase();
}

export function isValidEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const normalized = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}
