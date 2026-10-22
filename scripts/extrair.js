import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { extrairHtml } from "./lib/extrair-html.js";
import { extrairMarkdown } from "./lib/extrair-md.js";
import { montarLotes, motivoPulo, nomeLote, numerosDeLotes, temCards, lotesPendentes } from "./lib/lotes.js";

const falhar = (mensagem) => {
  console.error(mensagem);
  process.exit(2);
};

const nomeDoCaderno = (arquivo) =>
  path.basename(arquivo, path.extname(arquivo)).replace(/[^A-Za-z0-9._-]/g, "_");

function lerArgs(argv) {
  const args = { arquivo: null, soLotes: null, ate: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--so-lotes") args.soLotes = argv[++i];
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

function gravarLotes(dirLotes, lotes) {
  mkdirSync(dirLotes, { recursive: true });
  for (const lote of lotes) {
    if (temCards(dirLotes, lote.numero)) continue;
    writeFileSync(path.join(dirLotes, `${nomeLote(lote.numero)}.json`), JSON.stringify(lote, null, 2));
  }
  for (const n of numerosDeLotes(dirLotes)) {
    if (n > lotes.length && !temCards(dirLotes, n)) rmSync(path.join(dirLotes, `${nomeLote(n)}.json`));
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
  questoes = JSON.parse(readFileSync(soLotes, "utf8"));
  dirBase = path.dirname(soLotes);
} else {
  questoes = lerQuestoes(arquivo);
  dirBase = path.join("trabalho", nomeDoCaderno(arquivo));
  mkdirSync(dirBase, { recursive: true });
  writeFileSync(path.join(dirBase, "questoes.json"), JSON.stringify(questoes, null, 2));
}

const dirLotes = path.join(dirBase, "lotes");
const todos = montarLotes(questoes);
const elegiveis = todos.flatMap((l) => l.questoes);
const lotes = ate === null ? todos : montarLotes(elegiveis.slice(0, ate));
gravarLotes(dirLotes, lotes);
console.log(resumo(questoes, dirLotes));
