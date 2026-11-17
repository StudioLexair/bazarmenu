/**
 * Auth Utils - hashing y verificación de contraseña (cliente)
 * ------------------------------------------------------------
 * Formato actual: "pbkdf2-sha256$<iteraciones>$<sal hex>$<hash hex>"
 *
 * Por qué PBKDF2 y no SHA-256 a secas (S-04 de la auditoría):
 *  - SHA-256 sin sal deja que dos usuarios con la misma clave compartan hash
 *    y permite tablas precalculadas. Con sal, cada hash es único.
 *  - SHA-256 es rápido a propósito; PBKDF2 repite miles de veces el trabajo
 *    para que probar claves en masa sea caro.
 *
 * Límite honesto: esto sigue siendo cliente. Quien tenga acceso al
 * localStorage puede intentar fuerza bruta offline. Lo que sí evita es el
 * almacenamiento en claro y los hashes reutilizables.
 *
 * Compatibilidad: los formatos "sha256:<hex>" y texto plano antiguos siguen
 * verificando, y LoginPage los reescribe en formato actual tras un inicio de
 * sesión correcto (ver necesitaMigrar).
 */
const PBKDF2_ITERACIONES = 310000;
const PBKDF2_PREFIJO = 'pbkdf2-sha256';

window.AuthUtils = {
  /** Iteraciones usadas al crear hashes nuevos. */
  iteraciones: PBKDF2_ITERACIONES,

  /**
   * Web Crypto solo existe en contexto seguro (HTTPS o localhost). Si falta,
   * lanzamos un error con nombre propio para que la pantalla de login pueda
   * explicar el problema en vez de fallar en silencio.
   */
  _subtle() {
    const subtle = globalThis.crypto && globalThis.crypto.subtle;
    if (!subtle) {
      const e = new Error('CONTEXTO_INSEGURO');
      e.code = 'CONTEXTO_INSEGURO';
      throw e;
    }
    return subtle;
  },

  _aHex(bytes) {
    return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
  },

  _desdeHex(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  },

  async sha256Hex(text) {
    const enc = new TextEncoder().encode(text);
    return this._aHex(await this._subtle().digest('SHA-256', enc));
  },

  async _pbkdf2(password, saltBytes, iteraciones) {
    const subtle = this._subtle();
    const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations: iteraciones },
      base,
      256
    );
    return this._aHex(bits);
  },

  /** Comparación en tiempo constante para no filtrar posiciones por tiempo. */
  _iguales(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  },

  async hashPassword(password) {
    this._subtle(); // primero comprobamos el contexto: sin él no hay sal ni hash
    const sal = globalThis.crypto.getRandomValues(new Uint8Array(16));
    const hex = await this._pbkdf2(password, sal, PBKDF2_ITERACIONES);
    return `${PBKDF2_PREFIJO}$${PBKDF2_ITERACIONES}$${this._aHex(sal)}$${hex}`;
  },

  /** True si el valor guardado usa un formato antiguo y conviene reescribirlo. */
  necesitaMigrar(stored) {
    return !(typeof stored === 'string' && stored.startsWith(`${PBKDF2_PREFIJO}$`));
  },

  async verifyPassword(password, stored) {
    if (!stored || typeof stored !== 'string') return false;

    if (stored.startsWith(`${PBKDF2_PREFIJO}$`)) {
      const partes = stored.split('$');
      if (partes.length !== 4) return false;
      const iteraciones = parseInt(partes[1], 10);
      if (!Number.isInteger(iteraciones) || iteraciones < 1) return false;
      const hex = await this._pbkdf2(password, this._desdeHex(partes[2]), iteraciones);
      return this._iguales(hex, partes[3]);
    }

    // Hash SHA-256 antiguo (sin sal): se verifica solo para poder migrarlo.
    if (stored.startsWith('sha256:')) {
      const hex = await this.sha256Hex(password);
      return this._iguales(stored, `sha256:${hex}`);
    }

    // Texto plano antiguo: igual que lo anterior, solo para migrar.
    return this._iguales(stored, password);
  }
};
