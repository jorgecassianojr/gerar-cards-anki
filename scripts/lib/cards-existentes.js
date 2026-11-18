import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { htmlParaTexto } from "./html-texto.js";

// Acima disso (palavras em comum / palavras no total) duas perguntas são a mesma com outras palavras.
const LIMIAR_PARECIDAS = 0.8;

// htmlParaTexto já tira as tags (menos <b>/<i>) antes de decodificar as entidades; tirar
// "<…>" depois apagaria o "<" e o ">" que vieram de &lt; e &gt; (C4&lt;&gt;"D" virava C4"D").
export const textoPlano = (valor) =>
  htmlParaTexto(String(valor ?? "").replace(/<br\s*\/?>/gi, " "))
    .replace(/<\/?[bi]>/g, "")
    .replace(/\s+/g, " ")
    .trim();

const normalizar = (s) =>
  textoPlano(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function parecidas(a, b) {
  const [na, nb] = [normalizar(a), normalizar(b)];
  if (na === "" || nb === "") return false;
  if (na === nb) return true;
  const [pa, pb] = [new Set(na.split(" ")), new Set(nb.split(" "))];
  const comuns = [...pa].filter((p) => pb.has(p)).length;
  return comuns / (pa.size + pb.size - comuns) >= LIMIAR_PARECIDAS;
}

// Junta listas de cards sem repetir a mesma pergunta; fica a primeira origem.
export function juntarCards(...listas) {
  const vistas = new Set();
  return listas.flat().filter((c) => {
    const chave = normalizar(c.pergunta);
    if (chave === "") return true;
    if (vistas.has(chave)) return false;
    vistas.add(chave);
    return true;
  });
}

const cardsDoArquivo = (arquivo, origem) =>
  JSON.parse(readFileSync(arquivo, "utf8")).questoes
    .filter((q) => (q?.id ?? null) !== null)
    .map((q) => [String(q.id), (q.cards ?? []).filter(Boolean).map((c) => ({
      origem,
      pergunta: textoPlano(c.pergunta),
      resposta: textoPlano(c.resposta),
      explicacao: textoPlano(c.explicacao),
    }))]);

// Cards já gerados em outros cadernos de trabalho/ (podem ainda não ter sido importados no Anki).
export function lerHistorico(dirRaiz, nomeAtual) {
  const porId = new Map();
  const ilegiveis = [];
  if (!existsSync(dirRaiz)) return { porId, ilegiveis };
  const cadernos = readdirSync(dirRaiz)
    .filter((nome) => nome !== nomeAtual && existsSync(path.join(dirRaiz, nome, "lotes")) && statSync(path.join(dirRaiz, nome)).isDirectory())
    .sort();
  for (const nome of cadernos) {
    const dirLotes = path.join(dirRaiz, nome, "lotes");
    for (const arquivo of readdirSync(dirLotes).filter((f) => /^lote-\d+\.cards\.json$/.test(f)).sort()) {
      const caminho = path.join(dirLotes, arquivo);
      try {
        for (const [id, cards] of cardsDoArquivo(caminho, `caderno ${nome}`)) {
          porId.set(id, [...(porId.get(id) ?? []), ...cards]);
        }
      } catch {
        ilegiveis.push(caminho);
      }
    }
  }
  return { porId, ilegiveis };
}
