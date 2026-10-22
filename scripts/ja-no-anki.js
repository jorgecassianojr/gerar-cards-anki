import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { URL_PADRAO, consultaJaNoAnki, contarNotas, invocar } from "./lib/anki-connect.js";
import { motivoPulo, numerosDeLotes, lotesPendentes } from "./lib/lotes.js";
import { gravarLotes } from "./lib/lotes-disco.js";

const falhar = (mensagem) => {
  console.error(mensagem);
  process.exit(2);
};

const dirTrabalho = process.argv[2] ?? falhar("uso: node scripts/ja-no-anki.js trabalho/<nome>");
const urlAnki = process.env.ANKI_CONNECT_URL ?? URL_PADRAO;
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dirConfig = process.env.ANKI_CONFIG_DIR ?? path.join(raiz, "config");
const arquivoQuestoes = path.join(dirTrabalho, "questoes.json");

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
  if (erro.message !== "Anki fechado") falhar(erro.message);
  console.log("Anki fechado: seguindo sem verificar duplicatas");
  process.exit(0);
}

const verificadas = [];
for (const q of questoes) {
  const n = q.id ? contarNotas(await invocar("findNotes", { query: consultaJaNoAnki(q.id) }, urlAnki)) : 0;
  verificadas.push({ ...q, jaNoAnki: n > 0, notasNoAnki: n });
}
writeFileSync(arquivoQuestoes, JSON.stringify(verificadas, null, 2));

const dirLotes = path.join(dirTrabalho, "lotes");
gravarLotes(dirLotes, verificadas.filter((q) => motivoPulo(q) === null));

const baralhos = await invocar("deckNames", {}, urlAnki);
mkdirSync(dirConfig, { recursive: true });
writeFileSync(path.join(dirConfig, "baralhos.json"), JSON.stringify({ atualizadoEm: hojeLocal(), baralhos }) + "\n");

const jaNoAnki = verificadas.filter((q) => q.jaNoAnki).length;
console.log(`${verificadas.length} questões verificadas, ${jaNoAnki} já no Anki; ${numerosDeLotes(dirLotes).length} lotes, ${lotesPendentes(dirLotes).length} pendentes; ${baralhos.length} baralhos`);
