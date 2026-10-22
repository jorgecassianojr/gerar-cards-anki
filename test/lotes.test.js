import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { montarLotes, lotesPendentes } from "../scripts/lib/lotes.js";

test("8 por lote, pulando sem gabarito e já no Anki", () => {
  const qs = Array.from({ length: 19 }, (_, i) => ({
    id: String(i), avisos: [],
    ...(i === 3 ? { avisos: ["sem gabarito"] } : {}),
    ...(i === 5 ? { jaNoAnki: true } : {}),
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
  assert.deepEqual(lotesPendentes(dir), [2]);
});

test("diretório inexistente não tem pendentes", () => {
  assert.deepEqual(lotesPendentes(path.join(tmpdir(), "nao-existe-xyz")), []);
});
