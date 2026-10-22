# Gerar cards do Anki em lote — plano de implementação

> Documento histórico (2026-10-22). O estado atual, as decisões que mudaram este texto e as pendências estão em `docs/DOCUMENTACAO.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A partir de um caderno HTML/Markdown exportado pela extensão TEC, produzir um `.txt` de importação do Anki com 2 a 4 cards por questão no tipo de nota `Card Certo/Errado`, com baralho e etiqueta por card, validado por código.

**Architecture:** Scripts Node puros (sem npm) encadeados por uma skill do Claude Code: `extrair` (HTML/MD → `questoes.json` + lotes), `ja-no-anki` (opcional, AnkiConnect), subagentes geram `lote-NN.cards.json`, `validar` recusa cards fora do padrão, `montar` escreve o TXT e o relatório. A marcação dos cards e as regras de baralho/etiqueta são portas diretas de `extensao-tec`.

**Tech Stack:** Node 26 (ES modules, `node --test`, `node:assert/strict`, `fetch`), sem dependências. Claude Code skill + subagentes. AnkiConnect em `localhost:8765` (opcional).

**Spec:** `docs/superpowers/specs/2026-10-22-gerar-cards-anki-design.md`

## Global Constraints

- Sem dependências npm; só Node 26. `package.json` com `"type": "module"` e `"test": "node --test test/*.test.js"`.
- Tudo em português do Brasil: nomes de arquivos, funções, mensagens, commits (`feat:`, `test:`, `docs:`, `chore:`).
- Tipo de nota `Card Certo/Errado`; campos na ordem `Pergunta`, `Resposta`, `Explicação`, `Link Tec Concursos`.
- Marcação permitida nos cards: `b i u br p ul ol li blockquote table thead tbody tr th td sub sup` sem atributos, mais `<errado>` e `<certo>` (conversão idêntica a `extensao-tec/src/lib/anki-html.js`).
- TXT: UTF-8 sem BOM, TAB real, campos entre aspas duplas (aspas internas duplicadas), sem TAB nem quebra de linha dentro de campo, cabeçalhos `#separator:Tab`, `#html:true`, `#notetype:Card Certo/Errado`, `#deck column:5`, `#tags column:6`, `#columns:Pergunta\tResposta\tExplicação\tLink Tec Concursos\tBaralho\tEtiquetas`.
- Lotes de 8 questões; até 4 subagentes em paralelo; subagentes herdam modelo e esforço da sessão.
- Obsidian: somente leitura. Nenhum script ou subagente escreve no cofre.
- `entrada/`, `trabalho/`, `saida/` ficam fora do git (só `.gitkeep`).
- Alvo de entrada: o formato gerado por `extensao-tec/src/render/html.js` e `markdown.js` v1.1.0. Exports antigos não precisam funcionar.

## Review Focus

1. HTML do TEC com `<p>` sem fechar que vaza do enunciado para a alternativa (acontece no caderno real `TI Errei`): o extrator deve dar o enunciado e as alternativas corretos mesmo assim. → teste em Task 5.
2. Questão sem gabarito (`⚠ Gabarito não disponível` / `tem gabarito não disponível`): vai para `questoes.json` com aviso, fora dos lotes, e aparece no relatório. → testes em Task 5, 6, 7, 10.
3. Resposta de Certo/Errado com ponto, caixa diferente ou HTML (`Certo.`, `CERTO`, `<b>Certo</b>`): o validador recusa, porque o template só colore o valor exato. → teste em Task 9.
4. Explicação com aspas duplas, `&`, `<` literal e quebras de linha: o TXT precisa reabrir com o mesmo conteúdo num leitor TAB/aspas, e o HTML não pode ter `"` solta. → teste de ida e volta em Task 10.
5. Caderno reexportado maior (questões novas no fim) com lotes já gerados: rodar `extrair` de novo não refaz lotes prontos nem embaralha a numeração. → teste em Task 7.

---

### Task 1: Esqueleto do projeto e porta da marcação

**Files:**
- Create: `package.json`, `.gitignore`, `entrada/.gitkeep`, `trabalho/.gitkeep`, `saida/.gitkeep`, `config/baralhos.json`
- Create: `scripts/lib/marcacao.js` (cópia de `C:\Claude-Code\extensao-tec\src\lib\anki-html.js`)
- Test: `test/marcacao.test.js` (cópia de `C:\Claude-Code\extensao-tec\test\anki-html.test.js`, import ajustado)
- Delete: `COMO-USAR.md`, `PROMPT-CARD-CERTO-ERRADO.md`, `Prompt para gerar os cards anki.txt`, `Exemplo Card Anki.docx`
- Move: `TI Errei(Caderno filtrado + comentários).html` → `entrada/`

