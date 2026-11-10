// Validación del registro de colaboradores y embajadores. Funciones puras (sin React) para poder probarlas.

export const CUBA_PREFIX = '+53';
export const PASSWORD_MIN = 8;

/** Deja 8 dígitos de un móvil cubano. Acepta «5 267 8747», «+53 52678747» o «0053 52678747». */
export function mobileDigits(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('0053')) d = d.slice(4);
  else if (d.startsWith('53') && d.length >= 10) d = d.slice(2);
  return d.slice(0, 8);
}

/** Móvil cubano: 8 dígitos que empiezan por 5. */
export function isCubanMobile(digits: string): boolean {
  return /^5\d{7}$/.test(digits);
}

/** Contraseña: mínimo 8 caracteres con al menos una letra y un número. */
export function passwordProblem(p: string): string | null {
  if (p.length < PASSWORD_MIN) return `Usa al menos ${PASSWORD_MIN} caracteres.`;
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'Combina letras y números.';
  return null;
}

export type MatchState = 'empty' | 'match' | 'mismatch';
export function passwordMatch(password: string, confirm: string): MatchState {
  if (!confirm) return 'empty';
  return password === confirm ? 'match' : 'mismatch';
}

export interface SignupInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirm: string;
  terms: boolean;
}

export type SignupField = 'name' | 'email' | 'phone' | 'password' | 'confirm' | 'terms';
export type SignupErrors = Partial<Record<SignupField, string>>;

export function validateSignup(i: SignupInput): SignupErrors {
  const e: SignupErrors = {};
  if (i.name.trim().length < 3) e.name = 'Escribe tu nombre completo.';
  if (!/^\S+@\S+\.\S+$/.test(i.email.trim())) e.email = 'Escribe un correo válido.';
  if (!isCubanMobile(mobileDigits(i.phone))) e.phone = 'Son 8 dígitos y empiezan por 5.';
  const pw = passwordProblem(i.password);
  if (pw) e.password = pw;
  if (passwordMatch(i.password, i.confirm) !== 'match') e.confirm = 'Las contraseñas no coinciden.';
  if (!i.terms) e.terms = 'Acepta las condiciones para crear la cuenta.';
  return e;
}

export function canSubmitSignup(i: SignupInput): boolean {
  return Object.keys(validateSignup(i)).length === 0;
}
