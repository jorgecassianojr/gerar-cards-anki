import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extrairHtml } from "../scripts/lib/extrair-html.js";

const html = readFileSync(new URL("./fixtures/caderno.html", import.meta.url), "utf8");

const qs = extrairHtml(html);
test("7 questões", () => assert.equal(qs.length, 7));
test("Q1 cabeçalho e alternativas", () => { const q = qs[0]; assert.equal(q.id, "1001"); assert.equal(q.numero, 1); assert.equal(q.link, "https://www.tecconcursos.com.br/questoes/1001"); assert.equal(q.disciplina, "TI - Redes de Computadores"); assert.equal(q.assunto, "Topologias de Redes"); assert.equal(q.tipo, "multipla"); assert.equal(q.gabarito, "B"); assert.equal(q.armadilha, "E"); assert.deepEqual(q.alternativas.map(a => a.letra), ["B", "E"]); assert.ok(!q.alternativas[0].texto.includes("gabarito correto")); });
test("Q2 certo/errado com comentário", () => { const q = qs[1]; assert.equal(q.tipo, "certo_errado"); assert.equal(q.gabarito, "E"); assert.equal(q.armadilha, "C"); assert.equal(q.comentario, "ERRADO. Texto do professor.\n\n[imagem]"); });
test("Q3 sem gabarito", () => { const q = qs[2]; assert.equal(q.gabarito, null); assert.ok(q.avisos.includes("sem gabarito")); });
test("Q4 tabela e imagem", () => { const q = qs[3]; assert.ok(q.enunciado.includes("\t")); assert.equal(q.imagensOmitidas, 1); assert.ok(q.avisos.includes("imagem no enunciado")); assert.equal(q.armadilha, "D"); });
test("Q5 sem disciplina", () => { const q = qs[4]; assert.equal(q.disciplina, null); assert.equal(q.assunto, null); assert.ok(q.avisos.includes("sem disciplina")); });
test("Q6 p sem fechar não vaza para a alternativa", () => { const q = qs[5]; assert.equal(q.gabarito, "D"); assert.ok(!q.alternativas[0].texto.includes(q.enunciado.slice(0, 20))); });
test("Q7 múltipla escolha com letras C e E não é certo_errado", () => { const q = qs[6]; assert.equal(q.tipo, "multipla"); assert.equal(q.gabarito, "C"); assert.equal(q.armadilha, "E"); });
test("formato antigo, sem atributos depois da classe, continua lido", () => {
  const antigo = html
    .replace(/<div class="questao"[^>]*>/g, '<div class="questao">')
    .replace(/<ul class="questao-enunciado-alternativas"[^>]*>/g, '<ul class="questao-enunciado-alternativas">')
    .replace(/<div class="ec-comentario"[^>]*>/g, '<div class="ec-comentario">');
  const q = extrairHtml(antigo);
  assert.equal(q.length, 7);
  assert.equal(q[0].gabarito, "B");
  assert.equal(q[1].comentario, "ERRADO. Texto do professor.\n\n[imagem]");
});
test("HTML que não é da extensão lança erro", () => assert.throws(() => extrairHtml("<html><body>oi</body></html>"), /formato não reconhecido/));