**Interfaces:**
- Produces: `marcacaoParaHtml(texto: string): string` em `scripts/lib/marcacao.js`.
- Produces: `config/baralhos.json` = `{"atualizadoEm":"2026-10-22","baralhos":["AFO","Auditoria","CASP","Contabilidade de Custos","Contabilidade Geral","Direito Administrativo","Direito Constitucional","Direito Tributário","Economia","ICMS","LTE Geral","NF-e ECD","Padrão","Português","Reforma Tributária","TI"]}`.

- [ ] **Step 1:** `git init`; criar `package.json` (`name: gerar-cards-anki`, `private: true`, `type: module`, script `test`); `.gitignore` com `entrada/*`, `trabalho/*`, `saida/*`, `!*/.gitkeep`, `node_modules/`.
- [ ] **Step 2:** Mover o HTML real para `entrada/`; apagar os 4 arquivos antigos; criar `config/baralhos.json`.
- [ ] **Step 3:** Copiar `anki-html.js` → `scripts/lib/marcacao.js` e `anki-html.test.js` → `test/marcacao.test.js` (import `../scripts/lib/marcacao.js`). Não alterar a lógica.
- [ ] **Step 4:** Run `npm test`. Expected: 21 testes passam.
- [ ] **Step 5:** Commit: `chore: esqueleto do projeto e porta da marcação dos cards`.

---

### Task 2: Etiqueta e baralho

**Files:**
- Create: `scripts/lib/etiqueta.js`, `scripts/lib/baralho.js`
- Test: `test/etiqueta.test.js`, `test/baralho.test.js`

**Interfaces:**
- Produces: `etiquetaAssunto(disciplina: string|null, assunto: string|null): string` (porta exata de `etiquetaAssunto` em `extensao-tec/src/lib/anki-cards.js`, inclusive o corte acima de 80 caracteres).
- Produces: `escolherBaralho(disciplina: string|null, sugerido: string|null, baralhos: string[]): string` — as 5 regras da spec §6.5, nesta ordem; retorna `""` quando não há disciplina. Nunca retorna `Padrão`/`Default` (comparação sem acento e caixa).

- [ ] **Step 1: Testes de etiqueta**

```js
test("monta Matéria::Assunto com _", () => assert.equal(etiquetaAssunto("TI - Redes de Computadores", "Topologias de Redes"), "TI_-_Redes_de_Computadores::Topologias_de_Redes"));
test("sem disciplina e assunto fica vazia", () => assert.equal(etiquetaAssunto(null, null), ""));
test("acima de 80 caracteres perde parênteses do assunto", () => assert.equal(etiquetaAssunto("TI - Ciência de Dados e Inteligência Artificial", "Governança e Qualidade de Dados (DAMA-DMBOK e Conceitos Relacionados)"), "TI_-_Ciência_de_Dados_e_Inteligência_Artificial::Governança_e_Qualidade_de_Dados"));
```

- [ ] **Step 2: Testes de baralho** (lista = a de `config/baralhos.json`)

```js
test("regra 1: nome igual à disciplina, sem acento", () => assert.equal(escolherBaralho("direito tributario", null, B), "Direito Tributário"));
test("regra 2: prefixo antes de ' - '", () => assert.equal(escolherBaralho("TI - Redes de Computadores", null, B), "TI"));
test("regra 3: sugestão exata", () => assert.equal(escolherBaralho("Contabilidade Pública", "CASP", B), "CASP"));
test("regra 3 ignora sugestão fora da lista ou Padrão", () => { assert.equal(escolherBaralho("Contabilidade Pública", "Casp", B), "Contabilidade Pública"); assert.equal(escolherBaralho("Contabilidade Pública", "Padrão", B), "Contabilidade Pública"); });
test("regra 4: nome da disciplina", () => assert.equal(escolherBaralho("Matemática Financeira", null, B), "Matemática Financeira"));
test("regra 5: sem disciplina fica vazio", () => assert.equal(escolherBaralho(null, "TI", B), "TI")); // sugestão válida ainda vale
test("sem disciplina nem sugestão", () => assert.equal(escolherBaralho(null, null, B), ""));
```

- [ ] **Step 3:** Run; expected FAIL (módulos inexistentes).
- [ ] **Step 4:** Implementar os dois módulos.
- [ ] **Step 5:** Run `npm test`; expected PASS.
- [ ] **Step 6:** Commit `feat: etiqueta Matéria::Assunto e escolha de baralho`.

---

### Task 3: HTML → texto limpo

**Files:**
- Create: `scripts/lib/html-texto.js`
- Test: `test/html-texto.test.js`

