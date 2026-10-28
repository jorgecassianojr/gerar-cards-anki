import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validarCaderno } from "../scripts/lib/validar-cards.js";

const BARALHOS = ["Direito::Penal", "Direito::Civil"];

const certoErrado = (extra = {}) => ({
  tipo: "certo_errado",
  pergunta: "O prazo é de dez dias.",
  resposta: "Certo",
  explicacao: "Porque a lei diz assim.",
  ...extra,
});
const aberta = (extra = {}) => ({
  tipo: "aberta",
  pergunta: "Qual é o prazo previsto?",
  resposta: "Dez dias.",
  explicacao: "Prazo legal.",
  ...extra,
});

const questaoCards = (id, numero, extra = {}) => ({
  id,
  numero,
  baralho: "Direito::Penal",
  cards: [
    certoErrado({ pergunta: `Pergunta CE ${id}.` }),
    aberta({ pergunta: `Pergunta aberta ${id}?` }),
  ],
  ...extra,
});

const lote = (numero = 1) => ({
  numero,
  questoes: [
    { id: "100", numero: 1 },
    { id: "200", numero: 2 },
  ],
});

const entrada = (cards, opcoes = {}) => ({
  lotes: [lote()],
  cards: new Map([[1, cards]]),
  baralhos: BARALHOS,
  ...opcoes,
});

const cardsValido = () => ({ questoes: [questaoCards("100", 1), questaoCards("200", 2)] });

// Substitui um card da primeira questão e valida.
const comCard = (card, indice = 0) => {
  const cards = cardsValido();
  cards.questoes[0].cards[indice] = card;
  return validarCaderno(entrada(cards));
};

const exigeUnico = (problemas, prefixo) => {
  assert.equal(problemas.length, 1, JSON.stringify(problemas));
  assert.match(problemas[0].problema, prefixo);
};

test("cards válidos (2 questões, 2 cards cada) não geram problemas", () => {
  assert.deepEqual(validarCaderno(entrada(cardsValido())), []);
});

test("lote sem cards.json", () => {
  const p = validarCaderno(entrada(null));
  exigeUnico(p, /^lote sem cards\.json/);
  assert.equal(p[0].questao, null);
  assert.equal(p[0].lote, 1);
});

test("cards.json inválido: formato do topo errado", () => {
  for (const ruim of [[], "texto", { questoes: "x" }, {}]) {
    const p = validarCaderno(entrada(ruim));
    exigeUnico(p, /^cards\.json inválido/);
    assert.equal(p[0].questao, null);
  }
});

test("questão ausente no lote", () => {
  const cards = { questoes: [questaoCards("100", 1)] };
  const p = validarCaderno(entrada(cards));
  exigeUnico(p, /^questão ausente no lote/);
  assert.equal(p[0].questao, "200");
});

test("questão repetida", () => {
  const cards = cardsValido();
  cards.questoes.push(questaoCards("100", 1));
  const p = validarCaderno(entrada(cards));
  assert.match(p[0].problema, /^questão repetida/);
  assert.equal(p[0].questao, "100");
});

test("questão fora do lote", () => {
  const cards = cardsValido();
  cards.questoes.push(questaoCards("999", 3));
  const p = validarCaderno(entrada(cards));
  exigeUnico(p, /^questão fora do lote/);
  assert.equal(p[0].questao, "999");
});

test("casamento por número quando o id é null", () => {
  const lotes = [{ numero: 1, questoes: [{ id: null, numero: 7 }] }];
  const cards = { questoes: [questaoCards(null, 7)] };
  assert.deepEqual(validarCaderno({ lotes, cards: new Map([[1, cards]]), baralhos: BARALHOS }), []);
});

test("menos de 2 cards", () => {
  const cards = cardsValido();
  cards.questoes[0].cards = [certoErrado()];
  const p = validarCaderno(entrada(cards));
  assert.match(p[0].problema, /^menos de 2 cards/);
});

test("mais de 4 cards", () => {
  const cards = cardsValido();
  cards.questoes[0].cards = [
    certoErrado({ pergunta: "A." }),
    certoErrado({ pergunta: "B." }),
    aberta({ pergunta: "C?" }),
    aberta({ pergunta: "D?" }),
    aberta({ pergunta: "E?" }),
  ];
  exigeUnico(validarCaderno(entrada(cards)), /^mais de 4 cards/);
});

test("sem card certo_errado", () => {
  const cards = cardsValido();
  cards.questoes[0].cards = [aberta({ pergunta: "A?" }), aberta({ pergunta: "B?" })];
  exigeUnico(validarCaderno(entrada(cards)), /^sem card certo_errado/);
});

test("sem card aberta", () => {
  const cards = cardsValido();
  cards.questoes[0].cards = [certoErrado({ pergunta: "A." }), certoErrado({ pergunta: "B." })];
  exigeUnico(validarCaderno(entrada(cards)), /^sem card aberta/);
});

