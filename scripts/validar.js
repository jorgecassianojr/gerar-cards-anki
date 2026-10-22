import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validarCaderno } from "./lib/validar-cards.js";
import { nomeLote, numerosDeLotes } from "./lib/lotes.js";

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
  baralhos = JSON.parse(readFileSync(path.join(dirConfig, "baralhos.json"), "utf8")).baralhos;
  if (!Array.isArray(baralhos)) throw new Error("campo baralhos ausente");
} catch (erro) {
  falhar(`não consegui ler config/baralhos.json: ${erro.message}`);
}

// Arquivo ausente vira null; JSON quebrado vira texto, que a validação rejeita como formato inválido.
function lerCards(numero) {
  const arquivo = path.join(dirLotes, `${nomeLote(numero)}.cards.json`);
  if (!existsSync(arquivo)) return null;
  try {
    return JSON.parse(readFileSync(arquivo, "utf8"));
  } catch {
    return "ilegível";
  }
}

const numeros = numerosDeLotes(dirLotes);
const lotes = numeros.map((n) => JSON.parse(readFileSync(path.join(dirLotes, `${nomeLote(n)}.json`), "utf8")));
const cards = new Map(numeros.map((n) => [n, lerCards(n)]));

const problemas = validarCaderno({ lotes, cards, baralhos });
if (problemas.length === 0) {
  const validos = [...cards.values()].filter((c) => c && Array.isArray(c.questoes));
  const totalQuestoes = validos.reduce((s, c) => s + c.questoes.length, 0);
  const totalCards = validos.reduce((s, c) => s + c.questoes.reduce((t, q) => t + q.cards.length, 0), 0);
  console.log(`ok: ${totalQuestoes} questões, ${totalCards} cards`);
} else {
  for (const p of problemas) {
    const id = p.questao === null ? "sem-id" : p.questao;
    console.log(`lote ${String(p.lote).padStart(2, "0")} • #${id} • ${p.problema}`);
  }
  process.exit(1);
}