**Interfaces:**
- Produces: `htmlParaTexto(html: string): string` — decodifica entidades (nomeadas comuns + numéricas), `<strong>/<b>` → `<b>`, `<em>/<i>` → `<i>`, `<br>`, `</p>`, `</div>`, `</li>` → `\n`, `<li>` → `- `, tabelas: uma linha por `<tr>`, células separadas por TAB, `<img …>` → `[imagem]`, demais tags removidas, `&nbsp;` → espaço, espaços repetidos colapsados, no máximo uma linha em branco seguida, `trim()`.
- Produces: `contarImagens(html: string): number`.

- [ ] **Step 1: Testes**

```js
test("entidades e tags", () => assert.equal(htmlParaTexto('<p style="x">Dados s&atilde;o &#x201c;novos&#x201d; &amp; <strong>petr&oacute;leo</strong></p>'), 'Dados são “novos” & <b>petróleo</b>'));
test("tabela vira linhas com TAB", () => assert.equal(htmlParaTexto("<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>"), "A\tB\n1\t2"));
test("imagem vira marcador e é contada", () => { assert.equal(htmlParaTexto('x <img src="y"> z'), "x [imagem] z"); assert.equal(contarImagens('<img a><IMG b>'), 2); });
test("p sem fechar não quebra", () => assert.equal(htmlParaTexto("<p>a<p>b"), "a\nb"));
```

- [ ] **Step 2:** Run; FAIL. **Step 3:** Implementar com regex sequenciais (sem DOM). **Step 4:** Run; PASS. **Step 5:** Commit `feat: conversão de HTML do TEC em texto limpo`.

---

### Task 4: Fixtures geradas pelos renderers atuais da extensão

**Files:**
- Create: `scripts/dev/gerar-fixtures.mjs`, `test/fixtures/caderno.html`, `test/fixtures/caderno.md`, `test/fixtures/questoes-sinteticas.json`

**Interfaces:**
- Produces: as duas fixtures, renderizadas por `renderHtmlDocument(questoes, {titulo, dataExport, modo:"erradas-duvidas"})` e `renderMarkdownDocument(questoes, {…})` importados de `C:/Claude-Code/extensao-tec/src/render/html.js` e `markdown.js` (caminho absoluto no import; o script só roda nesta máquina e é documentado como tal).
- As 6 questões sintéticas (`questoes-sinteticas.json`, formato `Questao` de `extensao-tec/src/lib/model.js`), com `modoSelecao` por questão quando a extensão exigir:
  1. `id: "1001"`, múltipla escolha, disciplina `TI - Redes de Computadores`, assunto `Topologias de Redes`, gabarito `B`, `minhaResposta: "E"`, `acertouUltima: false`, sem comentário.
  2. `id: "1002"`, Certo/Errado (alternativas `C`/`E`), gabarito `E`, `minhaResposta: "C"`, comentário `<p>ERRADO. Texto do professor.</p>`.
  3. `id: "1003"`, múltipla escolha, **sem gabarito** (`gabarito: ""`, nenhuma `correta`).
  4. `id: "1004"`, enunciado com `<table>` e `<img src="https://x/y.png">`, gabarito `A`, `minhaResposta: "A"`, `acertouUltima: true`, percentuais com `D` como mais marcada.
  5. `id: "1005"`, `meta: {}` (sem disciplina/assunto), gabarito `C`.
  6. `id: "1006"`, enunciado com `<p>` não fechado antes das alternativas (reproduz o caderno real), gabarito `D`, `minhaResposta: "B"`.

- [ ] **Step 1:** Escrever o JSON das 6 questões e o script; rodar `node scripts/dev/gerar-fixtures.mjs`.
- [ ] **Step 2:** Conferir à mão: `caderno.html` tem 6 `class="questao"`; `caderno.md` tem 6 `## Questão`; a Q3 mostra `Gabarito não disponível`; a Q1 mostra só `B` e `E`.
- [ ] **Step 3:** Commit `test: fixtures de caderno geradas pelos renderers da extensão`.

---

### Task 5: Extrair do HTML

**Files:**
- Create: `scripts/lib/extrair-html.js`
- Test: `test/extrair-html.test.js`

**Interfaces:**
- Consumes: `htmlParaTexto`, `contarImagens` (Task 3).
- Produces: `extrairHtml(html: string): Questao[]` com o formato da spec §6.1: `{id, numero, link, disciplina, assunto, tipo, enunciado, alternativas:[{letra, texto, correta}], gabarito, armadilha, comentario, imagensOmitidas, avisos}`. Recorte por `<div class="questao">` … próximo `<div class="questao">` ou `</body>`; cabeçalho por `.ec-questao-cabecalho` (`Q{n}`, `#id` no `a.ec-questao-link`, depois `• Disciplina • Assunto`; sem link → `id: null`, `link: null`); alternativas por `<li class="correcao|erro">` → letra em `.questao-enunciado-alternativa-opcao`, texto em `.questao-enunciado-alternativa-texto` **sem** o `<span class="ec-tag-…">`; `tipo = "certo_errado"` quando as letras são só `C`/`E`; `gabarito` = letra da `li.correcao` (null se não houver); `armadilha` = letra da `li.erro` (null); comentário em `.ec-comentario .questao-enunciado-texto`; `avisos`: `"sem gabarito"`, `"imagem no enunciado"` (quando `imagensOmitidas > 0`), `"sem disciplina"`.

