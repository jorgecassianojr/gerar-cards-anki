import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, statSync, existsSync, copyFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/extrair.js", import.meta.url));
const fixture = fileURLToPath(new URL("./fixtures/caderno.html", import.meta.url));

const criados = [];
after(() => criados.forEach((d) => rmSync(d, { recursive: true, force: true })));

// Cada cwd tem o seu config/obsidian.json e um cofre com a subpasta TI: o teste não lê o cofre real.
function novoCwd({ subpastas = ["TI"] } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "extrair-"));
  criados.push(dir);
  copyFileSync(fixture, path.join(dir, "caderno.html"));
  const cofre = path.join(dir, "cofre");
  subpastas.forEach((p) => mkdirSync(path.join(cofre, p), { recursive: true }));
  mkdirSync(path.join(dir, "config"));
  writeFileSync(path.join(dir, "config", "obsidian.json"), JSON.stringify({ cofre, pastas: {} }));
  return dir;
}
const env = (cwd) => ({ ...process.env, ANKI_CONFIG_DIR: path.join(cwd, "config") });
const rodar = (cwd, ...args) => execFileSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", env: env(cwd) });
const lerJson = (...p) => JSON.parse(readFileSync(path.join(...p), "utf8"));

test("gera questoes.json e lotes, com resumo", () => {
  const cwd = novoCwd();
  const saida = rodar(cwd, "caderno.html");
  const base = path.join(cwd, "trabalho", "caderno");
  assert.equal(lerJson(base, "questoes.json").length, 7);
  const lote = lerJson(base, "lotes", "lote-01.json");
  assert.equal(lote.numero, 1);
  assert.equal(lote.questoes.length, 6);
  assert.match(saida, /7 questões, 1 puladas \(sem gabarito: 1; já têm cards: 0\), 1 lotes, 1 pendentes/);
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

test("questoes.json e lotes levam a pasta do Obsidian de cada questão", () => {
  const cwd = novoCwd();
  const saida = rodar(cwd, "caderno.html");
  const base = path.join(cwd, "trabalho", "caderno");
  const questoes = lerJson(base, "questoes.json");
  assert.deepEqual(questoes.map((q) => q.pastasObsidian), [["TI"], ["TI"], ["TI"], ["TI"], [], ["TI"], ["TI"]]);
  const pastaPorNumero = new Map(questoes.map((q) => [q.numero, q.pastasObsidian]));
  for (const q of lerJson(base, "lotes", "lote-01.json").questoes) assert.deepEqual(q.pastasObsidian, pastaPorNumero.get(q.numero));
  assert.doesNotMatch(saida, /Sem pasta do Obsidian/);
});

test("disciplina sem pasta no cofre gera aviso com a contagem", () => {
  const cwd = novoCwd({ subpastas: ["Economia"] });
  const saida = rodar(cwd, "caderno.html");
  assert.match(saida, /Sem pasta do Obsidian/);
  assert.match(saida, /TI - Redes de Computadores \(5 questões\)/);
  assert.match(saida, /TI - Ciência de Dados e Inteligência Artificial \(1 questões\)/);
  assert.match(saida, /config\/obsidian\.json/);
});

// Regra do aluno: nunca gerar cards sem consultar o cofre.
test("cofre inexistente para com código 2 e não grava nada", () => {
  const cwd = novoCwd();
  writeFileSync(path.join(cwd, "config", "obsidian.json"), JSON.stringify({ cofre: path.join(cwd, "nao-existe"), pastas: {} }));
  const r = spawnSync(process.execPath, [script, "caderno.html"], { cwd, encoding: "utf8", env: env(cwd) });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /cofre do Obsidian não encontrado/);
  assert.doesNotMatch(r.stderr, /at .*\.js:\d+/);
  assert.ok(!existsSync(path.join(cwd, "trabalho")));
});

test("config do Obsidian ausente para com código 2", () => {
  const cwd = novoCwd();
  rmSync(path.join(cwd, "config", "obsidian.json"));
  const r = spawnSync(process.execPath, [script, "caderno.html"], { cwd, encoding: "utf8", env: env(cwd) });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /config do Obsidian não encontrado/);
});

