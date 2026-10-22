// Cópia de anki-html.js da extensão (extensao-tec/src/lib). Não alterar a lógica aqui.
// HTML dos cards do Anki. O texto vem de um modelo cuja entrada inclui texto de
// terceiros, e o template do Anki executa JavaScript e expõe o `pycmd`: nada da
// entrada pode virar atributo nem tag fora da lista. Sem DOM (roda no worker).

// Tags aceitas, sempre sem atributos.
export const TAGS_PERMITIDAS = ["b", "i", "u", "p", "ul", "ol", "li", "blockquote", "table", "thead", "tbody", "tr", "th", "td", "sub", "sup"];

// Marcas próprias do prompt, trocadas por HTML fixo.
export const MARCAS = {
  errado: ['<span style="color: rgb(231, 76, 60);"><b><strike>', "</strike></b></span>"],
  certo: ['<span style="color: rgb(52, 152, 219);"><b>', "</b></span>"],
};

const ENTIDADE_VALIDA = /&(?:[a-zA-Z][a-zA-Z0-9]*|#[0-9]+|#x[0-9a-fA-F]+);/y;
const QUEBRA = /\r\n|\r|\n/g;
const NOMES = [...TAGS_PERMITIDAS, ...Object.keys(MARCAS)].join("|");
// Só o marcador exato, sem atributos. O `<br>` aceita `<br>`, `<br/>`, `<br />` e `<br >`.
const MARCADOR = new RegExp(`<(\/?)(${NOMES})>|<br ?\/?>`, "gi");

function escaparTrecho(trecho) {
  let saida = "";
  for (let i = 0; i < trecho.length; i++) {
    const c = trecho[i];
    if (c === "&") {
      ENTIDADE_VALIDA.lastIndex = i;
      const entidade = ENTIDADE_VALIDA.exec(trecho);
      if (entidade) {
        saida += entidade[0];
        i += entidade[0].length - 1;
      } else {
        saida += "&amp;";
      }
    } else if (c === "<") saida += "&lt;";
    else if (c === ">") saida += "&gt;";
    else if (c === '"') saida += "&quot;";
    else saida += c;
  }
  return saida.replace(QUEBRA, "<br>");
}

// Quebra de linha ao lado de marcador de bloco não vira <br> (quebraria tabelas e listas).
const BLOCOS = new Set(["table", "thead", "tbody", "tr", "th", "td", "ul", "ol", "li", "blockquote", "p"]);
// Só valem dentro do contêiner aberto por este mesmo campo.
const EXIGE_CONTEINER = {
  tr: ["table"], td: ["table"], th: ["table"], thead: ["table"], tbody: ["table"],
  li: ["ul", "ol"],
};

const ehEspaco = (c) => c === " " || c === "\t";

// Varreduras por índice (sem regex) para manter tempo linear.
function semQuebraNoInicio(t) {
  let i = 0;
  let achou = false;
  for (;;) {
    let j = i;
    while (j < t.length && ehEspaco(t[j])) j++;
    if (t[j] === "\r") i = t[j + 1] === "\n" ? j + 2 : j + 1;
    else if (t[j] === "\n") i = j + 1;
    else return t.slice(achou ? j : i);
    achou = true;
  }
}

function semQuebraNoFim(t) {
  let fim = t.length;
  for (;;) {
    let j = fim;
    while (j > 0 && ehEspaco(t[j - 1])) j--;
    if (t[j - 1] === "\n") fim = t[j - 2] === "\r" ? j - 2 : j - 1;
    else if (t[j - 1] === "\r") fim = j - 1;
    else return t.slice(0, fim);
  }
}

const abertura = (tag) => (MARCAS[tag] ? MARCAS[tag][0] : `<${tag}>`);
const fechamento = (tag) => (MARCAS[tag] ? MARCAS[tag][1] : `</${tag}>`);

export function marcacaoParaHtml(texto) {
  if (typeof texto !== "string") return "";
  const pilha = [];
  let saida = "";
  let fim = 0;
  let blocoAntes = false;
  for (const m of texto.matchAll(MARCADOR)) {
    const tag = m[2]?.toLowerCase();
    const ehBloco = Boolean(tag && BLOCOS.has(tag));
    let trecho = texto.slice(fim, m.index);
    if (blocoAntes) trecho = semQuebraNoInicio(trecho);
    if (ehBloco) trecho = semQuebraNoFim(trecho);
    saida += escaparTrecho(trecho);
    fim = m.index + m[0].length;
    blocoAntes = ehBloco;
    if (!tag) {
      saida += "<br>";
    } else if (!m[1]) {
      const exigidos = EXIGE_CONTEINER[tag];
      if (exigidos && !exigidos.some((c) => pilha.includes(c))) continue;
      pilha.push(tag);
      saida += abertura(tag);
    } else {
      const pos = pilha.lastIndexOf(tag);
      if (pos === -1) continue;
      while (pilha.length > pos) saida += fechamento(pilha.pop());
    }
  }
  const resto = texto.slice(fim);
  saida += escaparTrecho(blocoAntes ? semQuebraNoInicio(resto) : resto);
  while (pilha.length) saida += fechamento(pilha.pop());
  return saida;
}