- [ ] **Step 1: Testes** (fixture `test/fixtures/caderno.html`)

```js
const qs = extrairHtml(html);
test("6 questões", () => assert.equal(qs.length, 6));
test("Q1 cabeçalho e alternativas", () => { const q = qs[0]; assert.equal(q.id, "1001"); assert.equal(q.numero, 1); assert.equal(q.link, "https://www.tecconcursos.com.br/questoes/1001"); assert.equal(q.disciplina, "TI - Redes de Computadores"); assert.equal(q.assunto, "Topologias de Redes"); assert.equal(q.tipo, "multipla"); assert.equal(q.gabarito, "B"); assert.equal(q.armadilha, "E"); assert.deepEqual(q.alternativas.map(a => a.letra), ["B", "E"]); assert.ok(!q.alternativas[0].texto.includes("gabarito correto")); });
test("Q2 certo/errado com comentário", () => { const q = qs[1]; assert.equal(q.tipo, "certo_errado"); assert.equal(q.gabarito, "E"); assert.equal(q.armadilha, "C"); assert.equal(q.comentario, "ERRADO. Texto do professor."); });
test("Q3 sem gabarito", () => { const q = qs[2]; assert.equal(q.gabarito, null); assert.ok(q.avisos.includes("sem gabarito")); });
test("Q4 tabela e imagem", () => { const q = qs[3]; assert.ok(q.enunciado.includes("\t")); assert.equal(q.imagensOmitidas, 1); assert.ok(q.avisos.includes("imagem no enunciado")); assert.equal(q.armadilha, "D"); });
test("Q5 sem disciplina", () => { const q = qs[4]; assert.equal(q.disciplina, null); assert.equal(q.assunto, null); assert.ok(q.avisos.includes("sem disciplina")); });
test("Q6 p sem fechar não vaza para a alternativa", () => { const q = qs[5]; assert.equal(q.gabarito, "D"); assert.ok(!q.alternativas[0].texto.includes(q.enunciado.slice(0, 20))); });
test("HTML que não é da extensão lança erro", () => assert.throws(() => extrairHtml("<html><body>oi</body></html>"), /formato não reconhecido/));
```

- [ ] **Step 2:** Run; FAIL. **Step 3:** Implementar. **Step 4:** Run; PASS.
- [ ] **Step 5:** Prova com o caderno real: `node -e` chamando `extrairHtml` sobre `entrada/TI Errei….html`; esperado 73 questões, 69 com comentário, nenhuma com `gabarito === null`, nenhuma alternativa contendo `gabarito correto`. Registrar o resultado no commit.
- [ ] **Step 6:** Commit `feat: extrator do caderno HTML da extensão`.

---

### Task 6: Extrair do Markdown

**Files:**
- Create: `scripts/lib/extrair-md.js`
- Test: `test/extrair-md.test.js`

**Interfaces:**
- Produces: `extrairMarkdown(md: string): Questao[]` com o mesmo formato da Task 5. Recorte por `## Questão {n}` até o próximo `## ` ou fim; disciplina/assunto da frase `A Questão {n}, de {Disciplina} › {Assunto}, tem gabarito **X** e corresponde a [#id](url)…` (ou `tem gabarito não disponível`); alternativas por `- **L)** texto (gabarito correto ✓|incorreto ✗)` (item pode ter linhas de continuação indentadas); `[imagem]`/`[imagem: …]` contam em `imagensOmitidas`; enunciado/comentário em texto como vêm (Markdown é texto limpo o suficiente; `**x**` → `<b>x</b>`, `*x*`/`_x_` → `<i>x</i>`).

- [ ] **Step 1:** Mesmos testes da Task 5 sobre `test/fixtures/caderno.md` (ajustar o teste do `<p>`: no MD ele não existe; substituir por "Q6 lê gabarito D e armadilha B").
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implementar. **Step 4:** Run; PASS. **Step 5:** Commit `feat: extrator do caderno Markdown da extensão`.

---

### Task 7: Lotes e o comando `extrair`

**Files:**
- Create: `scripts/lib/lotes.js`, `scripts/extrair.js`
- Test: `test/lotes.test.js`, `test/extrair-cli.test.js`

