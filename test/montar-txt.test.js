import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { extrairHtml } from "../scripts/lib/extrair-html.js";
import { montarTxt } from "../scripts/lib/montar-txt.js";
import { CABECALHO_ANKI, lerTxtAnki } from "../scripts/lib/csv-anki.js";
import { motivoPulo } from "../scripts/lib/lotes.js";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_FIXA = path.join(aqui, "fixtures");
const criados = [];
after(() => criados.forEach((d) => rmSync(d, { recursive: true, force: true })));
const script = path.join(aqui, "..", "scripts", "montar.js");
const BARALHOS = ["TI", "Direito Administrativo"];
const SPAN_ERRADO = '<span style="color: rgb(231, 76, 60);"><b><strike>x</strike></b></span>';

const todas = extrairHtml(readFileSync(path.join(aqui, "fixtures", "caderno.html"), "utf8"));
const elegiveis = todas.filter((q) => motivoPulo(q) === null);
const lotes = [{ numero: 1, questoes: elegiveis }];

const card = (tipo, pergunta, resposta, explicacao) => ({ tipo, pergunta, resposta, explicacao });
function cardsDe(q) {
  const lista = q.numero === 1
    ? [card("certo_errado", "A topologia em anel é redundante.", "Errado", "Falso: <errado>x</errado> e \"aspas\"\ncom quebra."),
       card("aberta", "Qual topologia usa nó central?", "Estrela", "O hub concentra.")]
    : [card("certo_errado", `Afirmação ${q.numero}.`, "Certo", "Explicação."), card("aberta", `Pergunta ${q.numero}?`, "Resposta.", "Explicação.")];
  return { id: q.id, numero: q.numero, baralho: q.numero === 1 ? "TI" : "", cards: lista };
}
const arquivoCards = { questoes: elegiveis.map(cardsDe) };
const cards = new Map([[1, arquivoCards]]);

const gerar = () => montarTxt({ questoes: todas, cards, lotes, baralhos: BARALHOS });

test("txt começa com o cabeçalho e tem uma linha por card", () => {
  const { txt, totais } = gerar();
  assert.ok(txt.startsWith(CABECALHO_ANKI));
  const linhas = lerTxtAnki(txt);
  assert.equal(linhas.length, elegiveis.length * 2);
  assert.equal(totais.cards, linhas.length);
  assert.equal(totais.certoErrado, elegiveis.length);
  assert.equal(totais.aberta, elegiveis.length);
  assert.equal(totais.questoes, elegiveis.length);
});

test("Q1 tem baralho e etiqueta; Q5 sem disciplina fica vazia", () => {
  const linhas = lerTxtAnki(gerar().txt);
  const q1 = linhas[0];
  assert.equal(q1[4], "TI");
  assert.equal(q1[5], "TI_-_Redes_de_Computadores::Topologias_de_Redes");
  const q5 = linhas[elegiveis.findIndex((q) => q.id === "1005") * 2];
  assert.equal(q5[4], "");
  assert.equal(q5[5], "");
});

test("marcação vira span, sem TAB nem quebra reais nos campos", () => {
  const { txt } = gerar();
  assert.ok(lerTxtAnki(txt)[0][2].includes(SPAN_ERRADO));
  assert.ok(lerTxtAnki(txt)[0][2].includes("&quot;aspas&quot;<br>com quebra."));
  for (const linha of txt.slice(CABECALHO_ANKI.length).split("\n").filter(Boolean)) {
    assert.equal(linha.split("\t").length, 6);
  }
});

