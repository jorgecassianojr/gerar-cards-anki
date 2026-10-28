import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

export const TAMANHO_LOTE = 8;

export const chaveQuestao = (q) => q.id ?? `n:${q.numero}`;

// Id do TEC: o campo id ou, sem ele, o número no fim do link /questoes/<n>.
export const idDaQuestao = (q) => {
  const id = q.id ?? /\/questoes\/(\d+)/.exec(q.link ?? "")?.[1] ?? null;
  return id === null ? null : String(id);
};

// Questão que já tem cards só volta a gerar quando o aluno pediu mais (maisCards).
export const motivoPulo = (q) => {
  if ((q.avisos ?? []).includes("sem gabarito")) return "sem gabarito";
  if ((q.cardsExistentes ?? []).length > 0 && q.maisCards !== true) return "já tem cards";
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

// Devolve só os lotes NOVOS: questões elegíveis ainda não cobertas por lotes que já têm cards.
export function planejarLotes({ elegiveis, lotesComCards, tamanho = TAMANHO_LOTE }) {
  const cobertas = new Set(lotesComCards.flatMap((l) => l.ids));
  const base = Math.max(0, ...lotesComCards.map((l) => l.numero));
  const novas = elegiveis.filter((q) => !cobertas.has(chaveQuestao(q)));
  return montarLotes(novas, tamanho).map((l) => ({ ...l, numero: base + l.numero }));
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
  existsSync(path.join(dirLotes, `${nomeLote(numero)}.cards.json`));

export function lotesPendentes(dirLotes) {
  return numerosDeLotes(dirLotes).filter((n) => !temCards(dirLotes, n));
}
