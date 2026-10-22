import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, statSync, existsSync, copyFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/extrair.js", import.meta.url));
const fixture = fileURLToPath(new URL("./fixtures/caderno.html", import.meta.url));

const criados = [];
after(() => criados.forEach((d) => rmSync(d, { recursive: true, force: true })));

function novoCwd() {
  const dir = mkdtempSync(path.join(tmpdir(), "extrair-"));
  criados.push(dir);
  copyFileSync(fixture, path.join(dir, "caderno.html"));
  return dir;
}
const rodar = (cwd, ...args) => execFileSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" });
const lerJson = (...p) => JSON.parse(readFileSync(path.join(...p), "utf8"));

test("gera questoes.json e lotes, com resumo", () => {
  const cwd = novoCwd();
  const saida = rodar(cwd, "caderno.html");
  const base = path.join(cwd, "trabalho", "caderno");
  assert.equal(lerJson(base, "questoes.json").length, 7);
  const lote = lerJson(base, "lotes", "lote-01.json");
  assert.equal(lote.numero, 1);
  assert.equal(lote.questoes.length, 6);
  assert.match(saida, /7 questões, 1 puladas \(sem gabarito: 1; já no Anki: 0\), 1 lotes, 1 pendentes/);
});

test("rodar de novo não toca lote com .cards.json", () => {
  const cwd = novoCwd();
  rodar(cwd, "caderno.html");
  const lotes = path.join(cwd, "trabalho", "caderno", "lotes");
  writeFileSync(path.join(lotes, "lote-01.cards.json"), "[]");
  const antes = statSync(path.join(lotes, "lote-01.json")).mtimeMs;
  const conteudo = readFileSync(path.join(lotes, "lote-01.json"), "utf8");
  const saida = rodar(cwd, "caderno.html");
  assert.equal(statSync(path.join(lotes, "lote-01.json")).mtimeMs, antes);
  assert.equal(readFileSync(path.join(lotes, "lote-01.json"), "utf8"), conteudo);
  assert.match(saida, /0 pendentes/);
});

test("--ate 2 gera um lote com 2 questões e questoes.json completo", () => {
  const cwd = novoCwd();
  rodar(cwd, "caderno.html", "--ate", "2");
  const base = path.join(cwd, "trabalho", "caderno");
  assert.equal(lerJson(base, "questoes.json").length, 7);
  assert.deepEqual(readdirSync(path.join(base, "lotes")), ["lote-01.json"]);
  assert.equal(lerJson(base, "lotes", "lote-01.json").questoes.length, 2);
});

test("lotes excedentes sem .cards.json são removidos ao reduzir", () => {
  const cwd = novoCwd();
  rodar(cwd, "caderno.html");
  const base = path.join(cwd, "trabalho", "caderno");
  writeFileSync(path.join(base, "lotes", "lote-02.json"), "{}");
  rodar(cwd, "caderno.html");
  assert.ok(!existsSync(path.join(base, "lotes", "lote-02.json")));
});

test("--so-lotes lê o JSON e só reescreve lotes", () => {
  const cwd = novoCwd();
  rodar(cwd, "caderno.html");
  const lotes = path.join(cwd, "trabalho", "caderno", "lotes");
  const q = path.join("trabalho", "caderno", "questoes.json");
  const saida = rodar(cwd, "--so-lotes", q);
  assert.equal(lerJson(lotes, "lote-01.json").questoes.length, 6);
  assert.match(saida, /7 questões/);
});

test(".pdf sai com código 2 e mensagem", () => {
  const cwd = novoCwd();
  writeFileSync(path.join(cwd, "prova.pdf"), "x");
  const r = spawnSync(process.execPath, [script, "prova.pdf"], { cwd, encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /PDF: o Claude deve ler o arquivo e escrever trabalho\/prova\/questoes\.json; depois rode node scripts\/extrair\.js --so-lotes trabalho\/prova\/questoes\.json/);
});

test("extensão desconhecida e arquivo ausente saem com código 2", () => {
  const cwd = novoCwd();
  writeFileSync(path.join(cwd, "a.txt"), "x");
  const r1 = spawnSync(process.execPath, [script, "a.txt"], { cwd, encoding: "utf8" });
  assert.equal(r1.status, 2);
  assert.match(r1.stderr, /extensão não suportada: use \.html, \.md ou \.pdf/);
  const r2 = spawnSync(process.execPath, [script, "nada.html"], { cwd, encoding: "utf8" });
  assert.equal(r2.status, 2);
});

test("retomada: --ate 3, lote 1 com cards, rodar sem --ate cria lote 2 com o restante", () => {
  const cwd = novoCwd();
  rodar(cwd, "caderno.html", "--ate", "3");
  const lotes = path.join(cwd, "trabalho", "caderno", "lotes");
  writeFileSync(path.join(lotes, "lote-01.cards.json"), "[]");
  const antes = readFileSync(path.join(lotes, "lote-01.json"), "utf8");
  const saida = rodar(cwd, "caderno.html");
  assert.equal(readFileSync(path.join(lotes, "lote-01.json"), "utf8"), antes);
  assert.equal(lerJson(lotes, "lote-01.json").questoes.length, 3);
  assert.equal(lerJson(lotes, "lote-02.json").questoes.length, 3);
  assert.match(saida, /2 lotes, 1 pendentes/);
});

test("--so-lotes sem valor ou com JSON inválido sai com código 2 sem stack trace", () => {
  const cwd = novoCwd();
  const r1 = spawnSync(process.execPath, [script, "--so-lotes"], { cwd, encoding: "utf8" });
  assert.equal(r1.status, 2);
  writeFileSync(path.join(cwd, "ruim.json"), "{nao e json");
  const r2 = spawnSync(process.execPath, [script, "--so-lotes", "ruim.json"], { cwd, encoding: "utf8" });
  assert.equal(r2.status, 2);
  assert.match(r2.stderr, /JSON inválido/);
  assert.doesNotMatch(r2.stderr, /at .*\.js:\d+/);
});

test("html que não é caderno de extensão sai com 2 e mensagem clara, sem stack trace", () => {
  const cwd = novoCwd();
  writeFileSync(path.join(cwd, "outro.html"), "<html><body>oi</body></html>");
  const r = spawnSync(process.execPath, [script, "outro.html"], { cwd, encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /formato não reconhecido/);
  assert.doesNotMatch(r.stderr, /at .*\.js:\d+/);
});

test("--so-lotes com JSON que não é lista sai com 2 e mensagem clara", () => {
  const cwd = novoCwd();
  writeFileSync(path.join(cwd, "obj.json"), "{}");
  const r = spawnSync(process.execPath, [script, "--so-lotes", "obj.json"], { cwd, encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /questoes\.json inválido: esperava uma lista/);
  assert.doesNotMatch(r.stderr, /at .*\.js:\d+/);
});
