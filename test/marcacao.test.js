import test from "node:test";
import assert from "node:assert/strict";
import { marcacaoParaHtml } from "../scripts/lib/marcacao.js";

const ERRADO_ABRE = '<span style="color: rgb(231, 76, 60);"><b><strike>';
const ERRADO_FECHA = "</strike></b></span>";
const CERTO_ABRE = '<span style="color: rgb(52, 152, 219);"><b>';
const CERTO_FECHA = "</b></span>";

test("escapa script", () => {
  assert.equal(marcacaoParaHtml("<script>alert(1)</script>"), "&lt;script&gt;alert(1)&lt;/script&gt;");
});

test("tag permitida com atributo não passa", () => {
  assert.equal(marcacaoParaHtml('<b onclick="x()">a</b>'), '&lt;b onclick=&quot;x()&quot;&gt;a');
});

test("img com manipulador de evento fica escapada", () => {
  assert.equal(marcacaoParaHtml("<img src=x onerror=alert(1)>"), "&lt;img src=x onerror=alert(1)&gt;");
});

test("tags permitidas sem atributos voltam em minúsculas", () => {
  assert.equal(marcacaoParaHtml("<B>LRF</B> art. 4º"), "<b>LRF</b> art. 4º");
});

test("errado e certo viram os spans coloridos", () => {
  assert.equal(
    marcacaoParaHtml("<errado>disponibilizado</errado> <certo>desenvolvido</certo>"),
    `${ERRADO_ABRE}disponibilizado${ERRADO_FECHA} ${CERTO_ABRE}desenvolvido${CERTO_FECHA}`
  );
});

test("preserva entidades válidas e escapa & solto", () => {
  assert.equal(marcacaoParaHtml("a & b&nbsp;c"), "a &amp; b&nbsp;c");
  assert.equal(marcacaoParaHtml("&#123; &#x1F; &amp;"), "&#123; &#x1F; &amp;");
});

test("quebras de linha viram br, inclusive CRLF, CR e br do modelo", () => {
  assert.equal(marcacaoParaHtml("linha 1\nlinha 2<br/>3"), "linha 1<br>linha 2<br>3");
  assert.equal(marcacaoParaHtml("a\r\nb\rc<BR />d"), "a<br>b<br>c<br>d");
});

test("link javascript fica escapado", () => {
  assert.equal(
    marcacaoParaHtml('<a href="javascript:x">l</a>'),
    '&lt;a href=&quot;javascript:x&quot;&gt;l&lt;/a&gt;'
  );
});

test("tags aninhadas para quebrar o filtro não geram script", () => {
  const saida = marcacaoParaHtml("<scr<script>ipt>alert(1)</scr</script>ipt>");
  assert.equal(saida.includes("<script"), false);
  assert.equal(saida, "&lt;scr&lt;script&gt;ipt&gt;alert(1)&lt;/scr&lt;/script&gt;ipt&gt;");
});

test("entidade já escapada continua texto literal", () => {
  assert.equal(marcacaoParaHtml("&lt;script&gt;x&lt;/script&gt;"), "&lt;script&gt;x&lt;/script&gt;");
  assert.equal(marcacaoParaHtml("&lt;b&gt;x"), "&lt;b&gt;x");
});

test("tag fora da lista com atributo continua escapada", () => {
  assert.equal(marcacaoParaHtml("<errado onclick=x>t</errado>"), "&lt;errado onclick=x&gt;t");
});

test("fechamento sem abertura nunca carrega conteúdo da entrada", () => {
  assert.equal(marcacaoParaHtml("</errado>"), "");
  assert.equal(marcacaoParaHtml("</certo x=1>"), "&lt;/certo x=1&gt;");
});

test("tabela permitida passa, com espaços dentro do marcador rejeitados", () => {
  assert.equal(marcacaoParaHtml("<table><tr><td>1</td></tr></table>"), "<table><tr><td>1</td></tr></table>");
  assert.equal(marcacaoParaHtml("< b>x"), "&lt; b&gt;x");
});

test("entrada não string vira vazio", () => {
  assert.equal(marcacaoParaHtml(undefined), "");
});

test("entidades numéricas de < e > ficam como estão", () => {
  assert.equal(marcacaoParaHtml("&#60;script&#62;"), "&#60;script&#62;");
});

test("marcadores malformados ficam escapados", () => {
  assert.equal(marcacaoParaHtml("<b/onload=x>"), "&lt;b/onload=x&gt;");
  assert.equal(marcacaoParaHtml("<br/ onload>"), "&lt;br/ onload&gt;");
  assert.equal(marcacaoParaHtml("<b\t>"), "&lt;b\t&gt;");
  assert.equal(marcacaoParaHtml("<br\n/>"), "&lt;br<br>/&gt;");
});

test("abertura sem fechamento é fechada no fim, em ordem inversa", () => {
  assert.equal(marcacaoParaHtml("<errado>x"), `${ERRADO_ABRE}x${ERRADO_FECHA}`);
  assert.equal(marcacaoParaHtml("<b><i>x"), "<b><i>x</i></b>");
});

test("fechamento órfão some", () => {
  assert.equal(marcacaoParaHtml("</td>"), "");
  assert.equal(marcacaoParaHtml("a</p>b"), "ab");
});

test("fechar um elemento externo fecha os internos abertos", () => {
  assert.equal(marcacaoParaHtml("<b><i>x</b>"), "<b><i>x</i></b>");
});

test("tr, td e li fora do contêiner do campo são descartados", () => {
  assert.equal(marcacaoParaHtml("<tr><td>a</td></tr>"), "a");
  assert.equal(marcacaoParaHtml("<li>a</li>"), "a");
});

test("quebras de linha ao lado de tabela e lista não viram br", () => {
  assert.equal(marcacaoParaHtml("<table>\n<tr><td>a</td></tr>\n</table>"), "<table><tr><td>a</td></tr></table>");
  assert.equal(marcacaoParaHtml("<ul>\n<li>a</li>\n<li>b</li>\n</ul>"), "<ul><li>a</li><li>b</li></ul>");
  assert.equal(marcacaoParaHtml("<ul> \r\n\t<li>a</li>\r\n</ul>"), "<ul><li>a</li></ul>");
  assert.equal(marcacaoParaHtml("a\nb <b>c</b>\nd"), "a<br>b <b>c</b><br>d");
});
