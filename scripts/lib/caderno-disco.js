import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { nomeLote, numerosDeLotes } from "./lotes.js";

export function lerBaralhos(dirConfig) {
  const baralhos = JSON.parse(readFileSync(path.join(dirConfig, "baralhos.json"), "utf8")).baralhos;
  if (!Array.isArray(baralhos)) throw new Error("campo baralhos ausente");
  return baralhos;
}

// Arquivo ausente vira null; JSON quebrado vira texto, que a validação rejeita como formato inválido.
function lerCards(dirLotes, numero) {
  const arquivo = path.join(dirLotes, `${nomeLote(numero)}.cards.json`);
  if (!existsSync(arquivo)) return null;
  try {
    return JSON.parse(readFileSync(arquivo, "utf8"));
  } catch {
    return "ilegível";
  }
}

export function lerLotesECards(dirLotes) {
  const numeros = numerosDeLotes(dirLotes);
  const lotes = numeros.map((n) => JSON.parse(readFileSync(path.join(dirLotes, `${nomeLote(n)}.json`), "utf8")));
  const cards = new Map(numeros.map((n) => [n, lerCards(dirLotes, n)]));
  return { lotes, cards };
}

export function formatarProblema(p) {
  const id = p.questao === null ? "sem-id" : p.questao;
  return `lote ${String(p.lote).padStart(2, "0")} • #${id} • ${p.problema}`;
}
