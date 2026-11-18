// Caderno Markdown exportado pela extensão TEC -> lista de questões (mesmo formato de extrair-html.js).
// Formato fixo do renderer (src/render/markdown.js da extensão): `## Questão n`, frase de
// cabeçalho, seções `### Enunciado|Alternativas|Comentário do professor`.
import { tipoPorAlternativas } from "./tipo-questao.js";

const TITULO_QUESTAO = /^## Questão (\d+)(?: — (.*))?$/;
const TITULO_SECAO = /^### (Enunciado|Alternativas|Comentário do professor)\b.*$/;
const LINK_QUESTAO = /\[#(\d+)\]\(([^)\s]*)\)/;
// schema_version 2 da extensão: ficha de dados em lista no lugar da frase de cabeçalho.
const FICHA_ID = /^- id_questao: (\d+)\s*$/m;
const FICHA_LINK = /^- link: (\S+)\s*$/m;
const GABARITO_FRASE = /tem gabarito \*\*([A-Z])\*\*/;
const ITEM_ALTERNATIVA = /^- \*\*([A-Z])\)\*\*\s?(.*)$/;
// Depois da tag pode vir a etiqueta da resposta do aluno: " — sua resposta — errou".
const TAG_GABARITO = /\s*\(gabarito (correto ✓|incorreto ✗)\)(?: — .*)?\s*$/;
const MARCADOR_IMAGEM = /\[imagem(?:[^\]\\]|\\.)*\](?:\([^)]*\))?/g;
const SEPARADOR_TABELA = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const LINHA_TABELA = /^\s*\|.*\|\s*$/;
const PLACEHOLDERS = new Set(["_(sem enunciado)_", "_(comentário vazio)_"]);

function recortarQuestoes(md) {
  const blocos = [];
  let atual = null;
  for (const linha of md.split(/\r\n|\r|\n/)) {
    const ehTitulo = linha.startsWith("## ");
    if (ehTitulo && TITULO_QUESTAO.test(linha)) {
      atual = [linha];
      blocos.push(atual);
    } else if (ehTitulo) {
      atual = null;
    } else if (atual) {
      atual.push(linha);
    }
  }
  return blocos;
}

/** Separa o bloco em { cabecalho, enunciado, alternativas, comentario } (listas de linhas). */
function recortarSecoes(linhas) {
  const secoes = { cabecalho: [], Enunciado: [], Alternativas: [], "Comentário do professor": [] };
  let destino = secoes.cabecalho;
  for (const linha of linhas.slice(1)) {
    const titulo = linha.match(TITULO_SECAO);
    if (titulo) destino = secoes[titulo[1]];
    else destino.push(linha);
  }
  return secoes;
}

function linhaDeTabela(linha) {
  const celulas = linha.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/);
  return celulas.map((c) => c.replace(/\\\|/g, "|").trim()).join("\t");
}

function converterTabelas(linhas) {
  return linhas
    .filter((l) => !(l.includes("|") && SEPARADOR_TABELA.test(l)))
    .map((l) => (LINHA_TABELA.test(l) ? linhaDeTabela(l) : l));
}

function converterEnfase(texto) {
  return texto
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, "<b>$1</b>")
    .replace(/(?<![\w*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])/g, "<i>$1</i>")
    .replace(/(?<!\w)_(?=\S)([^_\n]+?)(?<=\S)_(?!\w)/g, "<i>$1</i>");
}

/** Markdown da extensão -> texto simples, mantendo apenas <b>/<i> e tabelas com TAB. */
function mdParaTexto(linhas) {
  // `> ⚠ …` é aviso da extensão e sai; as demais citações (artigos de lei) ficam, sem o `>`.
  const semAvisos = linhas.filter((l) => !/^>\s*⚠/.test(l)).map((l) => l.replace(/^>\s?/, ""));
  const texto = converterTabelas(semAvisos).join("\n").replace(MARCADOR_IMAGEM, "[imagem]");
  return converterEnfase(texto)
    .split("\n")
    .map((l) => (l.includes("\t") ? l.trim() : l.replace(/[  ]+/g, " ").trim()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function textoOuVazio(linhas) {
  const texto = mdParaTexto(linhas);
  return PLACEHOLDERS.has(texto) ? "" : texto;
}

function contarImagens(linhas) {
  return (linhas.filter((l) => !l.startsWith(">")).join("\n").match(MARCADOR_IMAGEM) ?? []).length;
}

function lerCabecalho(titulo, linhasCabecalho) {
  const [, numero, tema] = titulo.match(TITULO_QUESTAO);
  const frase = linhasCabecalho.join("\n");
  const link = frase.match(LINK_QUESTAO);
  const [disciplina, assunto] = tema ? tema.split(" › ").map((p) => p.trim()) : [];
  return {
    id: link?.[1] ?? frase.match(FICHA_ID)?.[1] ?? null,
    numero: Number(numero),
    link: link?.[2] ?? frase.match(FICHA_LINK)?.[1] ?? null,
    disciplina: disciplina || null,
    assunto: assunto || null,
    gabaritoFrase: frase.match(GABARITO_FRASE)?.[1] ?? null,
  };
}

/** Itens `- **L)** texto (gabarito …)`; linhas seguintes que não abrem item são continuação. */
function lerAlternativas(linhas) {
  const itens = [];
  for (const linha of linhas) {
    if (linha.startsWith(">")) continue;
    const item = linha.match(ITEM_ALTERNATIVA);
    if (item) itens.push({ letra: item[1], linhas: [item[2]] });
    else if (itens.length > 0 && !linha.startsWith("- ")) itens.at(-1).linhas.push(linha);
  }
  return itens.map(({ letra, linhas: corpo }) => {
    const texto = corpo.join("\n").trimEnd();
    const tag = texto.match(TAG_GABARITO)?.[1] ?? null;
    return { letra, linhas: texto.replace(TAG_GABARITO, "").split("\n"), correta: tag === "correto ✓", erro: tag === "incorreto ✗" };
  });
}

function extrairQuestao(bloco) {
  const secoes = recortarSecoes(bloco);
  const { gabaritoFrase, ...cabecalho } = lerCabecalho(bloco[0], secoes.cabecalho);
  const alts = lerAlternativas(secoes.Alternativas);
  const gabarito = alts.find((a) => a.correta)?.letra ?? gabaritoFrase;
  const armadilha = alts.find((a) => a.erro)?.letra ?? null;
  const imagensOmitidas = alts.reduce((n, a) => n + contarImagens(a.linhas), contarImagens(secoes.Enunciado));
  const avisos = [
    gabarito === null ? "sem gabarito" : null,
    imagensOmitidas > 0 ? "imagem no enunciado" : null,
    cabecalho.disciplina === null ? "sem disciplina" : null,
  ].filter(Boolean);
  const alternativas = alts.map((a) => ({ letra: a.letra, texto: mdParaTexto(a.linhas), correta: a.correta }));
  return {
    ...cabecalho,
    tipo: tipoPorAlternativas(alternativas),
    enunciado: textoOuVazio(secoes.Enunciado),
    alternativas,
    gabarito,
    armadilha,
    comentario: textoOuVazio(secoes["Comentário do professor"]) || null,
    imagensOmitidas,
    avisos,
  };
}

/**
 * @param {string} md caderno exportado pela extensão TEC
 * @returns {object[]} questões no formato da spec §6.1
 */
export function extrairMarkdown(md) {
  const blocos = recortarQuestoes(String(md ?? ""));
  if (blocos.length === 0) {
    throw new Error("formato não reconhecido: não é um caderno exportado pela extensão TEC");
  }
  return blocos.map(extrairQuestao);
}
