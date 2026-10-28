import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { envComCofre } from "./cofre-falso.js";
import { consultaJaNoAnki, contarNotas, invocar, cardsDasNotas } from "../scripts/lib/anki-connect.js";

const extrair = fileURLToPath(new URL("../scripts/extrair.js", import.meta.url));
const cli = fileURLToPath(new URL("../scripts/ja-no-anki.js", import.meta.url));
const fixture = fileURLToPath(new URL("./fixtures/caderno.html", import.meta.url));

const criados = [];
after(() => criados.forEach((d) => rmSync(d, { recursive: true, force: true })));

test("consultaJaNoAnki monta a busca exata pelo id, entre aspas por causa dos espaços do campo", () => {
  assert.equal(consultaJaNoAnki("3989935"), '"Link Tec Concursos:re:(^|[^0-9])3989935([^0-9]|$)"');
});

test("a regex da busca casa o id exato no link ou sozinho, nunca prefixo", () => {
  const regex = new RegExp(/:re:(.*)"$/.exec(consultaJaNoAnki("197558"))[1]);
  assert.ok(regex.test("https://www.tecconcursos.com.br/questoes/197558"));
  assert.ok(regex.test('<a href="https://www.tecconcursos.com.br/questoes/197558">link</a>'));
  assert.ok(regex.test("197558"));
  assert.ok(!regex.test("https://www.tecconcursos.com.br/questoes/1975582"));
  assert.ok(!regex.test("https://www.tecconcursos.com.br/questoes/2197558"));
});

test("cardsDasNotas tira pergunta, resposta e explicação em texto, sem HTML", () => {
  const notas = [
    { noteId: 1, fields: {
      Pergunta: { value: "A topologia em <b>anel</b> é redundante.", order: 0 },
      Resposta: { value: "Errado", order: 1 },
      "Explicação": { value: 'Falso: <span style="color: red"><b><strike>anel</strike></b></span>&nbsp;não.', order: 2 },
    } },
    { noteId: 2, fields: { Front: { value: "Outro tipo de nota", order: 0 } } },
  ];
  assert.deepEqual(cardsDasNotas(notas), [
    { origem: "anki", pergunta: "A topologia em anel é redundante.", resposta: "Errado", explicacao: "Falso: anel não." },
    { origem: "anki", pergunta: "Outro tipo de nota", resposta: "", explicacao: "" },
  ]);
});

test("contarNotas conta listas e zera o resto", () => {
  assert.equal(contarNotas([1, 2]), 2);
  assert.equal(contarNotas(null), 0);
  assert.equal(contarNotas("x"), 0);
});

async function comFetch(falso, corpo) {
  const original = globalThis.fetch;
  globalThis.fetch = falso;
  try {
    return await corpo();
  } finally {
    globalThis.fetch = original;
  }
}
const resposta = (obj) => async () => ({ json: async () => obj });

test("invocar devolve result e envia o corpo do AnkiConnect", async () => {
  let enviado;
  const falso = async (url, opcoes) => {
    enviado = { url, corpo: opcoes.body, metodo: opcoes.method };
    return { json: async () => ({ result: [1, 2], error: null }) };
  };
  const r = await comFetch(falso, () => invocar("findNotes", { query: "q" }));
  assert.deepEqual(r, [1, 2]);
  assert.equal(enviado.metodo, "POST");
  assert.equal(enviado.url, "http://localhost:8765");
  assert.equal(enviado.corpo, '{"action":"findNotes","version":6,"params":{"query":"q"}}');
});

test("invocar lança 'Anki fechado' quando a rede falha", async () => {
  const falso = async () => { throw new TypeError("fetch failed"); };
  await comFetch(falso, () => assert.rejects(invocar("version"), (e) => e instanceof Error && e.message === "Anki fechado"));
});

test("invocar lança o erro devolvido pelo AnkiConnect", async () => {
  await comFetch(resposta({ result: null, error: "deck not found" }), () =>
    assert.rejects(invocar("deckNames"), /deck not found/));
});

// ---- CLI com servidor falso ----

function novoTrabalho() {
  const dir = mkdtempSync(path.join(tmpdir(), "ja-no-anki-"));
  criados.push(dir);
  copyFileSync(fixture, path.join(dir, "caderno.html"));
  execFileSync(process.execPath, [extrair, "caderno.html"], { cwd: dir, env: envComCofre(dir) });
  return dir;
}

// notas: { query → [ids] }; info: { id → nota do notesInfo }
function servidorFalso(notasPorQuery, info = {}) {
  const acoes = [];
  const servidor = createServer((req, res) => {
    let corpo = "";
    req.on("data", (c) => (corpo += c));
    req.on("end", () => {
      const { action, params } = JSON.parse(corpo);
      acoes.push(action);
      const resultado = {
        version: () => 6,
        deckNames: () => ["Zeta", "Alfa"],
        findNotes: () => notasPorQuery(params.query),
        notesInfo: () => params.notes.map((n) => info[n]),
      }[action]();
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ result: resultado, error: null }));
    });
  });
  return new Promise((ok) => servidor.listen(0, "127.0.0.1", () => ok({ servidor, acoes, url: `http://127.0.0.1:${servidor.address().port}` })));
}

