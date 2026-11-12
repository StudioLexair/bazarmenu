// Enlaces de contacto: validación conservadora, sin ejecutar URL arbitrarias.
export function contactPhoneHref(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!/^\+?[\d ().-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, '');
  if (digits.length < 5 || digits.length > 15) return null;
  return `tel:${value.startsWith('+') ? '+' : ''}${digits}`;
}

export function contactEmailHref(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (value.length > 254 || /[\r\n\s]/.test(value)) return null;
  const parts = value.split('@');
  if (parts.length !== 2) return null;
  const [local, domain] = parts;
  if (local.length > 64 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  if (!/^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(domain)) return null;
  return `mailto:${encodeURIComponent(local)}@${domain}`;
}

/** No se solicita un mapa hasta que el visitante pulse el enlace externo. */
export function contactMapHref(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const address = raw.trim();
  if (!address || address.length > 200 || /[\u0000-\u001f\u007f]/.test(address)) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}
