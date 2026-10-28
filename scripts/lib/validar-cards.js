import { TAGS_PERMITIDAS, MARCAS } from "./marcacao.js";
import { parecidas } from "./cards-existentes.js";

// Frases que fazem a pergunta depender do enunciado da questão original.
export const FRASES_DE_REFERENCIA = ["a questão", "a alternativa", "o item acima", "como vimos", "desta questão"];

const escaparRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Frase inteira: "uma questão" e "pena alternativa" não contam.
const REGEX_REFERENCIA = FRASES_DE_REFERENCIA.map((frase) => [
  frase,
  new RegExp(`(?<![\\p{L}\\p{N}])${escaparRegex(frase)}(?![\\p{L}\\p{N}])`, "iu"),
]);
const normalizarEspacos = (s) => s.replace(/[\s ]+/g, " ");

const TIPOS = ["certo_errado", "aberta"];
const CAMPOS = ["pergunta", "resposta", "explicacao"];
const MIN_CARDS = 2;
const MAX_CARDS = 4;

const TAGS_OK = new Set([...TAGS_PERMITIDAS, ...Object.keys(MARCAS), "br"]);
const TAGS_COM_PAR = [...TAGS_OK].filter((t) => t !== "br");
const ABERTURA_SIMPLES = /^<([a-z]+)(?: ?\/)?>$/i;
const QUALQUER_TAG = /<\/?[a-z][^>]*>?/gi;
const MARCAS_MARKDOWN = [/\*\*/, /^#{2,}/m, /\[[^\]]*\]\([^)]*\)/, /\b(?:style|class)\s*=/i];

const semTags = (s) => s.replace(QUALQUER_TAG, "");
const ehTexto = (v) => typeof v === "string";
const vazio = (v) => !ehTexto(v) || v.trim() === "";
const semAcento = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const ehPadrao = (b) => ["padrao", "default"].includes(semAcento(b.trim()));
const chaveQuestao = (q) => (q?.id ?? null) !== null ? String(q.id) : `n:${q?.numero}`;
const idQuestao = (q) => ((q?.id ?? null) !== null ? String(q.id) : null);

function terminaEmInterrogacao(valor) {
  return valor.replace(/(?:\s*<\/[a-z]+>)+\s*$/i, "").trim().endsWith("?");
}

function marcacaoProibida(valor) {
  for (const m of valor.matchAll(QUALQUER_TAG)) {
    const simples = ABERTURA_SIMPLES.exec(m[0]);
    const nome = simples?.[1].toLowerCase() ?? /^<\/?([a-z][a-z0-9]*)/i.exec(m[0])[1].toLowerCase();
    const fechamento = m[0].startsWith("</") && new RegExp(`^</${nome}>$`, "i").test(m[0]);
    if (!TAGS_OK.has(nome) || !(simples || fechamento)) return m[0];
  }
  for (const re of MARCAS_MARKDOWN) {
    const m = re.exec(valor);
    if (m) return m[0];
  }
  return null;
}

function tagsSemFechar(valor) {
  const falhas = [];
  for (const tag of TAGS_COM_PAR) {
    const abre = (valor.match(new RegExp(`<${tag}>`, "gi")) ?? []).length;
    const fecha = (valor.match(new RegExp(`</${tag}>`, "gi")) ?? []).length;
    if (abre !== fecha) falhas.push(tag);
  }
  return falhas;
}

function problemasDoCampo(card, campo, texto) {
  const valor = card[campo];
  if (vazio(valor)) return [`campo vazio: ${campo}`];
  const achados = [];
  if (valor.includes("\t")) achados.push(`TAB no campo ${campo}`);
  const trecho = marcacaoProibida(valor);
  if (trecho !== null) achados.push(`marcação proibida em ${campo}: ${trecho}`);
  for (const tag of tagsSemFechar(valor)) achados.push(`tag sem fechar em ${campo}: ${tag}`);
  if (campo === "pergunta") {
    const plano = normalizarEspacos(texto(valor));
    const frase = REGEX_REFERENCIA.find(([, re]) => re.test(plano))?.[0];
    if (frase) achados.push(`pergunta faz referência à questão: "${frase}"`);
  }
  return achados;
}

function problemasDoCard(card, texto) {
  if (card === null || typeof card !== "object") return ["tipo inválido: card não é objeto"];
  const achados = [];
  if (!TIPOS.includes(card.tipo)) achados.push(`tipo inválido: ${JSON.stringify(card.tipo)}`);
  const emOrdem = CAMPOS.map((c) => problemasDoCampo(card, c, texto));
  const [pergunta, resposta] = [card.pergunta, card.resposta];
  if (card.tipo === "certo_errado") {
    if (resposta !== "Certo" && resposta !== "Errado" && !vazio(resposta)) {
      achados.push("resposta de certo_errado não é exatamente Certo ou Errado");
    }
    if (ehTexto(pergunta) && terminaEmInterrogacao(pergunta)) {
      achados.push("pergunta de certo_errado termina em ?");
    }
  } else if (card.tipo === "aberta" && ehTexto(pergunta) && pergunta.trim() !== "" && !terminaEmInterrogacao(pergunta)) {
    achados.push("pergunta de aberta não termina em ?");
  }
  return [...achados, ...emOrdem.flat()];
}

function problemasDaQuestao(q, baralhos, texto) {
  const cards = Array.isArray(q.cards) ? q.cards : [];
  const achados = [];
  if (cards.length < MIN_CARDS) achados.push(`menos de ${MIN_CARDS} cards`);
  if (cards.length > MAX_CARDS) achados.push(`mais de ${MAX_CARDS} cards`);
  if (!cards.some((c) => c?.tipo === "certo_errado")) achados.push("sem card certo_errado");
  if (!cards.some((c) => c?.tipo === "aberta")) achados.push("sem card aberta");
  if (ehTexto(q.baralho) && q.baralho !== "") {
    if (ehPadrao(q.baralho)) achados.push("baralho é Padrão");
    else if (!baralhos.includes(q.baralho)) achados.push("baralho fora da lista");
  }
  for (const card of cards) achados.push(...problemasDoCard(card, texto));
  return achados;
}

const formatoValido = (c) => c !== null && typeof c === "object" && !Array.isArray(c) && Array.isArray(c.questoes);

export function validarCaderno({ lotes, cards, baralhos, texto = semTags }) {
  const problemas = [];
  const vistas = new Set();
  for (const lote of lotes) {
    const registrar = (questao, problema) => problemas.push({ lote: lote.numero, questao, problema });
    const arquivo = cards.get(lote.numero) ?? null;
    if (arquivo === null) {
      registrar(null, "lote sem cards.json");
      continue;
    }
    if (!formatoValido(arquivo)) {
      registrar(null, "cards.json inválido");
      continue;
    }
    const doLote = new Set(lote.questoes.map(chaveQuestao));
    const existentesPorChave = new Map(lote.questoes.map((q) => [chaveQuestao(q), q.cardsExistentes ?? []]));
    const vistasNoLote = new Set();
    for (const q of lote.questoes) {
      if (!arquivo.questoes.some((c) => chaveQuestao(c) === chaveQuestao(q))) {
        registrar(idQuestao(q), "questão ausente no lote");
      }
    }
    for (const q of arquivo.questoes) {
      if (q === null || typeof q !== "object") continue;
      const chave = chaveQuestao(q);
      const id = idQuestao(q);
      if (!doLote.has(chave)) {
        registrar(id, "questão fora do lote");
        continue;
      }
      if (vistasNoLote.has(chave)) {
        registrar(id, "questão repetida");
        continue;
      }
      vistasNoLote.add(chave);
      for (const p of problemasDaQuestao(q, baralhos, texto)) registrar(id, p);
      for (const card of Array.isArray(q.cards) ? q.cards : []) {
        if (!ehTexto(card?.pergunta) || card.pergunta.trim() === "") continue;
        const pergunta = card.pergunta.trim();
        if (vistas.has(pergunta)) registrar(id, "pergunta duplicada no caderno");
        vistas.add(pergunta);
        const repetido = existentesPorChave.get(chave).find((e) => parecidas(e.pergunta, pergunta));
        if (repetido) registrar(id, `pergunta repete card existente (${repetido.origem}): "${repetido.pergunta}"`);
      }
    }
  }
  return problemas;
}
