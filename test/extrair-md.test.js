import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extrairMarkdown } from "../scripts/lib/extrair-md.js";

const md = readFileSync(new URL("./fixtures/caderno.md", import.meta.url), "utf8");

const qs = extrairMarkdown(md);
test("7 questões", () => assert.equal(qs.length, 7));
test("Q1 cabeçalho e alternativas", () => { const q = qs[0]; assert.equal(q.id, "1001"); assert.equal(q.numero, 1); assert.equal(q.link, "https://www.tecconcursos.com.br/questoes/1001"); assert.equal(q.disciplina, "TI - Redes de Computadores"); assert.equal(q.assunto, "Topologias de Redes"); assert.equal(q.tipo, "multipla"); assert.equal(q.gabarito, "B"); assert.equal(q.armadilha, "E"); assert.equal(q.enunciado, "Enunciado da primeira questão."); assert.deepEqual(q.alternativas.map(a => a.letra), ["B", "E"]); assert.equal(q.alternativas[0].texto, "Primeira alternativa B"); assert.ok(q.alternativas[0].correta); assert.ok(!q.alternativas[1].correta); });
test("Q2 certo/errado com comentário", () => { const q = qs[1]; assert.equal(q.tipo, "certo_errado"); assert.equal(q.gabarito, "E"); assert.equal(q.armadilha, "C"); assert.equal(q.comentario, "ERRADO. Texto do professor."); });
test("Q3 sem gabarito", () => { const q = qs[2]; assert.equal(q.gabarito, null); assert.deepEqual(q.alternativas, []); assert.ok(q.avisos.includes("sem gabarito")); assert.equal(q.comentario, null); });
test("Q4 tabela e imagem", () => { const q = qs[3]; assert.ok(q.enunciado.includes("Porta\tServiço\n80\tHTTP")); assert.ok(!q.enunciado.includes("---")); assert.ok(!q.enunciado.includes("⚠")); assert.equal(q.imagensOmitidas, 1); assert.ok(q.avisos.includes("imagem no enunciado")); assert.equal(q.armadilha, "D"); });
test("Q5 sem disciplina", () => { const q = qs[4]; assert.equal(q.numero, 5); assert.equal(q.id, "1005"); assert.equal(q.disciplina, null); assert.equal(q.assunto, null); assert.ok(q.avisos.includes("sem disciplina")); });
test("Q6 lê gabarito D e armadilha B", () => { const q = qs[5]; assert.equal(q.gabarito, "D"); assert.equal(q.armadilha, "B"); });
test("Q7 múltipla escolha com letras C e E não é certo_errado", () => { const q = qs[6]; assert.equal(q.tipo, "multipla"); assert.equal(q.gabarito, "C"); assert.equal(q.armadilha, "E"); assert.equal(q.assunto, "Arquitetura de Data Warehouse"); });
test("Markdown que não é da extensão lança erro", () => assert.throws(() => extrairMarkdown("# oi\n\ntexto"), /formato não reconhecido/));

const sintetico = [
  "## Questão 9 — Disc › Ass",
  "",
  "A Questão 9, de Disc › Ass, tem gabarito **A** e corresponde a [#9](https://www.tecconcursos.com.br/questoes/9) no TEC Concursos.",
  "",
  "### Enunciado",
  "",
  "Texto **forte** e *itálico* e _outro_ com 2*3*4 e snake_case_x.",
  "",
  "",
  "Segunda linha [imagem]",
  "",
  "### Alternativas",
  "",
  "- **A)** linha um",
  "  continuação [imagem omitida: x](https://x/y.png) (gabarito correto ✓)",
  "- **B)** outra (gabarito incorreto ✗)",
  "",
  "> ⚠ Uma ou mais alternativas contêm imagens omitidas.",
  "",
  "### Comentário do professor",
  "",
  "Comentário.",
  "",
  "> **Lei X**",
  ">",
  "> Art. 1º Texto da lei.",
  "",
  "> ⚠ O comentário do professor contém imagem(ns) omitida(s).",
].join("\n");

test("conversão de marcação, imagens e continuação de alternativa", () => {
  const [q] = extrairMarkdown(sintetico);
  assert.equal(q.enunciado, "Texto <b>forte</b> e <i>itálico</i> e <i>outro</i> com 2*3*4 e snake_case_x.\n\nSegunda linha [imagem]");
  assert.equal(q.alternativas[0].texto, "linha um\ncontinuação [imagem]");
  assert.equal(q.alternativas[1].texto, "outra");
  assert.equal(q.imagensOmitidas, 2);
  assert.equal(q.comentario, "Comentário.\n\n<b>Lei X</b>\n\nArt. 1º Texto da lei.");
});
