import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { arquivosDaEntrada } from "./lib/entrada.js";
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

const nomeDoCaderno = (nome) => nome.replace(/[^A-Za-z0-9._-]/g, "_");

function lerArgs(argv) {
  const args = { arquivo: null, soLotes: null, ate: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--so-lotes") args.soLotes = argv[++i] ?? falhar("--so-lotes exige o caminho de um questoes.json");
    else if (argv[i] === "--ate") args.ate = Number(argv[++i]);
    else args.arquivo = argv[i];
  }
  if (args.ate !== null && !(Number.isInteger(args.ate) && args.ate > 0)) falhar("--ate exige um inteiro positivo");
  if (!args.arquivo && !args.soLotes) falhar("uso: node scripts/extrair.js <arquivo.html|.md|.pdf|pasta do export|… - índice.md> [--ate N] | --so-lotes <questoes.json>");
  return args;
}

// Figura salva pela extensão em imagens/, ao lado do .md: caminho absoluto, ou null se o arquivo
// sumiu ou se o destino sai de imagens/ (o subagente abre o arquivo: nada fora da pasta do export).
const resolvedorDeImagens = (arquivo) => {
  const pastaImagens = path.resolve(path.dirname(arquivo), "imagens") + path.sep;
  return (destino) => {
    const caminho = path.resolve(path.dirname(arquivo), destino);
    return caminho.startsWith(pastaImagens) && existsSync(caminho) ? caminho : null;
  };
};

function extrairArquivo(arquivo, nome) {
  const ext = path.extname(arquivo).toLowerCase();
  if (ext === ".pdf") {
    falhar(`PDF: o Claude deve ler o arquivo e escrever trabalho/${nome}/questoes.json; depois rode node scripts/extrair.js --so-lotes trabalho/${nome}/questoes.json`);
  }
  if (ext !== ".html" && ext !== ".md") falhar("extensão não suportada: use .html, .md ou .pdf");
  const texto = readFileSync(arquivo, "utf8");
  return ext === ".html" ? extrairHtml(texto) : extrairMarkdown(texto, { resolverImagem: resolvedorDeImagens(arquivo) });
}

/** Arquivo, pasta do export ou índice das partes -> { nome do caderno, questões de todas as partes }. */
function lerQuestoes(entrada) {
  if (!existsSync(entrada)) falhar(`arquivo não encontrado: ${entrada}`);
  try {
    const { nome, arquivos } = arquivosDaEntrada(entrada);
    const nomeLimpo = nomeDoCaderno(nome);
    return { nome: nomeLimpo, questoes: arquivos.flatMap((a) => extrairArquivo(a, nomeLimpo)) };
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

// Pastas do cofre que existem de fato (só leitura). Regra do aluno: sem cofre, nada de cards; para antes de gravar.
function lerCofre() {
  const arquivoConfig = path.join(dirConfig, "obsidian.json");
  if (!existsSync(arquivoConfig)) falhar(`config do Obsidian não encontrado: ${arquivoConfig}`);
  const { cofre, pastas = {} } = lerJson(arquivoConfig);
  const subpastas = listarSubpastas(cofre);
  if (subpastas === null) {
    falhar(`cofre do Obsidian não encontrado: ${cofre}\nOs cards não são gerados sem consultar o cofre: confira se o Google Drive está montado e rode de novo.`);
  }
  return { pastas, subpastas };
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
  const lidas = lerQuestoes(arquivo);
  questoes = lidas.questoes;
  dirBase = path.join("trabalho", lidas.nome);
  mkdirSync(dirBase, { recursive: true });
}
// O questoes.json é regravado com a pasta: ja-no-anki e mais-cards refazem os lotes a partir dele.
questoes = anotarPastas(questoes, cofre);
writeFileSync(path.join(dirBase, "questoes.json"), JSON.stringify(questoes, null, 2));

const dirLotes = path.join(dirBase, "lotes");
const elegiveis = questoes.filter((q) => motivoPulo(q) === null);
gravarLotes(dirLotes, ate === null ? elegiveis : elegiveis.slice(0, ate));
console.log(resumo(questoes, dirLotes));
const aviso = avisoSemPasta(questoes);
if (aviso) console.log(aviso);
