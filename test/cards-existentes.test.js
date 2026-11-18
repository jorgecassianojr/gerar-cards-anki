import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { textoPlano, parecidas, juntarCards, lerHistorico } from "../scripts/lib/cards-existentes.js";

const criados = [];
after(() => criados.forEach((d) => rmSync(d, { recursive: true, force: true })));

test("textoPlano tira tags e marcas e junta espaços", () => {
  assert.equal(textoPlano("O <b>anel</b> é <errado>redundante</errado>.<br>Fim"), "O anel é redundante. Fim");
  assert.equal(textoPlano(null), "");
});

test("textoPlano mantém < e > escritos como entidade", () => {
  assert.equal(textoPlano("o teste <b>C4&lt;&gt;&quot;D&quot;</b>"), 'o teste C4<>"D"');
  assert.equal(textoPlano("filtro <b>p.valor &lt; ALL</b> (SELECT AVG(valor))"), "filtro p.valor < ALL (SELECT AVG(valor))");
  assert.equal(textoPlano("Lift &gt; 1"), "Lift > 1");
});

test("parecidas: igual depois de normalizar caixa, acento, pontuação e tags", () => {
  assert.ok(parecidas("A topologia em <b>anel</b> é redundante.", "a topologia em ANEL e redundante"));
});

test("parecidas: quase igual (uma palavra trocada numa frase longa) conta", () => {
  assert.ok(parecidas(
    "Na topologia em estrela todos os nós se ligam a um concentrador central único da rede local",
    "Na topologia em estrela todos os nós se ligam a um concentrador central único da rede corporativa",
  ));
});

test("parecidas: pergunta sobre outro ponto não conta; vazio nunca conta", () => {
  assert.ok(!parecidas("A topologia em anel é redundante.", "Qual topologia usa um nó central?"));
  assert.ok(!parecidas("", ""));
  assert.ok(!parecidas("Algo.", ""));
});

test("juntarCards remove repetidos pela pergunta, mantendo a primeira origem", () => {
  const anki = [{ origem: "anki", pergunta: "O anel é redundante.", resposta: "Errado", explicacao: "x" }];
  const local = [
    { origem: "caderno A", pergunta: "O <b>anel</b> é redundante.", resposta: "Errado", explicacao: "x" },
    { origem: "caderno A", pergunta: "Qual topologia usa nó central?", resposta: "Estrela", explicacao: "y" },
  ];
  assert.deepEqual(juntarCards(anki, local).map((c) => c.origem), ["anki", "caderno A"]);
});

function trabalho(cadernos) {
  const raiz = mkdtempSync(path.join(tmpdir(), "historico-"));
  criados.push(raiz);
  for (const [nome, arquivos] of Object.entries(cadernos)) {
    const dir = path.join(raiz, nome, "lotes");
    mkdirSync(dir, { recursive: true });
    for (const [arquivo, conteudo] of Object.entries(arquivos)) {
      writeFileSync(path.join(dir, arquivo), typeof conteudo === "string" ? conteudo : JSON.stringify(conteudo));
    }
  }
  return raiz;
}

const cardsDe = (id, pergunta) => ({ questoes: [{ id, numero: 1, baralho: "TI", cards: [
  { tipo: "certo_errado", pergunta, resposta: "Errado", explicacao: "Falso: <errado>x</errado>." },
] }] });

test("lerHistorico junta os cards de outros cadernos por id e ignora o caderno atual", () => {
  const raiz = trabalho({
    antigo: { "lote-01.json": {}, "lote-01.cards.json": cardsDe("100", "O <b>anel</b> é redundante.") },
    outro: { "lote-03.cards.json": cardsDe("100", "Outra afirmação.") },
    atual: { "lote-01.cards.json": cardsDe("100", "Do caderno atual.") },
  });
  const { porId, ilegiveis } = lerHistorico(raiz, "atual");
  assert.deepEqual(ilegiveis, []);
  assert.deepEqual(porId.get("100"), [
    { origem: "caderno antigo", pergunta: "O anel é redundante.", resposta: "Errado", explicacao: "Falso: x." },
    { origem: "caderno outro", pergunta: "Outra afirmação.", resposta: "Errado", explicacao: "Falso: x." },
  ]);
});

test("lerHistorico lista arquivos ilegíveis e ignora questões sem id", () => {
  const semId = { questoes: [{ id: null, numero: 4, cards: [{ pergunta: "Sem id." }] }] };
  const raiz = trabalho({ quebrado: { "lote-01.cards.json": "{nada" }, semid: { "lote-01.cards.json": semId } });
  const { porId, ilegiveis } = lerHistorico(raiz, "atual");
  assert.equal(porId.size, 0);
  assert.equal(ilegiveis.length, 1);
  assert.match(ilegiveis[0], /quebrado/);
});

test("lerHistorico com pasta trabalho inexistente devolve vazio", () => {
  const { porId, ilegiveis } = lerHistorico(path.join(tmpdir(), "nao-existe-historico-xyz"), "atual");
  assert.equal(porId.size, 0);
  assert.deepEqual(ilegiveis, []);
});

test("lerHistorico ignora card nulo sem perder o resto do arquivo", () => {
  const comNulo = { questoes: [{ id: "100", numero: 1, cards: [null, { pergunta: "Vale.", resposta: "Certo", explicacao: "x" }] }, null] };
  const { porId, ilegiveis } = lerHistorico(trabalho({ a: { "lote-01.cards.json": comNulo } }), "atual");
  assert.deepEqual(ilegiveis, []);
  assert.deepEqual(porId.get("100").map((c) => c.pergunta), ["Vale."]);
});
