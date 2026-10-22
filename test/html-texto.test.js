import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlParaTexto, contarImagens } from "../scripts/lib/html-texto.js";

test("entidades e tags", () => assert.equal(htmlParaTexto('<p style="x">Dados s&atilde;o &#x201c;novos&#x201d; &amp; <strong>petr&oacute;leo</strong></p>'), 'Dados são “novos” & <b>petróleo</b>'));
test("tabela vira linhas com TAB", () => assert.equal(htmlParaTexto("<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>"), "A\tB\n1\t2"));
test("imagem vira marcador e é contada", () => { assert.equal(htmlParaTexto('x <img src="y"> z'), "x [imagem] z"); assert.equal(contarImagens('<img a><IMG b>'), 2); });
test("p sem fechar não quebra", () => assert.equal(htmlParaTexto("<p>a<p>b"), "a\nb"));
test("&lt;b&gt; literal permanece texto", () => assert.equal(htmlParaTexto("<p>use &lt;b&gt; aqui</p>"), "use <b> aqui"));
