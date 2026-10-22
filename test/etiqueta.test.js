import { test } from "node:test";
import assert from "node:assert/strict";
import { etiquetaAssunto } from "../scripts/lib/etiqueta.js";

test("monta Matéria::Assunto com _", () => assert.equal(etiquetaAssunto("TI - Redes de Computadores", "Topologias de Redes"), "TI_-_Redes_de_Computadores::Topologias_de_Redes"));
test("sem disciplina e assunto fica vazia", () => assert.equal(etiquetaAssunto(null, null), ""));
test("acima de 80 caracteres perde parênteses do assunto", () => assert.equal(etiquetaAssunto("TI - Ciência de Dados e Inteligência Artificial", "Governança e Qualidade de Dados (DAMA-DMBOK e Conceitos Relacionados)"), "TI_-_Ciência_de_Dados_e_Inteligência_Artificial::Governança_e_Qualidade_de_Dados"));
