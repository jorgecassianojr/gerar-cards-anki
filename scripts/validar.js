import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validarCaderno } from "./lib/validar-cards.js";
import { formatarProblema, lerBaralhos, lerLotesECards } from "./lib/caderno-disco.js";

const falhar = (mensagem) => {
  console.error(mensagem);
  process.exit(2);
};

const dirTrabalho = process.argv[2] ?? falhar("uso: node scripts/validar.js trabalho/<nome>");
const dirLotes = path.join(dirTrabalho, "lotes");
if (!existsSync(dirLotes)) falhar(`não encontrei ${dirLotes}`);

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dirConfig = process.env.ANKI_CONFIG_DIR ?? path.join(raiz, "config");

let baralhos;
try {
  baralhos = lerBaralhos(dirConfig);
} catch (erro) {
  falhar(`não consegui ler config/baralhos.json: ${erro.message}`);
}

const { lotes, cards } = lerLotesECards(dirLotes);

const problemas = validarCaderno({ lotes, cards, baralhos });
if (problemas.length === 0) {
  const validos = [...cards.values()].filter((c) => c && Array.isArray(c.questoes));
  const totalQuestoes = validos.reduce((s, c) => s + c.questoes.length, 0);
  const totalCards = validos.reduce((s, c) => s + c.questoes.reduce((t, q) => t + q.cards.length, 0), 0);
  console.log(`ok: ${totalQuestoes} questões, ${totalCards} cards`);
} else {
  for (const p of problemas) console.log(formatarProblema(p));
  process.exit(1);
}