const rodarCli = (cwd, url, configDir) =>
  new Promise((ok) => {
    const p = spawn(process.execPath, [cli, "trabalho/caderno"], { cwd, env: { ...process.env, ANKI_CONNECT_URL: url, ANKI_CONFIG_DIR: configDir } });
    let saida = "";
    p.stdout.on("data", (c) => (saida += c));
    p.stderr.on("data", (c) => (saida += c));
    p.on("close", (codigo) => ok({ codigo, saida }));
  });

const nota = (pergunta, resposta) => ({ fields: {
  Pergunta: { value: pergunta, order: 0 }, Resposta: { value: resposta, order: 1 }, "Explicação": { value: "Exp.", order: 2 },
} });

test("CLI guarda os cards do Anki e de outros cadernos, tira a questão dos lotes e lista para perguntar", async () => {
  const cwd = novoTrabalho();
  const base = path.join(cwd, "trabalho", "caderno");
  const questoes = JSON.parse(readFileSync(path.join(base, "questoes.json"), "utf8"));
  const [alvo, outra] = questoes.filter((q) => q.id && !(q.avisos ?? []).includes("sem gabarito"));
  mkdirSync(path.join(cwd, "trabalho", "antigo", "lotes"), { recursive: true });
  writeFileSync(path.join(cwd, "trabalho", "antigo", "lotes", "lote-01.cards.json"), JSON.stringify({ questoes: [
    { id: outra.id, numero: 1, cards: [{ tipo: "aberta", pergunta: "Pergunta antiga?", resposta: "R.", explicacao: "E." }] },
  ] }));
  const { servidor, acoes, url } = await servidorFalso(
    (q) => (q === consultaJaNoAnki(alvo.id) ? [11, 12] : []),
    { 11: nota("A <b>afirmação</b> antiga.", "Errado"), 12: nota("Pergunta antiga do Anki?", "Resposta") },
  );
  const configDir = path.join(cwd, "config");
  try {
    const { codigo, saida } = await rodarCli(cwd, url, configDir);
    assert.equal(codigo, 0, saida);
    const depois = JSON.parse(readFileSync(path.join(base, "questoes.json"), "utf8"));
    const marcada = depois.find((q) => q.id === alvo.id);
    assert.deepEqual(marcada.cardsExistentes.map((c) => [c.origem, c.pergunta, c.resposta]), [
      ["anki", "A afirmação antiga.", "Errado"], ["anki", "Pergunta antiga do Anki?", "Resposta"],
    ]);
    assert.deepEqual(depois.find((q) => q.id === outra.id).cardsExistentes.map((c) => c.origem), ["caderno antigo"]);
    assert.ok(depois.every((q) => !("jaNoAnki" in q) && !("notasNoAnki" in q)));
    const lote = JSON.parse(readFileSync(path.join(base, "lotes", "lote-01.json"), "utf8"));
    assert.ok(!lote.questoes.some((q) => q.id === alvo.id || q.id === outra.id));
    const baralhos = JSON.parse(readFileSync(path.join(configDir, "baralhos.json"), "utf8"));
    assert.deepEqual(baralhos.baralhos, ["Zeta", "Alfa"]);
    assert.match(baralhos.atualizadoEm, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(saida.includes(`${depois.length} questões verificadas, 2 já têm cards (no Anki: 1; só em outros cadernos: 1); 1 lotes, 1 pendentes; 2 baralhos`), saida);
    assert.ok(saida.includes(`#${alvo.id} • ${alvo.disciplina} › ${alvo.assunto} • ${alvo.link} • 2 cards\n  - [anki] A afirmação antiga. → Errado\n`), saida);
    assert.ok(saida.includes(`#${outra.id} • ${outra.disciplina} › ${outra.assunto} • ${outra.link} • 1 cards\n  - [caderno antigo] Pergunta antiga? → R.\n`), saida);
    assert.match(saida, /node scripts\/mais-cards\.js trabalho\/caderno <id>/);
    assert.ok(acoes.every((a) => ["version", "findNotes", "notesInfo", "deckNames"].includes(a)));
  } finally {
    servidor.close();
  }
});

test("CLI preserva maisCards e não lista de novo a questão já liberada", async () => {
  const cwd = novoTrabalho();
  const base = path.join(cwd, "trabalho", "caderno");
  const questoes = JSON.parse(readFileSync(path.join(base, "questoes.json"), "utf8"));
  const alvo = questoes.find((q) => q.id && !(q.avisos ?? []).includes("sem gabarito"));
  writeFileSync(path.join(base, "questoes.json"), JSON.stringify(questoes.map((q) => (q.id === alvo.id ? { ...q, maisCards: true } : q))));
  const { servidor, url } = await servidorFalso((q) => (q === consultaJaNoAnki(alvo.id) ? [11] : []), { 11: nota("Antiga.", "Certo") });
  try {
    const { codigo, saida } = await rodarCli(cwd, url, path.join(cwd, "config"));
    assert.equal(codigo, 0, saida);
    const lote = JSON.parse(readFileSync(path.join(base, "lotes", "lote-01.json"), "utf8"));
    const noLote = lote.questoes.find((q) => q.id === alvo.id);
    assert.equal(noLote.maisCards, true);
    assert.equal(noLote.cardsExistentes.length, 1);
    assert.doesNotMatch(saida, new RegExp(`#${alvo.id} •`));
  } finally {
    servidor.close();
  }
});

test("CLI com Anki fechado para com código 2 e não toca nos arquivos", async () => {
  const cwd = novoTrabalho();
  const base = path.join(cwd, "trabalho", "caderno");
  const antes = readFileSync(path.join(base, "questoes.json"), "utf8");
  const configDir = path.join(cwd, "config");
  const { codigo, saida } = await rodarCli(cwd, "http://127.0.0.1:1", configDir);
  assert.equal(codigo, 2, saida);
  assert.match(saida, /Anki fechado: abra o Anki e rode de novo/);
  assert.equal(readFileSync(path.join(base, "questoes.json"), "utf8"), antes);
  assert.ok(!existsSync(path.join(configDir, "baralhos.json")));
});

test("CLI para com código 2 quando um cards.json de outro caderno está ilegível, sem tocar nos arquivos", async () => {
  const cwd = novoTrabalho();
  const base = path.join(cwd, "trabalho", "caderno");
  const antes = readFileSync(path.join(base, "questoes.json"), "utf8");
  mkdirSync(path.join(cwd, "trabalho", "quebrado", "lotes"), { recursive: true });
  writeFileSync(path.join(cwd, "trabalho", "quebrado", "lotes", "lote-01.cards.json"), "{nada");
  const { servidor, url } = await servidorFalso(() => []);
  try {
    const { codigo, saida } = await rodarCli(cwd, url, path.join(cwd, "config"));
    assert.equal(codigo, 2, saida);
    assert.match(saida, /não consegui ler .*quebrado.*lote-01\.cards\.json/);
    assert.equal(readFileSync(path.join(base, "questoes.json"), "utf8"), antes);
  } finally {
    servidor.close();
  }
});
