import { existsSync, readdirSync } from "node:fs";

export const TAMANHO_LOTE = 8;

export const motivoPulo = (q) => {
  if ((q.avisos ?? []).includes("sem gabarito")) return "sem gabarito";
  if (q.jaNoAnki === true) return "já no Anki";
  return null;
};

export function montarLotes(questoes, tamanho = TAMANHO_LOTE) {
  const elegiveis = questoes.filter((q) => motivoPulo(q) === null);
  const lotes = [];
  for (let i = 0; i < elegiveis.length; i += tamanho) {
    lotes.push({ numero: lotes.length + 1, questoes: elegiveis.slice(i, i + tamanho) });
  }
  return lotes;
}

export const nomeLote = (numero) => `lote-${String(numero).padStart(2, "0")}`;

export function numerosDeLotes(dirLotes) {
  if (!existsSync(dirLotes)) return [];
  return readdirSync(dirLotes)
    .map((f) => /^lote-(\d+)\.json$/.exec(f))
    .filter(Boolean)
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b);
}

export const temCards = (dirLotes, numero) =>
  existsSync(`${dirLotes}/${nomeLote(numero)}.cards.json`);

export function lotesPendentes(dirLotes) {
  return numerosDeLotes(dirLotes).filter((n) => !temCards(dirLotes, n));
}
