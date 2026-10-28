import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { URL_PADRAO, consultaJaNoAnki, cardsDasNotas, invocar } from "./lib/anki-connect.js";
import { juntarCards, lerHistorico } from "./lib/cards-existentes.js";
import { chaveQuestao, idDaQuestao, motivoPulo, numerosDeLotes, lotesPendentes } from "./lib/lotes.js";
import { gravarLotes, lerLotesComCards } from "./lib/lotes-disco.js";

const falhar = (mensagem) => {
  console.error(mensagem);
  process.exit(2);
};

const dirTrabalho = process.argv[2] ?? falhar("uso: node scripts/ja-no-anki.js trabalho/<nome>");
const urlAnki = process.env.ANKI_CONNECT_URL ?? URL_PADRAO;
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dirConfig = process.env.ANKI_CONFIG_DIR ?? path.join(raiz, "config");
const arquivoQuestoes = path.join(dirTrabalho, "questoes.json");
const nomeCaderno = path.basename(path.resolve(dirTrabalho));

const hojeLocal = () => {
  const d = new Date();
  const dois = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
};

let questoes;
try {
  questoes = JSON.parse(readFileSync(arquivoQuestoes, "utf8"));
} catch (erro) {
  falhar(`não consegui ler ${arquivoQuestoes}: ${erro.message}`);
}

try {
  await invocar("version", {}, urlAnki);
} catch (erro) {
  falhar(erro.message === "Anki fechado"
    ? "Anki fechado: abra o Anki e rode de novo (sem ele não dá para garantir que não há cards repetidos)"
    : erro.message);
}

async function cardsNoAnki(id) {
  const notas = await invocar("findNotes", { query: consultaJaNoAnki(id) }, urlAnki);
  if (!Array.isArray(notas) || notas.length === 0) return [];
  return cardsDasNotas(await invocar("notesInfo", { notes: notas }, urlAnki));
}

// Sem ler todo o histórico não dá para garantir que não há cards repetidos: para, como com o Anki fechado.
const historico = lerHistorico(path.dirname(path.resolve(dirTrabalho)), nomeCaderno);
if (historico.ilegiveis.length > 0) {
  falhar(historico.ilegiveis.map((arquivo) => `não consegui ler ${arquivo}: corrija ou apague o arquivo e rode de novo`).join("\n"));
}

const verificadas = [];
try {
  for (const { jaNoAnki, notasNoAnki, ...q } of questoes) {
    const id = idDaQuestao(q);
    const cardsExistentes = id === null ? [] : juntarCards(await cardsNoAnki(id), historico.porId.get(id) ?? []);
    verificadas.push({ ...q, cardsExistentes });
  }
} catch (erro) {
  falhar(`a verificação no Anki parou no meio (${erro.message}); nada foi gravado, rode de novo`);
}
writeFileSync(arquivoQuestoes, JSON.stringify(verificadas, null, 2));

const dirLotes = path.join(dirTrabalho, "lotes");
gravarLotes(dirLotes, verificadas.filter((q) => motivoPulo(q) === null));

const baralhos = await invocar("deckNames", {}, urlAnki);
mkdirSync(dirConfig, { recursive: true });
writeFileSync(path.join(dirConfig, "baralhos.json"), JSON.stringify({ atualizadoEm: hojeLocal(), baralhos }) + "\n");

const comCards = verificadas.filter((q) => q.cardsExistentes.length > 0);
const noAnki = comCards.filter((q) => q.cardsExistentes.some((c) => c.origem === "anki")).length;
const semId = verificadas.filter((q) => idDaQuestao(q) === null).length;
console.log(`${verificadas.length} questões verificadas, ${comCards.length} já têm cards (no Anki: ${noAnki}; só em outros cadernos: ${comCards.length - noAnki})` +
  `${semId > 0 ? `, ${semId} sem id nem link (não verificadas)` : ""}; ` +
  `${numerosDeLotes(dirLotes).length} lotes, ${lotesPendentes(dirLotes).length} pendentes; ${baralhos.length} baralhos`);

// Pendentes de decisão: têm cards, não foram liberadas e não têm lote com cards gerado neste caderno.
const geradas = new Set(lerLotesComCards(dirLotes).flatMap((l) => l.ids));
const aDecidir = comCards.filter((q) => motivoPulo(q) === "já tem cards" && !geradas.has(chaveQuestao(q)));
if (aDecidir.length > 0) {
  console.log("");
  console.log(`Já têm cards e ficaram fora dos lotes. Pergunte ao aluno, uma por questão, se quer mais cards; para liberar: node scripts/mais-cards.js ${dirTrabalho.replaceAll("\\", "/")} <id> [<id> ...]`);
  for (const q of aDecidir) {
    const tema = [q.disciplina, q.assunto].filter(Boolean).join(" › ") || "sem assunto";
    console.log(`#${idDaQuestao(q)} • ${tema} • ${q.link ?? "sem link"} • ${q.cardsExistentes.length} cards`);
    for (const c of q.cardsExistentes) console.log(`  - [${c.origem}] ${c.pergunta} → ${c.resposta}`);
  }
}
