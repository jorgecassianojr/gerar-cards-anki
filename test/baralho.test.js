import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { escolherBaralho } from "../scripts/lib/baralho.js";

const B = JSON.parse(readFileSync(fileURLToPath(new URL("./fixtures/baralhos.json", import.meta.url)), "utf8")).baralhos;

test("regra 1: nome igual à disciplina, sem acento", () => assert.equal(escolherBaralho("direito tributario", null, B), "Direito Tributário"));
test("regra 2: prefixo antes de ' - '", () => assert.equal(escolherBaralho("TI - Redes de Computadores", null, B), "TI"));
test("regra 3: sugestão exata", () => assert.equal(escolherBaralho("Contabilidade Pública", "CASP", B), "CASP"));
test("regra 3 ignora sugestão fora da lista ou Padrão", () => { assert.equal(escolherBaralho("Contabilidade Pública", "Casp", B), "Contabilidade Pública"); assert.equal(escolherBaralho("Contabilidade Pública", "Padrão", B), "Contabilidade Pública"); });
test("regra 4: nome da disciplina", () => assert.equal(escolherBaralho("Matemática Financeira", null, B), "Matemática Financeira"));
test("regra 5: sem disciplina fica vazio", () => assert.equal(escolherBaralho(null, "TI", B), "TI"));
test("sem disciplina nem sugestão", () => assert.equal(escolherBaralho(null, null, B), ""));
test("disciplina genérica é tratada como ausente", () => assert.equal(escolherBaralho("Padrão", null, B), ""));