**Interfaces:**
- Produces: `montarLotes(questoes: Questao[], tamanho = 8): {numero: number, questoes: Questao[]}[]` — só questões sem `"sem gabarito"` em `avisos` e sem `jaNoAnki === true`; ordem do caderno; `numero` a partir de 1.
- Produces: `lotesPendentes(dirLotes: string): number[]` — números de lote cujo `lote-NN.cards.json` não existe.
- Produces: CLI `node scripts/extrair.js <arquivo>`: nome do caderno = basename sem extensão, com caracteres fora de `[A-Za-z0-9._-]` trocados por `_`; escreve `trabalho/<nome>/questoes.json` e `trabalho/<nome>/lotes/lote-NN.json` (`{numero, questoes}`); **não sobrescreve** `lote-NN.json` que já tenha `lote-NN.cards.json` ao lado; `.pdf` → sai com código 2 e a mensagem `PDF: o Claude deve ler o arquivo e escrever trabalho/<nome>/questoes.json; depois rode node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json`; `--so-lotes` só loteia a partir do JSON. Imprime resumo: `N questões, M puladas (sem gabarito: a; já no Anki: b), K lotes, P pendentes`.

- [ ] **Step 1: Testes de lotes**

```js
test("8 por lote, pulando sem gabarito e já no Anki", () => { const qs = Array.from({length: 19}, (_, i) => ({id: String(i), avisos: [], ...(i === 3 ? {avisos: ["sem gabarito"]} : {}), ...(i === 5 ? {jaNoAnki: true} : {})})); const lotes = montarLotes(qs); assert.deepEqual(lotes.map(l => l.questoes.length), [8, 8, 1]); assert.equal(lotes[0].numero, 1); });
test("lotes pendentes são os sem .cards.json", () => { /* dir temporário com lote-01.json, lote-01.cards.json, lote-02.json */ assert.deepEqual(lotesPendentes(dir), [2]); });
```

- [ ] **Step 2: Teste do CLI** (`child_process.execFileSync` sobre `test/fixtures/caderno.html` com `cwd` num diretório temporário): cria `questoes.json` com 6 questões e `lotes/lote-01.json` com 5; rodar de novo após criar `lote-01.cards.json` vazio não altera o `mtime` de `lote-01.json`; `.pdf` sai com código 2.
- [ ] **Step 3:** Run; FAIL. **Step 4:** Implementar. **Step 5:** Run; PASS.
- [ ] **Step 6:** Rodar no caderno real: `node scripts/extrair.js "entrada/TI Errei(Caderno filtrado + comentários).html"`; esperado `73 questões, 0 puladas, 10 lotes, 10 pendentes`.
- [ ] **Step 7:** Commit `feat: loteamento e comando extrair`.

---

### Task 8: `ja-no-anki` (AnkiConnect, opcional)

**Files:**
- Create: `scripts/lib/anki-connect.js`, `scripts/ja-no-anki.js`
- Test: `test/anki-connect.test.js`

**Interfaces:**
- Produces: `consultaJaNoAnki(id: string): string` → `"Link Tec Concursos:*questoes/${id}*"`; `contarNotas(resultado: unknown): number` (lista → length; outro → 0); `invocar(action: string, params = {}, url = "http://localhost:8765"): Promise<unknown>` (POST JSON `{action, version: 6, params}`; lança `Error("Anki fechado")` em falha de rede; lança com `error` da resposta quando não nulo).
- Produces: CLI `node scripts/ja-no-anki.js trabalho/<nome>`: para cada questão com id, `findNotes`; grava `jaNoAnki: true/false` e `notasNoAnki: n` em `questoes.json`; regrava os `lote-NN.json` **sem** `.cards.json` via `montarLotes`; atualiza `config/baralhos.json` com `deckNames`; Anki fechado → imprime `Anki fechado: seguindo sem verificar duplicatas` e sai com código 0. Nunca chama ação que altere o Anki.

- [ ] **Step 1: Testes** das três funções puras (`invocar` com `fetch` substituído por função global que devolve `{result: [1, 2], error: null}` e outra que lança).
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3:** Com o Anki aberto, rodar no caderno real; esperado: nenhuma questão `jaNoAnki` (os 76 cards atuais não são de TI - Ciência de Dados) ou as que forem listadas; `config/baralhos.json` regravado com `atualizadoEm` de hoje.
- [ ] **Step 4:** Commit `feat: verificação de questões já no Anki pelo AnkiConnect`.

---

### Task 9: Validador dos cards

**Files:**
- Create: `scripts/lib/validar-cards.js`, `scripts/validar.js`
- Test: `test/validar-cards.test.js`

