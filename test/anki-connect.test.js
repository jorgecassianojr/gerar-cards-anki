import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { consultaJaNoAnki, contarNotas, invocar } from "../scripts/lib/anki-connect.js";

const extrair = fileURLToPath(new URL("../scripts/extrair.js", import.meta.url));
const cli = fileURLToPath(new URL("../scripts/ja-no-anki.js", import.meta.url));
const fixture = fileURLToPath(new URL("./fixtures/caderno.html", import.meta.url));

const criados = [];
after(() => criados.forEach((d) => rmSync(d, { recursive: true, force: true })));

test("consultaJaNoAnki monta a busca pelo id da questão", () => {
  assert.equal(consultaJaNoAnki("3989935"), "Link Tec Concursos:*questoes/3989935*");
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
  execFileSync(process.execPath, [extrair, "caderno.html"], { cwd: dir });
  return dir;
}

function servidorFalso(notasPorQuery) {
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

test("CLI marca jaNoAnki, regrava lotes e grava baralhos", async () => {
  const cwd = novoTrabalho();
  const base = path.join(cwd, "trabalho", "caderno");
  const questoes = JSON.parse(readFileSync(path.join(base, "questoes.json"), "utf8"));
  const alvo = questoes.find((q) => q.id && !(q.avisos ?? []).includes("sem gabarito"));
  const { servidor, acoes, url } = await servidorFalso((q) => (q.includes(`questoes/${alvo.id}*`) ? [11, 12] : []));
  const configDir = path.join(cwd, "config");
  try {
    const { codigo, saida } = await rodarCli(cwd, url, configDir);
    assert.equal(codigo, 0, saida);
    const depois = JSON.parse(readFileSync(path.join(base, "questoes.json"), "utf8"));
    const marcada = depois.find((q) => q.id === alvo.id);
    assert.equal(marcada.jaNoAnki, true);
    assert.equal(marcada.notasNoAnki, 2);
    for (const q of depois.filter((q) => q.id && q.id !== alvo.id)) {
      assert.equal(q.jaNoAnki, false);
      assert.equal(q.notasNoAnki, 0);
    }
    const lote = JSON.parse(readFileSync(path.join(base, "lotes", "lote-01.json"), "utf8"));
    assert.ok(!lote.questoes.some((q) => q.id === alvo.id));
    const baralhos = JSON.parse(readFileSync(path.join(configDir, "baralhos.json"), "utf8"));
    assert.deepEqual(baralhos.baralhos, ["Zeta", "Alfa"]);
    assert.match(baralhos.atualizadoEm, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(saida, new RegExp(`${depois.length} questões verificadas, 1 já no Anki; 1 lotes, 1 pendentes; 2 baralhos`));
    assert.ok(acoes.every((a) => ["version", "findNotes", "deckNames"].includes(a)));
  } finally {
    servidor.close();
  }
});

test("CLI com Anki fechado avisa, sai 0 e não toca nos arquivos", async () => {
  const cwd = novoTrabalho();
  const base = path.join(cwd, "trabalho", "caderno");
  const antes = readFileSync(path.join(base, "questoes.json"), "utf8");
  const configDir = path.join(cwd, "config");
  const { codigo, saida } = await rodarCli(cwd, "http://127.0.0.1:1", configDir);
  assert.equal(codigo, 0, saida);
  assert.match(saida, /Anki fechado: seguindo sem verificar duplicatas/);
  assert.equal(readFileSync(path.join(base, "questoes.json"), "utf8"), antes);
  assert.ok(!existsSync(path.join(configDir, "baralhos.json")));
});