test("--so-lotes com cofre inexistente também para sem tocar nos arquivos", () => {
  const cwd = novoCwd();
  rodar(cwd, "caderno.html");
  const q = path.join(cwd, "trabalho", "caderno", "questoes.json");
  const antes = readFileSync(q, "utf8");
  writeFileSync(path.join(cwd, "config", "obsidian.json"), JSON.stringify({ cofre: path.join(cwd, "nao-existe"), pastas: {} }));
  const r = spawnSync(process.execPath, [script, "--so-lotes", path.join("trabalho", "caderno", "questoes.json")], { cwd, encoding: "utf8", env: env(cwd) });
  assert.equal(r.status, 2);
  assert.equal(readFileSync(q, "utf8"), antes);
});

test("--so-lotes anota a pasta e regrava o questoes.json", () => {
  const cwd = novoCwd();
  const q = path.join(cwd, "trabalho", "caderno", "questoes.json");
  rodar(cwd, "caderno.html");
  writeFileSync(q, JSON.stringify(lerJson(q).map(({ pastasObsidian, ...resto }) => resto)));
  rodar(cwd, "--so-lotes", path.join("trabalho", "caderno", "questoes.json"));
  assert.deepEqual(lerJson(q)[0].pastasObsidian, ["TI"]);
  assert.deepEqual(lerJson(cwd, "trabalho", "caderno", "lotes", "lote-01.json").questoes[0].pastasObsidian, ["TI"]);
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

test("pasta de export dividido: junta as partes e dá o caminho absoluto das imagens salvas", () => {
  const cwd = novoCwd();
  const partes = fileURLToPath(new URL("./fixtures/partes", import.meta.url));
  cpSync(partes, path.join(cwd, "Meu caderno"), { recursive: true });
  const saida = rodar(cwd, "Meu caderno");
  const questoes = lerJson(cwd, "trabalho", "Meu_caderno", "questoes.json");
  assert.deepEqual(questoes.map((q) => q.numero), [1, 2, 3, 4, 5, 6, 7]);
  const imagem = path.join(cwd, "Meu caderno", "imagens", "Q1-enunciado-1.png");
  assert.ok(questoes[0].enunciado.endsWith(`[imagem: ${imagem}]`), questoes[0].enunciado);
  assert.equal(questoes[0].imagensOmitidas, 0);
  assert.equal(questoes[6].assunto, "Arquitetura de Data Warehouse");
  assert.match(saida, /^7 questões/);
});

test("índice de export dividido também serve de entrada", () => {
  const cwd = novoCwd();
  cpSync(fileURLToPath(new URL("./fixtures/partes", import.meta.url)), path.join(cwd, "p"), { recursive: true });
  rodar(cwd, path.join("p", "Caderno sintético - índice.md"));
  assert.equal(lerJson(cwd, "trabalho", "Caderno_sint_tico", "questoes.json").length, 7);
});

test("figura fora de imagens/ ao lado do .md não ganha caminho (vira [imagem])", () => {
  const cwd = novoCwd();
  writeFileSync(path.join(cwd, "segredo.png"), "x");
  mkdirSync(path.join(cwd, "cad", "imagens"), { recursive: true });
  writeFileSync(path.join(cwd, "cad", "imagens", "Q1-enunciado-1.png"), "x");
  writeFileSync(path.join(cwd, "cad", "cad.md"), [
    "## Questão 1 — Disc › Ass",
    "",
    "- id_questao: 1",
    "- gabarito: A",
    "",
    "### Enunciado",
    "",
    "Dentro ![a](imagens/Q1-enunciado-1.png) e fora ![b](../segredo.png)",
    "",
    "### Alternativas",
    "",
    "- **A)** um (gabarito correto ✓)",
    "- **B)** dois (gabarito incorreto ✗)",
  ].join("\n"));
  rodar(cwd, "cad");
  const [q] = lerJson(cwd, "trabalho", "cad", "questoes.json");
  assert.equal(q.enunciado, `Dentro [imagem: ${path.join(cwd, "cad", "imagens", "Q1-enunciado-1.png")}] e fora [imagem]`);
});
