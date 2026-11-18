// Gera test/fixtures/caderno.html e caderno.md a partir de questoes-sinteticas.json,
// usando os renderers atuais da extensão irmã (C:\Claude-Code\extensao-tec), e
// test/fixtures/partes/: o mesmo caderno dividido em partes, com índice e imagens/,
// como a extensão grava um export grande.
// ATENÇÃO: o caminho da extensão é absoluto; este script só roda nesta máquina.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const RAIZ_EXTENSAO = "C:/Claude-Code/extensao-tec/extensao-chrome/src/render/";
const { renderHtmlDocument } = await import(pathToFileURL(RAIZ_EXTENSAO + "html.js").href);
const { renderMarkdownDocument, renderMarkdownDocuments, renderMarkdownIndex } = await import(
  pathToFileURL(RAIZ_EXTENSAO + "markdown.js").href
);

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

// Mesmos nomes de src/lib/plano-gravacao.js da extensão: "<base> - parte N.md" e "<base> - índice.md".
const MAX_CARACTERES_PARTE = 6000;
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
const pastaPartes = new URL("partes/", pasta);
rmSync(pastaPartes, { recursive: true, force: true });
mkdirSync(new URL("imagens/", pastaPartes), { recursive: true });
const documentos = renderMarkdownDocuments(questoes, info, MAX_CARACTERES_PARTE);
const largura = String(documentos.length).length;
const arquivos = documentos.map((d) => ({
  ...d,
  nome: `${info.titulo} - parte ${String(d.parte).padStart(largura, "0")}.md`,
}));
arquivos.forEach((a) => writeFileSync(new URL(a.nome, pastaPartes), a.texto));
writeFileSync(new URL(`${info.titulo} - índice.md`, pastaPartes), renderMarkdownIndex(arquivos, info));
["Q1-enunciado-1.png", "Q2-comentario-1.png"].forEach((n) => writeFileSync(new URL(`imagens/${n}`, pastaPartes), PNG_1X1));

console.log(`Fixtures geradas: ${questoes.length} questões; ${arquivos.length} partes`);
