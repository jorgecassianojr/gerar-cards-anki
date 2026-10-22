const BARALHOS_GENERICOS = ["padrao", "default"];

function semAcento(texto) {
  return String(texto ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

const ehGenerico = (nome) => BARALHOS_GENERICOS.includes(semAcento(nome));

function baralhoPorNome(nome, baralhos) {
  const alvo = semAcento(nome);
  if (!alvo || ehGenerico(alvo)) return "";
  return baralhos.find((b) => semAcento(b) === alvo) ?? "";
}

function sugestaoValida(sugerido, baralhos) {
  if (typeof sugerido !== "string" || ehGenerico(sugerido)) return "";
  return baralhos.includes(sugerido) ? sugerido : "";
}

/**
 * Escolhe o baralho: 1) nome igual à disciplina (sem acento/caixa); 2) prefixo
 * antes de " - "; 3) sugestão exata do modelo; 4) a própria disciplina;
 * 5) sem disciplina, a sugestão válida ou "". Nunca devolve Padrão/Default.
 */
export function escolherBaralho(disciplina, sugerido, baralhos) {
  const lista = baralhos ?? [];
  const nome = String(disciplina ?? "").trim();
  const valida = nome && !ehGenerico(nome) ? nome : "";
  const sugestao = sugestaoValida(sugerido, lista);
  if (!valida) return sugestao;
  const prefixo = valida.includes(" - ") ? valida.split(" - ")[0] : "";
  return baralhoPorNome(valida, lista) || baralhoPorNome(prefixo, lista) || sugestao || valida;
}
