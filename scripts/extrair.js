import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extrairHtml } from "./lib/extrair-html.js";
import { extrairMarkdown } from "./lib/extrair-md.js";
import { motivoPulo, numerosDeLotes, lotesPendentes } from "./lib/lotes.js";
import { gravarLotes } from "./lib/lotes-disco.js";
import { anotarPastas, disciplinasSemPasta, listarSubpastas } from "./lib/obsidian.js";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dirConfig = process.env.ANKI_CONFIG_DIR ?? path.join(raiz, "config");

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
  try {
    return ext === ".html" ? extrairHtml(texto) : extrairMarkdown(texto);
  } catch (erro) {
    return falhar(erro.message);
  }
}

function resumo(questoes, dirLotes) {
  const contar = (motivo) => questoes.filter((q) => motivoPulo(q) === motivo).length;
  const semGabarito = contar("sem gabarito");
  const jaTemCards = contar("já tem cards");
  const lotes = numerosDeLotes(dirLotes).length;
  return `${questoes.length} questões, ${semGabarito + jaTemCards} puladas (sem gabarito: ${semGabarito}; já têm cards: ${jaTemCards}), ${lotes} lotes, ${lotesPendentes(dirLotes).length} pendentes`;
}

// Pastas do cofre que existem de fato (só leitura); cofre ausente = nenhuma pasta, com aviso.
function lerCofre() {
  const arquivoConfig = path.join(dirConfig, "obsidian.json");
  if (!existsSync(arquivoConfig)) return { pastas: {}, subpastas: [], aviso: `config do Obsidian não encontrado: ${arquivoConfig}` };
  const { cofre, pastas = {} } = lerJson(arquivoConfig);
  const subpastas = listarSubpastas(cofre);
  return subpastas === null
    ? { pastas, subpastas: [], aviso: `cofre do Obsidian não encontrado: ${cofre}; os subagentes não vão consultar notas` }
    : { pastas, subpastas, aviso: null };
}

function avisoSemPasta(anotadas) {
  const sem = disciplinasSemPasta(anotadas);
  if (sem.length === 0) return null;
  return [
    "Sem pasta do Obsidian (só a busca pelo id no cofre inteiro):",
    ...sem.map((d) => `  ${d.disciplina} (${d.questoes} questões)`),
    "Para ligar, acrescente a disciplina em config/obsidian.json > pastas, apontando para a subpasta do cofre, e rode node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json.",
  ].join("\n");
}

const { arquivo, soLotes, ate } = lerArgs(process.argv.slice(2));
const cofre = lerCofre();
let questoes;
let dirBase;
if (soLotes) {
  if (!existsSync(soLotes)) falhar(`arquivo não encontrado: ${soLotes}`);
  questoes = lerJson(soLotes);
  if (!Array.isArray(questoes)) falhar("questoes.json inválido: esperava uma lista");
  dirBase = path.dirname(soLotes);
} else {
  questoes = lerQuestoes(arquivo);
  dirBase = path.join("trabalho", nomeDoCaderno(arquivo));
  mkdirSync(dirBase, { recursive: true });
}
// O questoes.json é regravado com a pasta: ja-no-anki e mais-cards refazem os lotes a partir dele.
questoes = anotarPastas(questoes, cofre);
writeFileSync(path.join(dirBase, "questoes.json"), JSON.stringify(questoes, null, 2));

const dirLotes = path.join(dirBase, "lotes");
const elegiveis = questoes.filter((q) => motivoPulo(q) === null);
gravarLotes(dirLotes, ate === null ? elegiveis : elegiveis.slice(0, ate));
console.log(resumo(questoes, dirLotes));
for (const aviso of [cofre.aviso, cofre.aviso ? null : avisoSemPasta(questoes)]) {
  if (aviso) console.log(aviso);
}
