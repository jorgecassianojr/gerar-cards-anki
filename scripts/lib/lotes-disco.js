import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chaveQuestao, planejarLotes, nomeLote, numerosDeLotes, temCards } from "./lotes.js";

export function lerLotesComCards(dirLotes) {
  return numerosDeLotes(dirLotes)
    .filter((n) => temCards(dirLotes, n))
    .map((n) => {
      const lote = JSON.parse(readFileSync(path.join(dirLotes, `${nomeLote(n)}.json`), "utf8"));
      return { numero: n, ids: lote.questoes.map(chaveQuestao) };
    });
}

// Mantém lotes com .cards.json, apaga os sem cards e grava os lotes novos.
export function gravarLotes(dirLotes, elegiveis) {
  mkdirSync(dirLotes, { recursive: true });
  const mantidos = lerLotesComCards(dirLotes);
  for (const n of numerosDeLotes(dirLotes)) {
    if (!temCards(dirLotes, n)) rmSync(path.join(dirLotes, `${nomeLote(n)}.json`));
  }
  const novos = planejarLotes({ elegiveis, lotesComCards: mantidos });
  for (const lote of novos) {
    writeFileSync(path.join(dirLotes, `${nomeLote(lote.numero)}.json`), JSON.stringify(lote, null, 2));
  }
  return { mantidos: mantidos.length, novos: novos.length };
}
