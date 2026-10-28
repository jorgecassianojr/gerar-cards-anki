import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chaveQuestao, idDaQuestao, motivoPulo, numerosDeLotes, lotesPendentes } from "./lib/lotes.js";
import { gravarLotes, lerLotesComCards } from "./lib/lotes-disco.js";

// Libera para mais cards questões que já têm cards, depois que o aluno disse sim a cada uma.

const falhar = (mensagem) => {
  console.error(mensagem);
  process.exit(2);
};

const [dirTrabalho, ...ids] = process.argv.slice(2);
if (!dirTrabalho || ids.length === 0) falhar("uso: node scripts/mais-cards.js trabalho/<nome> <id> [<id> ...]");
const arquivoQuestoes = path.join(dirTrabalho, "questoes.json");
const dirLotes = path.join(dirTrabalho, "lotes");

let questoes;
try {
  questoes = JSON.parse(readFileSync(arquivoQuestoes, "utf8"));
} catch (erro) {
  falhar(`não consegui ler ${arquivoQuestoes}: ${erro.message}`);
}

const geradas = new Set(lerLotesComCards(dirLotes).flatMap((l) => l.ids));
const problemas = ids.map((id) => {
  const q = questoes.find((x) => idDaQuestao(x) === id);
  if (!q) return `#${id}: não está no caderno`;
  if ((q.cardsExistentes ?? []).length === 0) return `#${id}: não tem cards existentes, não precisa liberar`;
  if (geradas.has(chaveQuestao(q))) return `#${id}: já tem cards gerados neste caderno`;
  if (motivoPulo({ ...q, maisCards: true }) !== null) return `#${id}: ${motivoPulo({ ...q, maisCards: true })}`;
  return null;
}).filter(Boolean);
if (problemas.length > 0) falhar(problemas.join("\n"));

const liberadas = questoes.map((q) => (ids.includes(idDaQuestao(q)) ? { ...q, maisCards: true } : q));
writeFileSync(arquivoQuestoes, JSON.stringify(liberadas, null, 2));
gravarLotes(dirLotes, liberadas.filter((q) => motivoPulo(q) === null));
console.log(`liberadas para mais cards: ${ids.map((id) => `#${id}`).join(", ")}; ${numerosDeLotes(dirLotes).length} lotes, ${lotesPendentes(dirLotes).length} pendentes`);
