const MAX_ETIQUETA = 80;

/**
 * `Matéria::Assunto` do TEC, com espaços trocados por `_` (etiqueta do Anki não
 * aceita espaço). Acima de 80 caracteres saem os trechos entre parênteses do
 * assunto do TEC.
 */
export function etiquetaAssunto(materia, assunto) {
  const montar = (ajustar) => [materia, assunto]
    .map((t) => ajustar(String(t ?? "")).trim().replace(/\s+/g, "_"))
    .filter(Boolean)
    .join("::");
  const etiqueta = montar((t) => t);
  return etiqueta.length > MAX_ETIQUETA ? montar((t) => t.replace(/\s*\([^()]*\)/g, "")) : etiqueta;
}