test("totais de puladas e relatório", () => {
  const { totais, relatorio } = gerar();
  assert.deepEqual(totais.puladas.semGabarito, ["1003"]);
  assert.deepEqual(totais.puladas.jaTemCards, []);
  assert.deepEqual(totais.porBaralho, { TI: 10, "": 2 });
  assert.match(relatorio, /#1003/);
  assert.match(relatorio, /Duplicatas: ignorar/);
  assert.match(relatorio, /Card Certo\/Errado/);
  assert.match(relatorio, /## Cards por baralho/);
  assert.match(relatorio, /## Questões com imagem omitida/);
});

const EXISTENTES = [{ origem: "anki", pergunta: "Card antigo.", resposta: "Certo", explicacao: "x" }];

test("questão que já tem cards e imagem omitida entram nos totais", () => {
  const marcadas = todas.map((q) => ({ ...q, imagensOmitidas: q.id === "1004" ? 2 : 0, ...(q.id === "1002" ? { cardsExistentes: EXISTENTES } : {}) }));
  const restantes = elegiveis.filter((q) => q.id !== "1002");
  const { totais, relatorio } = montarTxt({
    questoes: marcadas,
    cards: new Map([[1, { questoes: restantes.map(cardsDe) }]]),
    lotes: [{ numero: 1, questoes: restantes }],
    baralhos: BARALHOS,
  });
  assert.deepEqual(totais.puladas.jaTemCards, ["1002"]);
  assert.deepEqual(totais.puladas.imagem, ["1004"]);
  assert.ok(relatorio.includes("**Já tinham cards:**\n- [#1002]"), relatorio);
  assert.match(relatorio, /#1004/);
});

function novoTrabalho(cardsJson, questoes = todas) {
  const cwd = mkdtempSync(path.join(tmpdir(), "montar-"));
  criados.push(cwd);
  const lotesDir = path.join(cwd, "trabalho", "c1", "lotes");
  mkdirSync(lotesDir, { recursive: true });
  writeFileSync(path.join(cwd, "trabalho", "c1", "questoes.json"), JSON.stringify(questoes));
  writeFileSync(path.join(lotesDir, "lote-01.json"), JSON.stringify(lotes[0]));
  writeFileSync(path.join(lotesDir, "lote-01.cards.json"), JSON.stringify(cardsJson));
  return cwd;
}
const rodar = (cwd, ...args) => spawnSync(process.execPath, [script, ...args], {
  cwd, encoding: "utf8", env: { ...process.env, ANKI_CONFIG_DIR: CONFIG_FIXA },
});

test("CLI: cards válidos geram TXT e relatório", () => {
  const cwd = novoTrabalho({ questoes: elegiveis.map((q) => ({ ...cardsDe(q), baralho: "TI" })) });
  const r = rodar(cwd, path.join("trabalho", "c1"));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /saida\/c1-cards\.txt: 12 cards de 6 questões/);
  const txt = readFileSync(path.join(cwd, "saida", "c1-cards.txt"));
  assert.ok(txt.subarray(0, 4).toString() === "#sep");
  assert.ok(!txt.includes("\r"));
  assert.ok(existsSync(path.join(cwd, "saida", "c1-relatorio.md")));
});

test("CLI: cards inválidos saem com 1 sem gravar", () => {
  const cwd = novoTrabalho({ questoes: [] });
  const r = rodar(cwd, path.join("trabalho", "c1"));
  assert.equal(r.status, 1);
  assert.ok(!existsSync(path.join(cwd, "saida")));
});

test("CLI: diretório ausente sai com 2", () => {
  const cwd = mkdtempSync(path.join(tmpdir(), "montar-"));
  criados.push(cwd);
  assert.equal(rodar(cwd, "trabalho/nada").status, 2);
});

test("baralhoFixo força a coluna 5 em todas as linhas e aparece no relatório", () => {
  const { txt, relatorio, totais } = montarTxt({ questoes: todas, cards, lotes, baralhos: BARALHOS, baralhoFixo: "Teste Anki" });
  const linhas = lerTxtAnki(txt);
  assert.equal(linhas.length, elegiveis.length * 2);
  assert.ok(linhas.every((l) => l[4] === "Teste Anki"));
  assert.equal(linhas[0][5], "TI_-_Redes_de_Computadores::Topologias_de_Redes");
  assert.deepEqual(totais.porBaralho, { "Teste Anki": 12 });
  assert.match(relatorio, /Baralho forçado pela opção --baralho: Teste Anki/);
});

test("CLI: --baralho grava o nome em toda linha, antes ou depois do diretório", () => {
  const cwd = novoTrabalho({ questoes: elegiveis.map((q) => ({ ...cardsDe(q), baralho: "TI" })) });
  const r = rodar(cwd, "--baralho", "Teste Anki", path.join("trabalho", "c1"));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const linhas = lerTxtAnki(readFileSync(path.join(cwd, "saida", "c1-cards.txt"), "utf8"));
  assert.equal(linhas.length, 12);
  assert.ok(linhas.every((l) => l[4] === "Teste Anki"));
  const r2 = rodar(cwd, path.join("trabalho", "c1"), "--baralho", "Outro");
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  assert.ok(lerTxtAnki(readFileSync(path.join(cwd, "saida", "c1-cards.txt"), "utf8")).every((l) => l[4] === "Outro"));
});

test("CLI: --baralho sem valor sai com 2 e uso", () => {
  const cwd = novoTrabalho({ questoes: [] });
  for (const args of [[path.join("trabalho", "c1"), "--baralho"], ["--baralho", "", path.join("trabalho", "c1")]]) {
    const r = rodar(cwd, ...args);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /uso:/);
  }
});

test("questão que passou a ter cards depois da geração não gera card nem conta como gerada", () => {
  const marcadas = todas.map((q) => (q.id === "1002" ? { ...q, cardsExistentes: EXISTENTES } : q));
  const { txt, totais, relatorio } = montarTxt({ questoes: marcadas, cards, lotes, baralhos: BARALHOS });
  const linhas = lerTxtAnki(txt);
  assert.equal(linhas.length, (elegiveis.length - 1) * 2);
  const n = todas.find((q) => q.id === "1002").numero;
  assert.ok(!linhas.some((l) => l[0].includes(`Afirmação ${n}.`) || l[0].includes(`Pergunta ${n}?`)));
  assert.equal(totais.cards, linhas.length);
  assert.equal(totais.questoes, elegiveis.length - 1);
  assert.deepEqual(totais.puladas.jaTemCards, ["1002"]);
  assert.match(relatorio, /Questões geradas: 5/);
});

test("questão liberada com maisCards no lote entra no TXT e no relatório, mesmo se o questoes.json foi reextraído", () => {
  const marcadas = todas.map((q) => (q.id === "1002" ? { ...q, cardsExistentes: EXISTENTES } : q));
  const lotesMais = [{ numero: 1, questoes: elegiveis.map((q) => (q.id === "1002" ? { ...q, cardsExistentes: EXISTENTES, maisCards: true } : q)) }];
  const { txt, totais, relatorio } = montarTxt({ questoes: marcadas, cards, lotes: lotesMais, baralhos: BARALHOS });
  assert.equal(lerTxtAnki(txt).length, elegiveis.length * 2);
  assert.deepEqual(totais.puladas.jaTemCards, []);
  assert.deepEqual(totais.maisCards, ["1002"]);
  assert.ok(relatorio.includes("**Mais cards a pedido do aluno:**\n- [#1002]"), relatorio);
});

const ADM = "Administração Geral e Pública";
const comAdm = todas.map((q) => (q.id === "1006" ? { ...q, disciplina: ADM, assunto: "BPM" } : q));

test("baralho que não existe no Anki aparece em baralhosNovos com as questões; sem disciplina não conta", () => {
  const { totais, baralhosNovos } = montarTxt({ questoes: comAdm, cards, lotes, baralhos: BARALHOS });
  assert.deepEqual(totais.porBaralho, { TI: 8, "": 2, [ADM]: 2 });
  assert.deepEqual(baralhosNovos, [{ baralho: ADM, cards: 2, questoes: [{ id: "1006", assunto: "BPM", link: comAdm.find((q) => q.id === "1006").link }] }]);
  assert.deepEqual(montarTxt({ questoes: todas, cards, lotes, baralhos: BARALHOS }).baralhosNovos, []);
});

test("destinos troca o baralho novo por um existente, ou o confirma repetindo o nome", () => {
  const paraTi = montarTxt({ questoes: comAdm, cards, lotes, baralhos: BARALHOS, destinos: { [ADM]: "TI" } });
  assert.deepEqual(paraTi.baralhosNovos, []);
  assert.deepEqual(paraTi.totais.porBaralho, { TI: 10, "": 2 });
  const criar = montarTxt({ questoes: comAdm, cards, lotes, baralhos: BARALHOS, destinos: { [ADM]: ADM } });
  assert.deepEqual(criar.baralhosNovos, []);
  assert.deepEqual(criar.totais.porBaralho, { TI: 8, "": 2, [ADM]: 2 });
});

test("baralhoFixo dispensa a checagem de baralho novo", () => {
  const { baralhosNovos } = montarTxt({ questoes: comAdm, cards, lotes, baralhos: BARALHOS, baralhoFixo: "Teste Anki" });
  assert.deepEqual(baralhosNovos, []);
});

test("CLI: baralho novo sem --destino sai com 2, lista as questões e não grava", () => {
  const cwd = novoTrabalho({ questoes: elegiveis.map(cardsDe) }, comAdm);
  const r = rodar(cwd, path.join("trabalho", "c1"));
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /Baralho novo/);
  assert.match(r.stderr, /"Administração Geral e Pública" • 1 questão, 2 cards/);
  assert.match(r.stderr, /#1006 • BPM/);
  assert.match(r.stderr, /--destino/);
  assert.ok(!existsSync(path.join(cwd, "saida")));
});

test("CLI: --destino leva o baralho novo para um existente, ou cria repetindo o nome", () => {
  const cwd = novoTrabalho({ questoes: elegiveis.map(cardsDe) }, comAdm);
  const r = rodar(cwd, path.join("trabalho", "c1"), "--destino", `${ADM}=TI`);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const lerColuna = () => lerTxtAnki(readFileSync(path.join(cwd, "saida", "c1-cards.txt"), "utf8")).map((l) => l[4]);
  assert.ok(!lerColuna().includes(ADM));
  const r2 = rodar(cwd, "--destino", `${ADM}=${ADM}`, path.join("trabalho", "c1"));
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  assert.equal(lerColuna().filter((b) => b === ADM).length, 2);
});

test("CLI: --destino sem = ou sem valor sai com 2 e uso", () => {
  const cwd = novoTrabalho({ questoes: elegiveis.map(cardsDe) }, comAdm);
  for (const args of [["--destino"], ["--destino", "TI"], ["--destino", "=TI"], ["--destino", `${ADM}=`]]) {
    const r = rodar(cwd, path.join("trabalho", "c1"), ...args);
    assert.equal(r.status, 2, args.join(" "));
    assert.match(r.stderr, /uso:/);
  }
});
