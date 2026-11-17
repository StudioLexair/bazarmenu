/**
 * Escapado de HTML (S-02 de la auditoría)
 * ---------------------------------------
 * Por qué existe: la app construye pantallas con plantillas de texto e
 * innerHTML. Un nombre de producto como <img src=x onerror=...> se ejecutaba
 * al mostrarse. Todo dato que escribe una persona debe pasar por esc() antes
 * de entrar en una plantilla.
 *
 *   esc(v)   → texto y valores de atributo entre comillas dobles.
 *   escJs(v) → valor para un argumento dentro de onclick="...". Produce un
 *              literal de cadena JavaScript ya escapado para el atributo.
 *
 * Regla: un dato que no pasa por esc() es un fallo de seguridad, no de estilo.
 */
function esc(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function escJs(valor) {
  // JSON escapa comillas y barras; el \u003c evita cerrar una etiqueta <script>.
  const literal = JSON.stringify(String(valor ?? '')).replace(/</g, '\\u003c');
  return esc(literal);
}