test("tipo inválido", () => {
  const cards = cardsValido();
  cards.questoes[0].cards.push(aberta({ tipo: "cloze", pergunta: "Outra?" }));
  exigeUnico(validarCaderno(entrada(cards)), /^tipo inválido/);
});

for (const resposta of ["Certo.", "CERTO", "<b>Certo</b>", " Certo"]) {
  test(`resposta de certo_errado ${JSON.stringify(resposta)} não é exatamente Certo ou Errado`, () => {
    exigeUnico(comCard(certoErrado({ resposta })), /^resposta de certo_errado não é exatamente Certo ou Errado/);
  });
}

test("resposta Errado é aceita", () => {
  assert.deepEqual(comCard(certoErrado({ resposta: "Errado" })), []);
});

test("pergunta de certo_errado termina em ?", () => {
  exigeUnico(comCard(certoErrado({ pergunta: "O prazo é de dez dias? " })), /^pergunta de certo_errado termina em \?/);
});

test("pergunta de aberta não termina em ?", () => {
  exigeUnico(comCard(aberta({ pergunta: "Diga o prazo." }), 1), /^pergunta de aberta não termina em \?/);
});

test("pergunta de aberta com ? seguido de tag de fechamento é aceita", () => {
  assert.deepEqual(comCard(aberta({ pergunta: "Qual o <b>prazo?</b>" }), 1), []);
});

test("campo vazio: cada campo, inclusive não string", () => {
  exigeUnico(comCard(certoErrado({ pergunta: "   " })), /^campo vazio: pergunta/);
  exigeUnico(comCard(certoErrado({ resposta: "" })), /^campo vazio: resposta/);
  exigeUnico(comCard(certoErrado({ explicacao: "" })), /^campo vazio: explicacao/);
  exigeUnico(comCard(certoErrado({ explicacao: 5 })), /^campo vazio: explicacao/);
});

test("TAB no campo", () => {
  exigeUnico(comCard(certoErrado({ explicacao: "a\tb" })), /^TAB no campo explicacao/);
});

test("marcação proibida em cada forma", () => {
  const casos = [
    "texto **negrito**",
    "## título",
    "veja [aqui](http://x.com)",
    "<span>x</span>",
    "<div>x</div>",
    "<h1>x</h1>",
    '<a href="x">x</a>',
    "<img src=x>",
    "<script>x</script>",
    '<b style="color:red">x</b>',
    "texto style=x",
    "texto class=x",
  ];
  for (const explicacao of casos) {
    const p = comCard(certoErrado({ explicacao }));
    assert.match(p[0].problema, /^marcação proibida em explicacao: /, explicacao);
  }
});

test("marcação permitida não gera problema", () => {
  const explicacao = "<b>a</b> <i>b</i><br>c<br/>d <errado>x</errado> <certo>y</certo> <ul><li>z</li></ul> a < b";
  assert.deepEqual(comCard(certoErrado({ explicacao })), []);
});

test("tag sem fechar", () => {
  exigeUnico(comCard(certoErrado({ explicacao: "<b>abre e não fecha" })), /^tag sem fechar em explicacao: b/);
});

test("pergunta faz referência à questão", () => {
  const p = comCard(aberta({ pergunta: "Segundo A Alternativa correta, qual o prazo?" }), 1);
  exigeUnico(p, /^pergunta faz referência à questão: "a alternativa"/);
  for (const frase of ["a questão", "o item acima", "como vimos", "desta questão"]) {
    const q = comCard(aberta({ pergunta: `Sobre ${frase}, qual o prazo?` }), 1);
    assert.match(q[0].problema, /^pergunta faz referência à questão/, frase);
  }
});

test("referência só por palavra inteira: termos jurídicos legítimos passam", () => {
  assert.deepEqual(comCard(aberta({ pergunta: "Qual a pena alternativa prevista para o crime?" }), 1), []);
  assert.deepEqual(comCard(certoErrado({ pergunta: "Uma questão de ordem suspende o julgamento." })), []);
  assert.deepEqual(comCard(aberta({ pergunta: "O que é questão prejudicial?" }), 1), []);
});

test("referência é pega com espaço não separável e caixa diferente", () => {
  exigeUnico(comCard(aberta({ pergunta: "Conforme a  Alternativa C, qual o prazo?" }), 1), /^pergunta faz referência à questão: "a alternativa"/);
  exigeUnico(comCard(aberta({ pergunta: "Conforme a alternativa C, qual o prazo?" }), 1), /^pergunta faz referência à questão/);
});

test("marcação: <B> maiúsculo, <br /> e entidades escapadas são aceitos", () => {
  assert.deepEqual(comCard(certoErrado({ explicacao: "<B>a</B> x<br />y" })), []);
  assert.deepEqual(comCard(certoErrado({ explicacao: "&lt;span&gt; é texto" })), []);
});

test("tag sem fechar: td dentro de tabela", () => {
  exigeUnico(comCard(certoErrado({ explicacao: "<table><tr><td>x</tr></table>" })), /^tag sem fechar em explicacao: td/);
});

