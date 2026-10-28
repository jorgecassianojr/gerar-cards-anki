import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { montarLotes, lotesPendentes, planejarLotes, motivoPulo, idDaQuestao } from "../scripts/lib/lotes.js";

test("8 por lote, pulando sem gabarito e já com cards", () => {
  const qs = Array.from({ length: 19 }, (_, i) => ({
    id: String(i), avisos: [],
    ...(i === 3 ? { avisos: ["sem gabarito"] } : {}),
    ...(i === 5 ? { cardsExistentes: [{ origem: "anki", pergunta: "P." }] } : {}),
  }));
  const lotes = montarLotes(qs);
  assert.deepEqual(lotes.map(l => l.questoes.length), [8, 8, 1]);
  assert.equal(lotes[0].numero, 1);
  assert.equal(lotes[2].numero, 3);
  assert.equal(lotes[0].questoes[3].id, "4");
});

test("tamanho customizado", () => {
  const qs = Array.from({ length: 5 }, (_, i) => ({ id: String(i), avisos: [] }));
  assert.deepEqual(montarLotes(qs, 2).map(l => l.questoes.length), [2, 2, 1]);
});

test("sem questões elegíveis não gera lotes", () => {
  assert.deepEqual(montarLotes([{ id: "1", avisos: ["sem gabarito"] }]), []);
});

test("lotes pendentes são os sem .cards.json", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "lotes-"));
  for (const f of ["lote-01.json", "lote-01.cards.json", "lote-02.json"]) writeFileSync(path.join(dir, f), "{}");
  try {
    assert.deepEqual(lotesPendentes(dir), [2]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("diretório inexistente não tem pendentes", () => {
  assert.deepEqual(lotesPendentes(path.join(tmpdir(), "nao-existe-xyz")), []);
});

const qsIds = (de, ate) => Array.from({ length: ate - de + 1 }, (_, i) => ({ id: String(de + i), avisos: [] }));
const ids = (de, ate) => qsIds(de, ate).map((q) => q.id);

test("planejarLotes: 2 lotes mantidos e 19 elegíveis geram só o lote 3 com 17-19", () => {
  const novos = planejarLotes({ elegiveis: qsIds(1, 19), lotesComCards: [{ numero: 1, ids: ids(1, 8) }, { numero: 2, ids: ids(9, 16) }] });
  assert.equal(novos.length, 1);
  assert.equal(novos[0].numero, 3);
  assert.deepEqual(novos[0].questoes.map((q) => q.id), ids(17, 19));
});

test("planejarLotes: lote 1 mantido com 1-3 e 6 elegíveis geram o lote 2 com 4-6", () => {
  const novos = planejarLotes({ elegiveis: qsIds(1, 6), lotesComCards: [{ numero: 1, ids: ids(1, 3) }] });
  assert.deepEqual(novos.map((l) => l.numero), [2]);
  assert.deepEqual(novos[0].questoes.map((q) => q.id), ids(4, 6));
});

test("planejarLotes: nada mantido numera a partir de 1", () => {
  assert.deepEqual(planejarLotes({ elegiveis: qsIds(1, 3), lotesComCards: [] }).map((l) => l.numero), [1]);
});

test("planejarLotes: lote mantido no meio não confunde a numeração", () => {
  const novos = planejarLotes({ elegiveis: qsIds(1, 10), lotesComCards: [{ numero: 4, ids: ids(1, 8) }] });
  assert.deepEqual(novos.map((l) => l.numero), [5]);
});

test("planejarLotes: chave por número quando id é null não dá cobertura a outras questões sem id", () => {
  const novos = planejarLotes({
    elegiveis: [{ id: null, numero: 1 }, { id: null, numero: 3 }, { id: null, numero: 4 }],
    lotesComCards: [{ numero: 1, ids: ["n:1"] }],
  });
  assert.deepEqual(novos.map((l) => l.numero), [2]);
  assert.deepEqual(novos[0].questoes.map((q) => q.numero), [3, 4]);
});

test("motivoPulo: questão com cards existentes só entra com maisCards", () => {
  const existente = [{ origem: "anki", pergunta: "P." }];
  assert.equal(motivoPulo({ id: "1", avisos: [], cardsExistentes: existente }), "já tem cards");
  assert.equal(motivoPulo({ id: "1", avisos: [], cardsExistentes: existente, maisCards: true }), null);
  assert.equal(motivoPulo({ id: "1", avisos: [], cardsExistentes: [] }), null);
  assert.equal(motivoPulo({ id: "1", avisos: ["sem gabarito"], cardsExistentes: existente, maisCards: true }), "sem gabarito");
});

test("idDaQuestao: usa o id, senão o número do link, senão null", () => {
  assert.equal(idDaQuestao({ id: "3989935", link: null }), "3989935");
  assert.equal(idDaQuestao({ id: null, link: "https://www.tecconcursos.com.br/questoes/1975582?x=1" }), "1975582");
  assert.equal(idDaQuestao({ id: null, link: null }), null);
  assert.equal(idDaQuestao({ id: null, link: "https://exemplo.com/sem-numero" }), null);
});

test("idDaQuestao devolve sempre texto, mesmo com id numérico", () => {
  assert.equal(idDaQuestao({ id: 3989935, link: null }), "3989935");
});