**Interfaces:**
- Consumes: formato `lote-NN.cards.json` da spec §6.3: `{questoes: [{id, numero, baralho, cards: [{tipo, pergunta, resposta, explicacao}]}]}`.
- Produces: `validarCaderno({lotes: {numero, questoes}[], cards: Map<number, object|null>, baralhos: string[], texto?: (s) => string}): {lote: number, questao: string|null, problema: string}[]` — vazio = ok. Problemas (texto exato no início da mensagem): `lote sem cards.json`; `questão ausente no lote`; `questão repetida`; `questão fora do lote`; `menos de 2 cards`; `mais de 4 cards`; `sem card certo_errado`; `sem card aberta`; `resposta de certo_errado não é exatamente Certo ou Errado`; `pergunta de certo_errado termina em ?`; `pergunta de aberta não termina em ?`; `campo vazio: <nome>`; `TAB no campo <nome>`; `marcação proibida em <nome>: <trecho>` (detecta `**`, `##`, `[…](…)`, `<span`, `<div`, `style=`, `class=`, qualquer `<tag` fora da lista); `tag sem fechar em <nome>: <tag>`; `pergunta faz referência à questão: "<trecho>"` (lista: `a questão`, `a alternativa`, `o item acima`, `como vimos`, `desta questão`); `baralho fora da lista`; `baralho é Padrão`; `pergunta duplicada no caderno`.
- Produces: CLI `node scripts/validar.js trabalho/<nome>`: imprime uma linha por problema `lote 03 • #3872544 • <problema>`, ou `ok: N questões, M cards`; código 1 se houver problema.

- [ ] **Step 1: Testes**: um `.cards.json` válido (2 questões) → `[]`; e um caso para cada problema acima (um `test` por problema, asserção `assert.match(problemas[0].problema, /^<texto exato>/)`), incluindo `resposta: "Certo."`, `resposta: "CERTO"`, `resposta: "<b>Certo</b>"`, `resposta: " Certo"`.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3:** Commit `feat: validador dos cards gerados`.

---

### Task 10: TXT do Anki e relatório

**Files:**
- Create: `scripts/lib/csv-anki.js`, `scripts/lib/montar-txt.js`, `scripts/montar.js`
- Test: `test/csv-anki.test.js`, `test/montar-txt.test.js`

**Interfaces:**
- Consumes: `marcacaoParaHtml` (Task 1), `etiquetaAssunto`, `escolherBaralho` (Task 2).
- Produces (`csv-anki.js`): `campoAnki(texto: string): string` (aspas em volta, `"` → `""`, `\t` → espaço, `\r?\n` → `<br>`); `linhaAnki(campos: string[]): string`; `CABECALHO_ANKI: string` (as 6 linhas da spec §6.5, terminadas em `\n`); `lerTxtAnki(txt: string): string[][]` (leitor de ida e volta: ignora linhas `#`, campos entre aspas com `""`, separador TAB).
- Produces (`montar-txt.js`): `montarTxt({questoes: Questao[], cards: Map<number, object>, lotes, baralhos: string[]}): {txt: string, relatorio: string, totais: {questoes, cards, certoErrado, aberta, porBaralho: Record<string, number>, puladas: {semGabarito: string[], jaNoAnki: string[], imagem: string[]}}}`. Uma linha por card, na ordem do caderno; colunas: `marcacaoParaHtml(pergunta)`, `marcacaoParaHtml(resposta)`, `marcacaoParaHtml(explicacao)`, `link ?? ""`, `escolherBaralho(disciplina, baralhoSugerido, baralhos)`, `etiquetaAssunto(disciplina, assunto)`. Relatório em Markdown com: totais, cards por baralho, questões puladas por motivo (com `#id`), questões com imagem omitida (geradas, mas listadas para conferência), e o bloco fixo de importação: `Arquivo > Importar`, tipo de nota `Card Certo/Errado`, "Duplicatas: ignorar", conferir prévia.
- Produces: CLI `node scripts/montar.js trabalho/<nome>` → `saida/<nome>-cards.txt` (UTF-8 sem BOM) e `saida/<nome>-relatorio.md`; roda `validarCaderno` antes e recusa (código 1) se houver problema.

- [ ] **Step 1: Testes csv**

```js
test("campo com aspas, TAB e quebra", () => assert.equal(campoAnki('a "b"\tc\nd'), '"a ""b"" c<br>d"'));
test("cabeçalho exato", () => assert.equal(CABECALHO_ANKI, "#separator:Tab\n#html:true\n#notetype:Card Certo/Errado\n#deck column:5\n#tags column:6\n#columns:Pergunta\tResposta\tExplicação\tLink Tec Concursos\tBaralho\tEtiquetas\n"));
test("ida e volta", () => assert.deepEqual(lerTxtAnki(CABECALHO_ANKI + linhaAnki(["x \"y\"", "Certo", "<b>z</b> & w", "", "TI", ""]) + "\n"), [["x \"y\"", "Certo", "<b>z</b> & w", "", "TI", ""]]));
```

