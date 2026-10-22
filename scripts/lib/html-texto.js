// HTML do TEC -> texto limpo, mantendo apenas <b>/<i>. Passes de regex sequenciais, sem DOM.

const DIACRITICOS = {
  acute: "́", grave: "̀", circ: "̂", tilde: "̃", uml: "̈", ring: "̊", cedil: "̧",
};

const ENTIDADES = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  hellip: "…", mdash: "—", ndash: "–", minus: "−", times: "×", divide: "÷",
  laquo: "«", raquo: "»", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  bull: "•", middot: "·", deg: "°", ordm: "º", ordf: "ª", sect: "§",
  para: "¶", euro: "€", pound: "£", cent: "¢", curren: "¤", copy: "©", reg: "®",
  sup1: "¹", sup2: "²", sup3: "³", frac12: "½", frac14: "¼", frac34: "¾",
  larr: "←", rarr: "→", harr: "↔", ne: "≠", le: "≤", ge: "≥", plusmn: "±",
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", pi: "π", sigma: "σ", ohm: "Ω",
  shy: "", zwnj: "", zwj: "",
};

function codePoint(n) {
  try { return String.fromCodePoint(n); } catch { return ""; }
}

function decodificarEntidades(texto) {
  return texto
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => codePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => codePoint(Number(d)))
    .replace(/&([a-zA-Z])(acute|grave|circ|tilde|uml|ring|cedil);/g, (_, letra, tipo) =>
      (letra + DIACRITICOS[tipo]).normalize("NFC"),
    )
    .replace(/&([a-zA-Z][a-zA-Z0-9]*);/g, (m, nome) => ENTIDADES[nome] ?? ENTIDADES[nome.toLowerCase()] ?? m);
}

const TAG_QUALQUER_MENOS_BI = /<(?!\/?[bi]>)[^>]*>/g;

function linhaDeTabela(linha) {
  const celulas = [...linha.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|$)/gi)]
    .map(([, conteudo]) => conteudo
      .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, " ")
      .replace(TAG_QUALQUER_MENOS_BI, "")
      .replace(/\s+/g, " ")
      .trim());
  return celulas.join("\t");
}

function converterTabelas(html) {
  return html.replace(/<table\b[\s\S]*?(?:<\/table>|$)/gi, (tabela) => {
    const linhas = tabela.split(/<tr\b[^>]*>/i).slice(1).map(linhaDeTabela);
    return `\n${linhas.join("\n")}\n`;
  });
}

export function htmlParaTexto(html) {
  const semTabs = String(html ?? "").replace(/\t/g, " ");
  const comMarcacao = semTabs
    .replace(/<img\b[^>]*>/gi, "[imagem]")
    .replace(/<\/?(?:strong|b)\b[^>]*>/gi, (t) => (t.startsWith("</") ? "</b>" : "<b>"))
    .replace(/<\/?(?:em|i)\b[^>]*>/gi, (t) => (t.startsWith("</") ? "</i>" : "<i>"))
    .replace(/<b><\/b>|<i><\/i>/g, "");
  const texto = converterTabelas(comMarcacao)
    .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "- ")
    .replace(/<p\b[^>]*>/gi, "\n")
    .replace(TAG_QUALQUER_MENOS_BI, "");
  return decodificarEntidades(texto)
    .replace(/[​-‍﻿]/g, "")
    .split("\n")
    .map((l) => l.replace(/[  ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function contarImagens(html) {
  return (String(html ?? "").match(/<img\b/gi) ?? []).length;
}
