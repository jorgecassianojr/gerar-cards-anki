import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { envComCofre } from "./cofre-falso.js";

const extrair = fileURLToPath(new URL("../scripts/extrair.js", import.meta.url));
const cli = fileURLToPath(new URL("../scripts/mais-cards.js", import.meta.url));
const fixture = fileURLToPath(new URL("./fixtures/caderno.html", import.meta.url));

const criados = [];
after(() => criados.forEach((d) => rmSync(d, { recursive: true, force: true })));

const EXISTENTES = [{ origem: "anki", pergunta: "Antiga.", resposta: "Certo", explicacao: "x" }];
const lerJson = (...p) => JSON.parse(readFileSync(path.join(...p), "utf8"));

// Caderno da fixture com 1001 e 1002 já com cards, como o ja-no-anki deixaria.
function novoTrabalho() {
  const cwd = mkdtempSync(path.join(tmpdir(), "mais-cards-"));
  criados.push(cwd);
  copyFileSync(fixture, path.join(cwd, "caderno.html"));
  execFileSync(process.execPath, [extrair, "caderno.html"], { cwd, env: envComCofre(cwd) });
  const base = path.join(cwd, "trabalho", "caderno");
  const questoes = lerJson(base, "questoes.json")
    .map((q) => (["1001", "1002"].includes(q.id) ? { ...q, cardsExistentes: EXISTENTES } : q));
  writeFileSync(path.join(base, "questoes.json"), JSON.stringify(questoes));
  execFileSync(process.execPath, [extrair, "--so-lotes", "trabalho/caderno/questoes.json"], { cwd, env: envComCofre(cwd) });
  return { cwd, base };
}
const rodar = (cwd, ...args) => spawnSync(process.execPath, [cli, "trabalho/caderno", ...args], { cwd, encoding: "utf8" });

test("libera as questões pedidas: maisCards no questoes.json e de volta aos lotes, com os cards existentes", () => {
  const { cwd, base } = novoTrabalho();
  assert.ok(!lerJson(base, "lotes", "lote-01.json").questoes.some((q) => q.id === "1001"));
  const r = rodar(cwd, "1001");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /liberadas para mais cards: #1001; \d+ lotes, \d+ pendentes/);
  const questoes = lerJson(base, "questoes.json");
  assert.equal(questoes.find((q) => q.id === "1001").maisCards, true);
  assert.equal(questoes.find((q) => q.id === "1002").maisCards, undefined);
  const noLote = lerJson(base, "lotes", "lote-01.json").questoes.find((q) => q.id === "1001");
  assert.deepEqual(noLote.cardsExistentes, EXISTENTES);
  assert.ok(!lerJson(base, "lotes", "lote-01.json").questoes.some((q) => q.id === "1002"));
});

test("recusa id fora do caderno e questão sem cards existentes, sem gravar nada", () => {
  const { cwd, base } = novoTrabalho();
  writeFileSync(path.join(base, "lotes", "lote-01.cards.json"), "{}");
  const antes = readFileSync(path.join(base, "questoes.json"), "utf8");
  const geradaNoLote = lerJson(base, "lotes", "lote-01.json").questoes[0].id;
  const casos = [
    ["9999", /#9999: não está no caderno/],
    [geradaNoLote, new RegExp(`#${geradaNoLote}: não tem cards existentes`)],
  ];
  for (const [id, mensagem] of casos) {
    const r = rodar(cwd, "1001", id);
    assert.equal(r.status, 2);
    assert.match(r.stderr, mensagem);
  }
  assert.equal(readFileSync(path.join(base, "questoes.json"), "utf8"), antes);
});

test("recusa questão que já tem lote com cards neste caderno", () => {
  const { cwd, base } = novoTrabalho();
  const r1 = rodar(cwd, "1001");
  assert.equal(r1.status, 0, r1.stderr);
  const lote = lerJson(base, "lotes", "lote-01.json");
  assert.ok(lote.questoes.some((q) => q.id === "1001"));
  writeFileSync(path.join(base, "lotes", "lote-01.cards.json"), "{}");
  const r2 = rodar(cwd, "1001");
  assert.equal(r2.status, 2);
  assert.match(r2.stderr, /#1001: já tem cards gerados neste caderno/);
});

test("sem ids sai com 2 e uso", () => {
  const { cwd } = novoTrabalho();
  const r = rodar(cwd);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /uso: node scripts\/mais-cards\.js trabalho\/<nome> <id> \[<id> \.\.\.\]/);
});