- [ ] **Step 2: Testes montar**: com as 6 questões sintéticas (Q3 sem gabarito, Q5 sem disciplina) e cards de exemplo: `txt` começa com `CABECALHO_ANKI`; número de linhas de dados = soma dos cards; linha da Q1 tem baralho `TI` e etiqueta `TI_-_Redes_de_Computadores::Topologias_de_Redes`; linha da Q5 tem baralho `""` e etiqueta `""`; `<errado>x</errado>` na explicação aparece como o span vermelho; `totais.puladas.semGabarito` = `["1003"]`; `relatorio` contém `#1003` e `Duplicatas: ignorar`; nenhum campo contém `\t` nem `\n` reais.
- [ ] **Step 3:** FAIL → implementar → PASS.
- [ ] **Step 4:** Commit `feat: montagem do TXT de importação e relatório`.

---

### Task 11: Prompt das regras e configuração do Obsidian

**Files:**
- Create: `prompt/regras-cards.md`, `config/obsidian.json`

**Interfaces:**
- Produces: `prompt/regras-cards.md` = porta de `REGRAS` + 5 `EXEMPLOS` de `extensao-tec/src/lib/anki-regras.js` com estas mudanças, e só estas: a seção "A mensagem" descreve o **lote** (`lote-NN.json`, lista de questões no formato da spec §6.1) em vez de `<questao>`; "minha resposta"/"Errei antes"/"Incorreta mais marcada"/"Resolução do chat" saem e entra `armadilha` (a incorreta exibida: a que o aluno marcou ou a mais marcada quando ele acertou com dúvida); "Onde mirar" passa a: a armadilha é o alvo; sem armadilha, o detalhe que decide o gabarito; nova seção "Obsidian (somente leitura)" com o procedimento da spec §6.3 (grep pelo id no cofre inteiro; senão 2–3 termos na pasta da disciplina; máximo 3 notas; proibido escrever); "Baralho" usa a lista de `config/baralhos.json` e manda devolver `""` sem disciplina; nova seção "Saída": escrever **somente** o arquivo `lote-NN.cards.json` no formato da spec §6.3, sem texto fora do JSON; os exemplos reescritos com o formato de entrada novo (campos `armadilha` em vez de `(minha resposta)`), saídas idênticas às da extensão. O caminho do cofre e a tabela disciplina → pasta vêm de `config/obsidian.json`.
- Produces: `config/obsidian.json` = `{"cofre": "D:\\Google Drive\\03-Inteligência Artificial (IA)\\Obsidian - Material Concursos", "pastas": {"TI": "TI", "Contabilidade Pública": "CASP", "CASP": "CASP", "Administração Financeira e Orçamentária": "AFO", "AFO": "AFO", "Direito Tributário": "Direito Tributário", "Economia": "Economia", "Auditoria": "Auditoria", "Contabilidade Geral": "Contabilidade Geral", "Reforma Tributária": "Reforma Tributária", "Português": "Português", "Direito Constitucional": "Direito Constitucional", "Direito Administrativo": "Direito Administrativo", "ICMS": "ICMS", "LTE Geral": "LTE Geral", "Contabilidade de Custos": "Contabilidade de Custos"}, "regra": "chave = disciplina do TEC ou o trecho antes de ' - '; sem correspondência, não consultar por pasta"}`.

- [ ] **Step 1:** Escrever os dois arquivos.
- [ ] **Step 2:** Verificação: `node -e` que carrega o prompt e confere que contém as strings `lote-NN.cards.json`, `armadilha`, `somente leitura`, e **não** contém `minha resposta`, `Resolução do chat`, `<questao>`.
- [ ] **Step 3:** Commit `feat: prompt de regras dos cards e configuração do Obsidian`.

---

### Task 12: Skill `/gerar-cards`, CLAUDE.md e README

**Files:**
- Create: `.claude/skills/gerar-cards/SKILL.md`, `CLAUDE.md`, `README.md`

