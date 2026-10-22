import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { extrairHtml } from "./lib/extrair-html.js";
import { extrairMarkdown } from "./lib/extrair-md.js";
import { planejarLotes, motivoPulo, nomeLote, numerosDeLotes, temCards, lotesPendentes } from "./lib/lotes.js";

function lerJson(arquivo) {
  try {
    return JSON.parse(readFileSync(arquivo, "utf8"));
  } catch (erro) {
    return falhar(`JSON inválido em ${arquivo}: ${erro.message}`);
  }
}

const falhar = (mensagem) => {
  console.error(mensagem);
  process.exit(2);
};

const nomeDoCaderno = (arquivo) =>
  path.basename(arquivo, path.extname(arquivo)).replace(/[^A-Za-z0-9._-]/g, "_");

function lerArgs(argv) {
  const args = { arquivo: null, soLotes: null, ate: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--so-lotes") args.soLotes = argv[++i] ?? falhar("--so-lotes exige o caminho de um questoes.json");
    else if (argv[i] === "--ate") args.ate = Number(argv[++i]);
    else args.arquivo = argv[i];
  }
  if (args.ate !== null && !(Number.isInteger(args.ate) && args.ate > 0)) falhar("--ate exige um inteiro positivo");
  if (!args.arquivo && !args.soLotes) falhar("uso: node scripts/extrair.js <arquivo.html|.md|.pdf> [--ate N] | --so-lotes <questoes.json>");
  return args;
}

function lerQuestoes(arquivo) {
  if (!existsSync(arquivo)) falhar(`arquivo não encontrado: ${arquivo}`);
  const ext = path.extname(arquivo).toLowerCase();
  if (ext === ".pdf") {
    const nome = nomeDoCaderno(arquivo);
    falhar(`PDF: o Claude deve ler o arquivo e escrever trabalho/${nome}/questoes.json; depois rode node scripts/extrair.js --so-lotes trabalho/${nome}/questoes.json`);
  }
  if (ext !== ".html" && ext !== ".md") falhar("extensão não suportada: use .html, .md ou .pdf");
  const texto = readFileSync(arquivo, "utf8");
  return ext === ".html" ? extrairHtml(texto) : extrairMarkdown(texto);
}

function lerLotesComCards(dirLotes) {
  return numerosDeLotes(dirLotes)
    .filter((n) => temCards(dirLotes, n))
    .map((n) => {
      const lote = lerJson(path.join(dirLotes, `${nomeLote(n)}.json`));
      return { numero: n, ids: lote.questoes.map((q) => q.id) };
    });
}

function gravarLotes(dirLotes, elegiveis) {
  mkdirSync(dirLotes, { recursive: true });
  const mantidos = lerLotesComCards(dirLotes);
  for (const n of numerosDeLotes(dirLotes)) {
    if (!temCards(dirLotes, n)) rmSync(path.join(dirLotes, `${nomeLote(n)}.json`));
  }
  for (const lote of planejarLotes({ elegiveis, lotesComCards: mantidos })) {
    writeFileSync(path.join(dirLotes, `${nomeLote(lote.numero)}.json`), JSON.stringify(lote, null, 2));
  }
}

function resumo(questoes, dirLotes) {
  const contar = (motivo) => questoes.filter((q) => motivoPulo(q) === motivo).length;
  const semGabarito = contar("sem gabarito");
  const jaNoAnki = contar("já no Anki");
  const lotes = numerosDeLotes(dirLotes).length;
  return `${questoes.length} questões, ${semGabarito + jaNoAnki} puladas (sem gabarito: ${semGabarito}; já no Anki: ${jaNoAnki}), ${lotes} lotes, ${lotesPendentes(dirLotes).length} pendentes`;
}

const { arquivo, soLotes, ate } = lerArgs(process.argv.slice(2));
let questoes;
let dirBase;
if (soLotes) {
  if (!existsSync(soLotes)) falhar(`arquivo não encontrado: ${soLotes}`);
  questoes = lerJson(soLotes);
  dirBase = path.dirname(soLotes);
} else {
  questoes = lerQuestoes(arquivo);
  dirBase = path.join("trabalho", nomeDoCaderno(arquivo));
  mkdirSync(dirBase, { recursive: true });
  writeFileSync(path.join(dirBase, "questoes.json"), JSON.stringify(questoes, null, 2));
}

const dirLotes = path.join(dirBase, "lotes");
const elegiveis = questoes.filter((q) => motivoPulo(q) === null);
gravarLotes(dirLotes, ate === null ? elegiveis : elegiveis.slice(0, ate));
console.log(resumo(questoes, dirLotes));