test("baralho fora da lista", () => {
  const cards = cardsValido();
  cards.questoes[0].baralho = "Outro";
  exigeUnico(validarCaderno(entrada(cards)), /^baralho fora da lista/);
});

test("baralho vazio é aceito", () => {
  const cards = cardsValido();
  cards.questoes[0].baralho = "";
  assert.deepEqual(validarCaderno(entrada(cards)), []);
});

test("baralho é Padrão", () => {
  for (const nome of ["Padrão", "padrao", "DEFAULT", "Default"]) {
    const cards = cardsValido();
    cards.questoes[0].baralho = nome;
    exigeUnico(validarCaderno(entrada(cards)), /^baralho é Padrão/);
  }
});

test("pergunta duplicada no caderno, entre lotes, na segunda ocorrência", () => {
  const lotes = [lote(1), { numero: 2, questoes: [{ id: "300", numero: 1 }] }];
  const dup = {
    questoes: [
      {
        ...questaoCards("300", 1),
        cards: [certoErrado({ pergunta: " Pergunta CE 100. " }), aberta({ pergunta: "Outra?" })],
      },
    ],
  };
  const p = validarCaderno({
    lotes,
    cards: new Map([[1, cardsValido()], [2, dup]]),
    baralhos: BARALHOS,
  });
  exigeUnico(p, /^pergunta duplicada no caderno/);
  assert.equal(p[0].lote, 2);
  assert.equal(p[0].questao, "300");
});

test("pergunta repete card existente da questão (igual ou quase igual)", () => {
  const existentes = [{ origem: "anki", pergunta: "<b>Pergunta</b> CE 100", resposta: "Certo", explicacao: "x" }];
  const p = validarCaderno(entrada(cardsValido(), {
    lotes: [{ numero: 1, questoes: [{ id: "100", numero: 1, cardsExistentes: existentes, maisCards: true }, { id: "200", numero: 2 }] }],
  }));
  exigeUnico(p, /^pergunta repete card existente/);
  assert.equal(p[0].questao, "100");
});

test("card existente de outra questão ou sobre outro ponto não é problema", () => {
  const existentes = [{ origem: "anki", pergunta: "Qual é a pena do crime de peculato?", resposta: "x", explicacao: "x" }];
  const p = validarCaderno(entrada(cardsValido(), {
    lotes: [{ numero: 1, questoes: [{ id: "100", numero: 1, cardsExistentes: existentes, maisCards: true }, { id: "200", numero: 2, cardsExistentes: [{ origem: "anki", pergunta: "Pergunta CE 100." }] }] }],
  }));
  assert.deepEqual(p, []);
});

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const criados = [];
after(() => criados.forEach((d) => rmSync(d, { recursive: true, force: true })));

function rodarCli(cards) {
  const base = mkdtempSync(path.join(tmpdir(), "validar-"));
  criados.push(base);
  const dirLotes = path.join(base, "trabalho", "x", "lotes");
  mkdirSync(dirLotes, { recursive: true });
  mkdirSync(path.join(base, "config"));
  writeFileSync(path.join(base, "config", "baralhos.json"), JSON.stringify({ atualizadoEm: "2026-01-01", baralhos: BARALHOS }));
  writeFileSync(path.join(dirLotes, "lote-01.json"), JSON.stringify(lote()));
  if (cards !== undefined) writeFileSync(path.join(dirLotes, "lote-01.cards.json"), cards);
  return spawnSync(process.execPath, [path.join(RAIZ, "scripts", "validar.js"), path.join(base, "trabalho", "x")], {
    encoding: "utf8",
    env: { ...process.env, ANKI_CONFIG_DIR: path.join(base, "config") },
  });
}

test("CLI: cards válidos → ok e código 0", () => {
  const r = rodarCli(JSON.stringify(cardsValido()));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), "ok: 2 questões, 4 cards");
});

test("CLI: problema → linha formatada e código 1", () => {
  const cards = cardsValido();
  cards.questoes[0].cards[0].resposta = "Certo.";
  const r = rodarCli(JSON.stringify(cards));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^lote 01 • #100 • resposta de certo_errado não é exatamente Certo ou Errado/m);
});

test("CLI: JSON quebrado → cards.json inválido; arquivo ausente → lote sem cards.json", () => {
  const ruim = rodarCli("{ nao e json");
  assert.equal(ruim.status, 1);
  assert.match(ruim.stdout, /^lote 01 • #sem-id • cards\.json inválido/m);
  const ausente = rodarCli(undefined);
  assert.equal(ausente.status, 1);
  assert.match(ausente.stdout, /lote sem cards\.json/);
});

test("CLI: diretório inexistente → código 2", () => {
  const r = spawnSync(process.execPath, [path.join(RAIZ, "scripts", "validar.js"), path.join(tmpdir(), "nao-existe-xyz")], { encoding: "utf8" });
  assert.equal(r.status, 2);
});
