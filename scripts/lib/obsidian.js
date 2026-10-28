import { existsSync, readdirSync } from "node:fs";

// Nomes a tentar, nesta ordem: a disciplina inteira, o trecho antes de " - " e o trecho antes de " (".
// "TI - Redes de Computadores" → "TI"; "Direito Constitucional (CF/1988 e Doutrina)" → "Direito Constitucional".
const candidatos = (disciplina) => [
  disciplina,
  disciplina.split(" - ")[0],
  disciplina.split(" (")[0],
].map((s) => s.trim()).filter((s, i, todos) => s && todos.indexOf(s) === i);

/**
 * Subpastas do cofre para a disciplina: um apelido de "pastas" (config/obsidian.json; uma pasta ou uma
 * lista, para disciplina do TEC que cobre mais de uma pasta) ou a subpasta do cofre com o mesmo nome.
 * Só vale pasta que existe no cofre.
 * @param {string|null} disciplina
 * @param {{pastas: Record<string, string|string[]>, subpastas: string[]}} cofre
 * @returns {string[]}
 */
export function pastasObsidian(disciplina, { pastas, subpastas }) {
  if (!disciplina) return [];
  for (const nome of candidatos(disciplina)) {
    const achadas = [pastas[nome] ?? nome].flat().filter((p) => subpastas.includes(p));
    if (achadas.length > 0) return achadas;
  }
  return [];
}

// pastaObsidian (string) é o campo da versão anterior: sai para não confundir o subagente.
export const anotarPastas = (questoes, cofre) =>
  questoes.map(({ pastaObsidian, ...q }) => ({ ...q, pastasObsidian: pastasObsidian(q.disciplina ?? null, cofre) }));

/** Disciplinas (não nulas) sem pasta, com quantas questões cada uma tem. */
export function disciplinasSemPasta(anotadas) {
  const contagem = new Map();
  for (const q of anotadas) {
    if (q.disciplina && q.pastasObsidian.length === 0) contagem.set(q.disciplina, (contagem.get(q.disciplina) ?? 0) + 1);
  }
  return [...contagem].map(([disciplina, questoes]) => ({ disciplina, questoes }));
}

/** Subpastas do primeiro nível do cofre (só leitura), ou null se o cofre não existe. */
export function listarSubpastas(cofre) {
  if (!cofre || !existsSync(cofre)) return null;
  return readdirSync(cofre, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
}
