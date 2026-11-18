import { test, after } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { arquivosDaEntrada } from "../scripts/lib/entrada.js";

const partes = fileURLToPath(new URL("./fixtures/partes", import.meta.url));
const nomesPartes = [1, 2, 3, 4].map((n) => path.join(partes, `Caderno sintético - parte ${n}.md`));

const criados = [];
after(() => criados.forEach((d) => rmSync(d, { recursive: true, force: true })));
function pastaTemp() {
  const dir = mkdtempSync(path.join(tmpdir(), "entrada-"));
  criados.push(dir);
  return dir;
}

test("pasta de export dividido: partes na ordem do índice, nome da pasta", () => {
  assert.deepEqual(arquivosDaEntrada(partes), { nome: "partes", arquivos: nomesPartes });
});

test("índice: partes na ordem dele, nome sem o \" - índice\"", () => {
  const indice = path.join(partes, "Caderno sintético - índice.md");
  assert.deepEqual(arquivosDaEntrada(indice), { nome: "Caderno sintético", arquivos: nomesPartes });
});

test("arquivo comum: ele mesmo, nome sem a extensão", () => {
  assert.deepEqual(arquivosDaEntrada(path.join("entrada", "x.html")), { nome: "x", arquivos: [path.join("entrada", "x.html")] });
});

test("pasta com um só caderno (export com imagens, sem partes)", () => {
  const dir = pastaTemp();
  mkdirSync(path.join(dir, "imagens"));
  writeFileSync(path.join(dir, "caderno.md"), "x");
  assert.deepEqual(arquivosDaEntrada(dir), { nome: path.basename(dir), arquivos: [path.join(dir, "caderno.md")] });
});

test("parte que falta: erro com o nome dela", () => {
  const dir = pastaTemp();
  cpSync(partes, dir, { recursive: true });
  rmSync(path.join(dir, "Caderno sintético - parte 3.md"));
  assert.throws(() => arquivosDaEntrada(dir), /parte não encontrada: .*parte 3\.md/);
});

test("pasta sem índice e com vários cadernos: erro", () => {
  const dir = pastaTemp();
  writeFileSync(path.join(dir, "a.md"), "x");
  writeFileSync(path.join(dir, "b.md"), "x");
  assert.throws(() => arquivosDaEntrada(dir), /pasta sem caderno único/);
});
