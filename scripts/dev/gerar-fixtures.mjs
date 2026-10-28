// Gera test/fixtures/caderno.html e caderno.md a partir de questoes-sinteticas.json,
// usando os renderers atuais da extensão irmã (C:\Claude-Code\extensao-tec).
// ATENÇÃO: o caminho da extensão é absoluto; este script só roda nesta máquina.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const RAIZ_EXTENSAO = "C:/Claude-Code/extensao-tec/extensao-chrome/src/render/";
const { renderHtmlDocument } = await import(pathToFileURL(RAIZ_EXTENSAO + "html.js").href);
const { renderMarkdownDocument } = await import(pathToFileURL(RAIZ_EXTENSAO + "markdown.js").href);

const pasta = new URL("../../test/fixtures/", import.meta.url);
const questoes = JSON.parse(readFileSync(new URL("questoes-sinteticas.json", pasta), "utf8"));
const info = {
  titulo: "Caderno sintético",
  dataExport: "2026-10-22",
  modo: "ultima-resolucao",
  escopo: "erradas-duvidas",
};

writeFileSync(new URL("caderno.html", pasta), renderHtmlDocument(questoes, info));
writeFileSync(new URL("caderno.md", pasta), renderMarkdownDocument(questoes, info));
console.log(`Fixtures geradas: ${questoes.length} questões`);
