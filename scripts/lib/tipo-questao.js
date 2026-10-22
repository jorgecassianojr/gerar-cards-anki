// Tipo da questão a partir das alternativas, compartilhado pelos extratores (HTML e Markdown).
const TEXTO_CERTO_ERRADO = { C: "certo", E: "errado" };

export function normalizar(texto) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\.$/, "").toLowerCase();
}

// Certo/errado só quando as letras são C/E E os textos são "Certo"/"Errado": uma múltipla
// escolha pode exibir apenas as alternativas C e E.
export function tipoPorAlternativas(alternativas) {
  const ehCertoErrado = alternativas.length > 0 &&
    alternativas.every((a) => TEXTO_CERTO_ERRADO[a.letra] === normalizar(a.texto));
  return ehCertoErrado ? "certo_errado" : "multipla";
}