**Interfaces:**
- Produces `SKILL.md` (frontmatter `name: gerar-cards`, `description: Gera o TXT de importação do Anki a partir de um caderno HTML/MD/PDF exportado da extensão TEC`). Passos, nesta ordem, com os comandos exatos:
  1. Validar o argumento (arquivo existe; extensão `.html`, `.md` ou `.pdf`). PDF: ler com a ferramenta de leitura, escrever `trabalho/<nome>/questoes.json` no formato da spec §6.1, rodar `node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json`. Demais: `node scripts/extrair.js "<arquivo>"`.
  2. `node scripts/ja-no-anki.js trabalho/<nome>` (sempre; o script trata Anki fechado).
  3. Informar ao aluno o resumo do extrair (sem esperar resposta).
  4. Para cada lote pendente (`lotes/lote-NN.json` sem `.cards.json`), despachar um subagente `general-purpose` **sem** `model` nem `effort`, no máximo 4 por vez, com o prompt: conteúdo integral de `prompt/regras-cards.md` + conteúdo de `config/obsidian.json` + conteúdo do `lote-NN.json` + a frase `Escreva o resultado em trabalho/<nome>/lotes/lote-NN.cards.json e nada mais. Não altere nenhum outro arquivo. Não escreva no cofre do Obsidian.` Esperar todos.
  5. `node scripts/validar.js trabalho/<nome>`; se houver problemas, reenviar ao subagente do lote só a lista de problemas daquele lote com a instrução de corrigir o `.cards.json`; repetir até `ok` (máximo 3 rodadas; depois, corrigir diretamente e registrar no relatório final).
  6. `node scripts/montar.js trabalho/<nome>`; entregar o caminho de `saida/<nome>-cards.txt`, o resumo de `saida/<nome>-relatorio.md` e os lembretes de importação.
- Produces `CLAUDE.md` (≤ 40 linhas): o que o projeto é, a estrutura de pastas, "use `/gerar-cards`", "só Node, sem npm", "Obsidian somente leitura", "não importar no Anki pelo AnkiConnect: o aluno importa o arquivo".
- Produces `README.md`: como exportar da extensão (HTML de preferência), onde colocar, o comando, como importar no Anki (Arquivo > Importar; conferir tipo de nota, separador TAB, HTML, "Duplicatas: ignorar"; baralho e etiqueta já vêm do arquivo), o que o relatório lista, e o que fazer quando o Anki está fechado (nada muda, só não pula repetidas).

- [ ] **Step 1:** Escrever os três arquivos.
- [ ] **Step 2:** Verificação: `claude` reconhece a skill (`/gerar-cards` aparece na lista de skills do projeto) — conferir abrindo uma sessão no projeto; ou, sem sessão, conferir o frontmatter com `head -5`.
- [ ] **Step 3:** Commit `docs: skill gerar-cards, CLAUDE.md e README`.

---

### Task 13: Amostra de 8 cards para o aluno validar (pedido do aluno)

**Files:**
- Modify: `scripts/extrair.js` (opção `--ate N`: loteia só as N primeiras questões elegíveis), `.claude/skills/gerar-cards/SKILL.md` (argumento opcional `--amostra`, que passa `--ate 4` e segue o fluxo normal)
- Test: `test/extrair-cli.test.js` (caso `--ate 2` gera um lote com 2 questões)

- [ ] **Step 1:** Teste do `--ate`; FAIL → implementar → PASS; commit `feat: opção --ate para gerar uma amostra`.
- [ ] **Step 2:** Rodar `/gerar-cards --amostra "entrada/TI Errei(Caderno filtrado + comentários).html"`: 4 questões → 8 a 16 cards (8 quando cada questão fica em 2).
- [ ] **Step 3:** Entregar `saida/<nome>-cards.txt` ao aluno com os cards também mostrados em texto (pergunta, resposta, explicação) para ele aprovar o estilo antes do caderno inteiro. Ajustes pedidos viram mudanças em `prompt/regras-cards.md`, com commit próprio.
- [ ] **Step 4:** Depois da aprovação, apagar `trabalho/<nome>/` e seguir para a Task 14.

---

### Task 14: Prova real com o caderno `TI Errei`

**Files:**
- Modify: nenhum (gera `trabalho/` e `saida/`, fora do git)

- [ ] **Step 1:** Rodar `/gerar-cards "entrada/TI Errei(Caderno filtrado + comentários).html"` de ponta a ponta.
- [ ] **Step 2:** Conferir: `validar` termina em `ok`; `saida/TI_Errei_Caderno_filtrado_+_comentários_-cards.txt` tem entre 146 e 292 linhas de dados; `lerTxtAnki` sobre o arquivo devolve 6 colunas em todas as linhas; todas as linhas têm baralho `TI`; nenhuma resposta de `certo_errado` fora de `Certo`/`Errado`.
- [ ] **Step 3:** Ler 5 cards de questões diferentes e conferir contra as regras (mira na armadilha, sem "a questão", tabela quando há conceitos vizinhos, sem dado inventado em relação ao comentário do professor).
- [ ] **Step 4:** Com o aluno presente: importar no Anki num baralho de teste, abrir um card, conferir cores, tabela, rodapé do TEC e etiqueta. Só depois importar de verdade (ou o aluno importa).
- [ ] **Step 5:** Registrar o que a prova ensinou (ajustes de prompt, problemas do validador) como issues no README ou correções em commits próprios.
