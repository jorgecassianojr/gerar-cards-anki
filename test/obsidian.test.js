import { test } from "node:test";
import assert from "node:assert/strict";
import { pastasObsidian, anotarPastas, disciplinasSemPasta } from "../scripts/lib/obsidian.js";

const LTE = "Legislação Tributária dos Estados e do Distrito Federal";
const pastas = { CASP: "CASP", "Contabilidade Pública": "CASP", Informática: "TI", [LTE]: ["Auditoria NFE", "ICMS", "LTE Geral"] };
const subpastas = ["CASP", "Direito Constitucional", "Direito Administrativo", "TI", "Economia", "Auditoria NFE", "ICMS"];

test("disciplina igual a uma subpasta do cofre acha a pasta sem chave no config", () => {
  assert.deepEqual(pastasObsidian("Economia", { pastas, subpastas }), ["Economia"]);
});

test("apelido em pastas vale antes da subpasta", () => {
  assert.deepEqual(pastasObsidian("Contabilidade Pública", { pastas, subpastas }), ["CASP"]);
  assert.deepEqual(pastasObsidian("Informática", { pastas, subpastas }), ["TI"]);
});

test("apelido com lista devolve as pastas que existem no cofre, na ordem", () => {
  assert.deepEqual(pastasObsidian(LTE, { pastas, subpastas }), ["Auditoria NFE", "ICMS"]);
});

test("trecho antes de ' - ' acha a pasta", () => {
  assert.deepEqual(pastasObsidian("TI - Redes de Computadores", { pastas, subpastas }), ["TI"]);
});

test("trecho antes do parêntese acha a pasta", () => {
  assert.deepEqual(pastasObsidian("Direito Constitucional (CF/1988 e Doutrina)", { pastas, subpastas }), ["Direito Constitucional"]);
  assert.deepEqual(pastasObsidian("Direito Administrativo (Doutrina e Leis Federais)", { pastas, subpastas }), ["Direito Administrativo"]);
});

test("sem correspondência, ou sem disciplina, devolve lista vazia", () => {
  assert.deepEqual(pastasObsidian("Legislação Tributária Federal", { pastas, subpastas }), []);
  assert.deepEqual(pastasObsidian("Economia e Finanças Públicas", { pastas, subpastas }), []);
  assert.deepEqual(pastasObsidian(null, { pastas, subpastas }), []);
});

test("apelido que aponta para pasta inexistente no cofre não vale", () => {
  assert.deepEqual(pastasObsidian("Informática", { pastas, subpastas: ["CASP"] }), []);
});

test("anotarPastas devolve cópias com pastasObsidian e não muda as originais", () => {
  const questoes = [{ id: "1", disciplina: "TI - Redes" }, { id: "2", disciplina: "Legislação Tributária Federal" }];
  const anotadas = anotarPastas(questoes, { pastas, subpastas });
  assert.deepEqual(anotadas.map((q) => q.pastasObsidian), [["TI"], []]);
  assert.equal("pastasObsidian" in questoes[0], false);
});

test("anotarPastas troca o campo antigo pastaObsidian pelo novo", () => {
  const [q] = anotarPastas([{ id: "1", disciplina: "TI - Redes", pastaObsidian: "TI" }], { pastas, subpastas });
  assert.equal("pastaObsidian" in q, false);
  assert.deepEqual(q.pastasObsidian, ["TI"]);
});

test("disciplinasSemPasta conta as questões por disciplina sem pasta", () => {
  const anotadas = [
    { disciplina: "Legislação Tributária Federal", pastasObsidian: [] },
    { disciplina: "Legislação Tributária Federal", pastasObsidian: [] },
    { disciplina: null, pastasObsidian: [] },
    { disciplina: "TI - Redes", pastasObsidian: ["TI"] },
  ];
  assert.deepEqual(disciplinasSemPasta(anotadas), [{ disciplina: "Legislação Tributária Federal", questoes: 2 }]);
});
