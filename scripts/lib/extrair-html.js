// Caderno HTML exportado pela extensão TEC -> lista de questões (spec §6.1).
// Sem DOM: recorta pelos marcadores fixos do renderer (src/render/html.js da extensão),
// sem depender de divs balanceadas (o HTML do TEC tem <p> sem fechar).
import { htmlParaTexto, contarImagens } from "./html-texto.js";

const INICIO_QUESTAO = '<div class="questao">';
const INICIO_ALTERNATIVAS = '<ul class="questao-enunciado-alternativas">';
const INICIO_COMENTARIO = '<div class="ec-comentario">';
const CLASSE_TEXTO = 'class="questao-enunciado-texto';
const CLASSE_ALT_TEXTO = 'class="questao-enunciado-alternativa-texto';
const INICIO_ALTERNATIVA = /<li(?: class="(correcao|erro)")?>\s*<label class="questao-enunciado-alternativa\b/g;
const TAG_GABARITO = /<span class="ec-tag-[^"]*">[\s\S]*?<\/span>/g;
const LETRAS_CERTO_ERRADO = new Set(["C", "E"]);

/** Conteúdo após o `>` da tag que contém `marcador`, a partir de `desde`; null se não houver. */
function conteudoApos(texto, marcador, desde = 0) {
  const i = texto.indexOf(marcador, desde);
  if (i < 0) return null;
  const fim = texto.indexOf(">", i);
  return fim < 0 ? null : texto.slice(fim + 1);
}

function recortarQuestoes(html) {
  const blocos = [];
  let i = html.indexOf(INICIO_QUESTAO);
  while (i >= 0) {
    const proximo = html.indexOf(INICIO_QUESTAO, i + INICIO_QUESTAO.length);
    const fimBody = html.indexOf("</body>", i);
    const fim = proximo >= 0 ? proximo : fimBody >= 0 ? fimBody : html.length;
    blocos.push(html.slice(i, fim));
    i = proximo;
  }
  return blocos;
}

function lerCabecalho(bloco) {
  const cab = bloco.match(/class="ec-questao-cabecalho">([\s\S]*?)<\/div>/)?.[1] ?? "";
  const numero = cab.match(/Q(\d+)/)?.[1];
  const href = cab.match(/<a class="ec-questao-link" href="([^"]*)"/)?.[1] ?? null;
  const id = href?.match(/\/questoes\/(\d+)/)?.[1] ?? null;
  const partes = cab
    .replace(/<span class="ec-questao-numero">[\s\S]*?<\/span>/, "")
    .replace(/<a class="ec-questao-link"[\s\S]*?<\/a>/, "")
    .split("•")
    .map((p) => htmlParaTexto(p))
    .filter(Boolean);
  return {
    id,
    numero: numero ? Number(numero) : null,
    link: id ? htmlParaTexto(href) : null,
    disciplina: partes[0] ?? null,
    assunto: partes[1] ?? null,
  };
}

function lerEnunciadoHtml(bloco) {
  const fim = bloco.indexOf(INICIO_ALTERNATIVAS);
  const conteudo = conteudoApos(fim >= 0 ? bloco.slice(0, fim) : bloco, CLASSE_TEXTO) ?? "";
  return conteudo.replace(/\s*<\/div>\s*$/, "");
}

function lerAlternativa(trecho, classe) {
  const letra = trecho.match(/class="questao-enunciado-alternativa-opcao"><label>([^<]*)<\/label>/)?.[1].trim() ?? "";
  const depoisDoTexto = conteudoApos(trecho, CLASSE_ALT_TEXTO) ?? "";
  const fimLabel = depoisDoTexto.lastIndexOf("</label>");
  const textoHtml = (fimLabel >= 0 ? depoisDoTexto.slice(0, fimLabel) : depoisDoTexto)
    .replace(TAG_GABARITO, "")
    .replace(/\s*<\/div>\s*$/, "");
  return { letra, textoHtml, correta: classe === "correcao", erro: classe === "erro" };
}

function lerAlternativas(bloco) {
  const inicio = bloco.indexOf(INICIO_ALTERNATIVAS);
  if (inicio < 0) return [];
  const fimComentario = bloco.indexOf(INICIO_COMENTARIO, inicio);
  const regiao = bloco.slice(inicio, fimComentario >= 0 ? fimComentario : bloco.length);
  const inicios = [...regiao.matchAll(INICIO_ALTERNATIVA)];
  return inicios.map((m, k) => {
    const fim = k + 1 < inicios.length ? inicios[k + 1].index : regiao.length;
    return lerAlternativa(regiao.slice(m.index, fim), m[1]);
  });
}

function lerComentario(bloco) {
  const inicio = bloco.indexOf(INICIO_COMENTARIO);
  if (inicio < 0) return null;
  const fimArtigo = bloco.lastIndexOf("</article>");
  const trecho = bloco.slice(inicio, fimArtigo > inicio ? fimArtigo : bloco.length);
  const conteudo = (conteudoApos(trecho, CLASSE_TEXTO) ?? "").replace(/(\s*<\/div>){1,2}\s*$/, "");
  return htmlParaTexto(conteudo) || null;
}

function tipoPorLetras(letras) {
  const ehCertoErrado = letras.length > 0 && letras.every((l) => LETRAS_CERTO_ERRADO.has(l));
  return ehCertoErrado ? "certo_errado" : "multipla";
}

function extrairQuestao(bloco) {
  const cabecalho = lerCabecalho(bloco);
  const enunciadoHtml = lerEnunciadoHtml(bloco);
  const alts = lerAlternativas(bloco);
  const gabarito = alts.find((a) => a.correta)?.letra ?? null;
  const armadilha = alts.find((a) => a.erro)?.letra ?? null;
  const imagensOmitidas = alts.reduce((n, a) => n + contarImagens(a.textoHtml), contarImagens(enunciadoHtml));
  const avisos = [
    gabarito === null ? "sem gabarito" : null,
    imagensOmitidas > 0 ? "imagem no enunciado" : null,
    cabecalho.disciplina === null ? "sem disciplina" : null,
  ].filter(Boolean);
  return {
    ...cabecalho,
    tipo: tipoPorLetras(alts.map((a) => a.letra)),
    enunciado: htmlParaTexto(enunciadoHtml),
    alternativas: alts.map((a) => ({ letra: a.letra, texto: htmlParaTexto(a.textoHtml), correta: a.correta })),
    gabarito,
    armadilha,
    comentario: lerComentario(bloco),
    imagensOmitidas,
    avisos,
  };
}

/**
 * @param {string} html caderno exportado pela extensão TEC
 * @returns {object[]} questões no formato da spec §6.1
 */
export function extrairHtml(html) {
  const blocos = recortarQuestoes(String(html ?? ""));
  if (blocos.length === 0) {
    throw new Error("formato não reconhecido: não é um caderno exportado pela extensão TEC");
  }
  return blocos.map(extrairQuestao);
}
