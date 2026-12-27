# gerar-cards-anki — documentação do projeto

Estado em 2026-12-27, `main` (Markdown `schema_version: 2` da extensão, com imagens e partes, seção 10 item 12).
Repositório: https://github.com/jorgecassianojr/gerar-cards-anki

Este documento registra o que o projeto faz, como foi construído, por que cada decisão foi tomada, o que está pendente e como continuar. É a referência para retomar o trabalho. O desenho original está em `docs/superpowers/specs/2026-10-22-gerar-cards-anki-design.md` e o plano em `docs/superpowers/plans/2026-10-22-gerar-cards-anki.md`; onde o código divergiu deles, vale o que está aqui (ver seção 9).

---

## 1. Para que serve

O aluno estuda para concursos de auditor fiscal e resolve questões no TEC Concursos. A extensão de navegador dele (`C:\Claude-Code\extensao-tec`) exporta cadernos de questões **erradas** ou **acertadas com dúvida**. Este projeto lê um caderno desses e produz **um único arquivo `.txt`** que o Anki importa de uma vez, com 2 a 4 cards por questão, no tipo de nota `Card Certo/Errado` que o aluno já usa.

Os cards miram a **armadilha**: a alternativa errada que pegou o aluno (ou a mais marcada pelos outros, quando ele acertou com dúvida). O objetivo é que, na próxima questão daquele tipo, ele não caia no mesmo erro.

A extensão já criava cards de uma questão por vez, pela API da Anthropic, enquanto o aluno estudava. Este projeto é a "fase 2" prevista na spec da extensão (`extensao-tec/docs/superpowers/specs/2026-10-21-cards-anki-design.md` §12): gerar em lote pelo Claude Code local, usando a assinatura em vez de crédito de API.

## 2. Como usar (resumo)

1. Exportar o caderno na extensão TEC em **Markdown** (preferido: as figuras vão em `imagens/` e chegam aos subagentes) ou HTML.
2. Colocar o arquivo em `entrada/`. Export em Markdown com imagens ou dividido em partes vem numa pasta: passe a pasta inteira (ou o `… - índice.md`), sem juntar nem tirar nada dela.
3. No Claude Code, dentro do projeto: `/gerar-cards --amostra "entrada/<caderno>.html"` para provar com 4 questões, ou `/gerar-cards "entrada/<caderno>.html"` para o caderno inteiro.
4. Responder à pergunta **"Baralho de teste ou baralho final?"**, ou já dizer no pedido ("baralho final", ou um baralho para o caderno inteiro, como "Baralho CASP").
5. Se aparecer, responder para onde vão as questões de um baralho que não existe no Anki (baralho existente ou criar o novo).
6. No Anki: Arquivo > Importar o `saida/<nome>-cards.txt`. Conferir tipo de nota `Card Certo/Errado`, separador Tab, HTML permitido, Duplicatas: ignorar.

Detalhes de uso para o aluno estão no `README.md`.

## 3. Dependências externas

| O quê | Onde | Papel | Se faltar |
|---|---|---|---|
| Node.js 26 | sistema | roda os scripts e os testes | nada funciona |
| Claude Code | sistema | executa a skill e os subagentes que escrevem os cards | sem geração de cards |
| Extensão TEC | `C:\Claude-Code\extensao-tec` | produz o HTML/MD de entrada; o formato alvo é o de `extensao-chrome/src/render/html.js` e `markdown.js` (versão de 2026-10, com atributos nas divs e etiqueta da resposta do aluno; Markdown `schema_version: 2` de 2026-11, com ficha, caminho do assunto, `imagens/` e partes; o formato antigo continua aceito) | sem entrada; se o formato mudar, o extrator quebra ("formato não reconhecido"): regerar as fixtures (seção 13, item 5) |
| Cofre do Obsidian | `D:\Google Drive\03-Inteligência Artificial (IA)\Obsidian - Material Concursos` | **somente leitura**: resoluções prontas de questões, por id ou pelas pastas `pastasObsidian` | **obrigatório** (regra do aluno, 2026-10-28): o `extrair` para com código 2 (`cofre do Obsidian não encontrado`), o subagente não escreve cards, e a skill pergunta ao aluno e não segue sem o cofre |
| Anki + tipo de nota `Card Certo/Errado` | `C:\Users\Jorge\AppData\Local\Programs\Anki` | recebe o TXT; o template dá cores, caixas, tabelas e o rodapé do TEC | o TXT importa, mas sem o visual |
| AnkiConnect (complemento `2055492159`) | Anki, `localhost:8765` | achar os cards que o aluno já tem de cada questão e atualizar a lista de baralhos | `ja-no-anki` para (código 2) e pede para abrir o Anki |

Não há dependências npm. Isso é regra do projeto.

## 4. Arquitetura e fluxo

```
entrada/<caderno>.html|.md|.pdf | pasta do export (partes + índice, imagens/)
   │ 1. node scripts/extrair.js "<arquivo|pasta>"  → trabalho/<nome>/questoes.json + lotes/lote-NN.json, com pastasObsidian
   │    aviso "Sem pasta do Obsidian"? pergunta ao aluno, apelido em config/obsidian.json, extrair --so-lotes
   │ 2. node scripts/ja-no-anki.js trabalho/<nome> → grava cardsExistentes (Anki + outros cadernos), regrava lotes, atualiza config/baralhos.json
   │    pergunta ao aluno, uma por questão com cards: quer mais? → node scripts/mais-cards.js trabalho/<nome> <id>…
   │    (amostra: node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json --ate 4)
   │ 3. Claude Code: 1 subagente por lote pendente → lotes/lote-NN.cards.json
   │ 4. node scripts/validar.js trabalho/<nome>    → ok, ou lista de problemas (corrige e repete)
   │ 5. pergunta: baralho de teste ou final? (pula se o pedido já disse)
   │ 6. node scripts/montar.js trabalho/<nome> [--baralho "Teste" | "<baralho pedido>"] [--destino "<novo>=<baralho>"] → saida/<nome>-cards.txt + -relatorio.md
   │    "Baralho novo" (código 2)? pergunta ao aluno, um baralho por vez, e roda de novo com --destino
   ▼
Anki: Arquivo > Importar
```

A skill `.claude/skills/gerar-cards/SKILL.md` encadeia essas etapas. Os scripts são determinísticos e testados; a única parte feita por LLM é a etapa 3, e ela é cercada pelo validador.

`<nome>` é o nome do arquivo sem extensão (da pasta, se a entrada for a pasta do export; do índice sem ` - índice`, se for o índice), com todo caractere fora de `[A-Za-z0-9._-]` trocado por `_`. Exemplo: `TI Errei(Caderno filtrado + comentários).html` → `TI_Errei_Caderno_filtrado___coment_rios_`.

### 4.1 Estrutura de pastas

```
.claude/skills/gerar-cards/SKILL.md  orquestração (lida pela sessão do Claude Code)
CLAUDE.md                            contexto curto para sessões do Claude Code
README.md                            uso, para o aluno
config/baralhos.json                 baralhos do Anki (versionado; ja-no-anki regrava)
config/obsidian.json                 caminho do cofre + apelidos disciplina → pasta
prompt/regras-cards.md               prompt dos subagentes geradores (≈32 KB, com 5 exemplos)
scripts/extrair.js                   CLI: caderno → questoes.json + lotes
scripts/ja-no-anki.js                CLI: cards existentes por questão (AnkiConnect só leitura + histórico local)
scripts/mais-cards.js                CLI: libera questões que já têm cards, depois do sim do aluno
scripts/validar.js                   CLI: valida os .cards.json
scripts/montar.js                    CLI: TXT de importação + relatório
scripts/lib/*.js                     núcleo puro e testado (ver seção 6)
scripts/dev/gerar-fixtures.mjs       regera as fixtures a partir dos renderers da extensão
test/*.test.js                       node --test
test/fixtures/                       caderno.html, caderno.md, partes/ (export dividido, com índice e imagens/), questoes-sinteticas.json, baralhos.json
entrada/ trabalho/ saida/            fora do git (só .gitkeep)
docs/                                este documento, a spec, o plano e registros/ (o que mudou em cada revisão, com como desfazer)
```

## 5. Contratos de dados

### 5.1 Questão (`trabalho/<nome>/questoes.json`, lista)

```js
{
  id: "3989935" | null,            // número no TEC
  numero: 12,                      // posição no caderno
  link: "https://www.tecconcursos.com.br/questoes/3989935" | null,
  disciplina: "TI - Ciência de Dados e Inteligência Artificial" | null,
  assunto: "Dados Estruturados, Não-Estruturados e Semiestruturados" | null,
  tipo: "certo_errado" | "multipla",
  enunciado: "texto limpo, com <b>/<i>, tabelas em linhas com TAB, [imagem] ou [imagem: C:\…\imagens\Q2-enunciado-1.jpg]",
  alternativas: [{ letra: "D", texto: "…", correta: true }, { letra: "A", texto: "…", correta: false }],
  gabarito: "D" | null,
  armadilha: "A" | null,           // a incorreta exibida no caderno
  comentario: "texto do professor" | null,
  imagensOmitidas: 0,              // imagens do enunciado + alternativas sem arquivo ([imagem]); as salvas vêm com caminho e não contam
  avisos: ["sem gabarito", "imagem no enunciado", "sem disciplina"],
  pastasObsidian: ["TI"],          // gravada pelo extrair: subpastas do cofre da disciplina; [] = nenhuma
  cardsExistentes: [               // só depois do ja-no-anki; [] = nenhum card achado
    { origem: "anki" | "caderno <nome>", pergunta: "texto", resposta: "texto", explicacao: "texto" }
  ],
  maisCards: true                  // só depois do mais-cards: o aluno pediu mais cards
}
```

Questão com `cardsExistentes` não vazio e sem `maisCards` fica fora dos lotes (`motivoPulo` = `"já tem cards"`). Os lotes levam `cardsExistentes` e `maisCards`: o subagente lê os cards antigos para mirar outro ponto, o validador compara contra eles e o `montar` confia no `maisCards` do lote mesmo que o `questoes.json` tenha sido reextraído.

O caderno exportado mostra **só duas alternativas**: a correta e uma incorreta. Qual incorreta depende do modo de exportação da extensão: nos modos "erradas" e "última resolução" é a que o aluno marcou (ou, se ele acertou depois, a que errou antes); no modo "tudo", a mais marcada pelos usuários do site. Desde 2026-10, a extensão escreve a etiqueta da resposta do aluno ao lado da alternativa (`sua resposta — errou`, `você já errou esta (depois acertou)`, `sua resposta — acertou, mas ficou em dúvida entre as outras`); os extratores a descartam junto com a tag do gabarito. Por isso o campo se chama `armadilha`: é a incorreta exibida, o alvo dos cards em qualquer modo.

A chave de uma questão em todo o código é `id ?? "n:" + numero` (`chaveQuestao` em `scripts/lib/lotes.js`).

### 5.2 Lote (`lotes/lote-NN.json`)

`{ "numero": 3, "questoes": [Questão, …] }`, até 8 questões (`TAMANHO_LOTE`).

### 5.3 Cards de um lote (`lotes/lote-NN.cards.json`, escrito pelo subagente)

```json
{ "questoes": [ { "id": "3872544", "numero": 1, "baralho": "TI", "cards": [
  { "tipo": "certo_errado", "pergunta": "afirmação sem ?", "resposta": "Certo|Errado", "explicacao": "…" },
  { "tipo": "aberta", "pergunta": "pergunta com ?", "resposta": "curta", "explicacao": "…" } ] } ] }
```

Marcação permitida nos campos: `b i u br p ul ol li blockquote table thead tbody tr th td sub sup` sem atributos, mais `<errado>…</errado>` (vira vermelho riscado) e `<certo>…</certo>` (vira azul negrito). O resto é escapado na montagem.

### 5.4 TXT de importação (`saida/<nome>-cards.txt`)

```
#separator:Tab
#html:true
#notetype:Card Certo/Errado
#deck column:5
#tags column:6
#columns:Pergunta	Resposta	Explicação	Link Tec Concursos	Baralho	Etiquetas
"…"	"Errado"	"…<span style=""color: rgb(231, 76, 60);""><b><strike>x</strike></b></span>…"	"https://www.tecconcursos.com.br/questoes/3872544"	"TI"	"TI_-_Ciência_de_Dados_e_Inteligência_Artificial::Ciência_de_Dados_-_Objetivos_e_Etapas"
```

UTF-8 sem BOM, `\n`, todos os campos entre aspas, aspas internas duplicadas, nenhum TAB ou quebra de linha real dentro de campo. Por que TXT e não `.apkg`: o `.apkg` carrega uma cópia do tipo de nota e pode duplicar ou sobrescrever o template do aluno; o TXT usa o tipo que já existe.

Por causa do `#deck column:5`, o baralho escolhido na tela de importação **é ignorado** para linhas com a coluna 5 preenchida. Daí a opção `--baralho` (seção 7.4).

### 5.5 Configuração

- `config/baralhos.json`: `{"atualizadoEm": "2026-10-22", "baralhos": [16 nomes]}`. Nasce com o projeto; `ja-no-anki` regrava com `deckNames`.
- `config/obsidian.json`: `{"cofre": "D:\\…", "pastas": {"TI": "TI", "Contabilidade Pública": "CASP", …}, "regra": "…"}`. O `extrair` liga cada disciplina a subpastas do cofre (`pastasObsidian` em `scripts/lib/obsidian.js`): tenta a disciplina inteira, o trecho antes de `" - "` e o trecho antes de `" ("`, cada um primeiro como apelido em `pastas` e depois como nome de subpasta; só vale subpasta que existe no cofre. `pastas` só precisa dos apelidos, quando o nome do TEC difere do da pasta (`"Informática": "TI"`, `"Economia e Finanças Públicas": "Economia"`); o valor pode ser uma lista quando a disciplina do TEC cobre mais de uma pasta (`"Legislação Tributária dos Estados e do Distrito Federal": ["Auditoria NFE", "ICMS", "LTE Geral"]`), e o subagente procura em todas.
- Variáveis de ambiente (usadas nos testes): `ANKI_CONNECT_URL` (padrão `http://localhost:8765`), `ANKI_CONFIG_DIR` (padrão `<raiz>/config`).

## 6. Módulos (`scripts/lib/`)

| Arquivo | Exporta | Faz |
|---|---|---|
| `marcacao.js` | `marcacaoParaHtml`, `TAGS_PERMITIDAS`, `MARCAS` | Cópia de `extensao-tec/src/lib/anki-html.js`: converte a marcação dos cards em HTML seguro, `<errado>`/`<certo>` nos spans coloridos, quebras em `<br>`. O template do Anki executa JS, então nada da entrada vira atributo. |
| `etiqueta.js` | `etiquetaAssunto` | Porta da extensão: `Matéria::Assunto`, espaços → `_`, acima de 80 caracteres tira parênteses do assunto. |
| `baralho.js` | `escolherBaralho` | 5 regras em ordem: nome igual à disciplina (sem acento/caixa); trecho antes de `" - "`; sugestão exata do LLM; nome da disciplina (baralho novo: o `montar` para e a skill pergunta ao aluno); vazio. Nunca `Padrão`/`Default`. |
| `html-texto.js` | `htmlParaTexto`, `contarImagens` | HTML do TEC → texto limpo por regex sequenciais (sem DOM), tolerante a `<p>` sem fechar. |
| `tipo-questao.js` | `tipoPorAlternativas`, `normalizar` | `certo_errado` só se as letras ⊆ {C,E} **e** os textos forem "Certo"/"Errado". |
| `extrair-html.js` | `extrairHtml` | Recorta o HTML da extensão pelos marcadores do renderer (`div.questao`, `.ec-questao-cabecalho`, `li.correcao`/`li.erro`, `.ec-comentario`). Os marcadores de questão, alternativas e comentário aceitam atributos depois da classe (`id`, `data-id`, `data-numero`, `data-busca`, desde 2026-10) e o formato antigo sem eles. |
| `extrair-md.js` | `extrairMarkdown` | Mesmo contrato para o Markdown da extensão (`## Questão n — Disciplina › Assunto`, frase "tem gabarito **X**"; no schema 2, título com o caminho inteiro `Matéria › … › Assunto` e ficha `- campo: valor`: matéria da ficha, assunto = último nível, gabarito da ficha quando faltam as alternativas). A tag `(gabarito …)` pode vir seguida de ` — <etiqueta da resposta do aluno>`. Figura salva (`![…](imagens/…)`) vira `[imagem: caminho]` pelo `resolverImagem` (o CLI confere se o arquivo existe); as demais, `[imagem]`. |
| `entrada.js` | `arquivosDaEntrada` | Arquivo, pasta do export ou `… - índice.md` → nome do caderno e arquivos na ordem (partes pelos links do índice; erro se faltar parte). |
| `cards-existentes.js` | `textoPlano`, `parecidas`, `juntarCards`, `lerHistorico` | Texto sem tags (mantém o `<`/`>` que vem de `&lt;`/`&gt;`); "parecidas" = igual depois de normalizar ou ≥ 80 % das palavras em comum; junta Anki + histórico sem repetir pergunta; lê os `.cards.json` dos outros cadernos de `trabalho/` (o atual fica de fora). |
| `lotes.js` | `TAMANHO_LOTE`, `chaveQuestao`, `idDaQuestao`, `motivoPulo`, `montarLotes`, `planejarLotes`, `nomeLote`, `numerosDeLotes`, `temCards`, `lotesPendentes` | Lógica pura de lotes e retomada. |
| `obsidian.js` | `pastasObsidian`, `anotarPastas`, `disciplinasSemPasta`, `listarSubpastas` | Disciplina → subpastas do cofre (só leitura: lista o primeiro nível do cofre). |
| `lotes-disco.js` | `lerLotesComCards`, `gravarLotes` | Mantém lotes com `.cards.json`, apaga os sem, grava os novos. Usado por `extrair` e `ja-no-anki`. |
| `anki-connect.js` | `URL_PADRAO`, `consultaJaNoAnki`, `contarNotas`, `cardsDasNotas`, `invocar` | Cliente mínimo; busca por id exato; `notesInfo` → cards em texto; falha de rede → `Error("Anki fechado")`. |
| `validar-cards.js` | `validarCaderno`, `FRASES_DE_REFERENCIA` | Todas as regras dos cards (seção 7.3). |
| `caderno-disco.js` | `lerBaralhos`, `lerLotesECards`, `formatarProblema` | Leitura comum a `validar` e `montar`. |
| `csv-anki.js` | `CABECALHO_ANKI`, `campoAnki`, `linhaAnki`, `lerTxtAnki` | Formato do TXT e leitor de ida e volta (usado nos testes). |
| `montar-txt.js` | `montarTxt` | Linhas do TXT na ordem lote → questão → card, pula quem já tem cards e não foi liberado, relatório em Markdown (já tinham cards; mais cards a pedido); `destinos` troca o baralho escolhido; `baralhosNovos` lista os baralhos fora de `config/baralhos.json` (sem `--baralho` nem `--destino`), com questões e contagem. |

## 7. CLIs

Todos rodam a partir da raiz do projeto. Código 0 = ok, 1 = problemas de validação, 2 = erro de uso ou de entrada (mensagem sem stack trace).

### 7.1 `extrair.js`

```
node scripts/extrair.js "<arquivo.html|.md>" [--ate N]
node scripts/extrair.js "<pasta do export>" | "<… - índice.md>" [--ate N]
node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json [--ate N]
```

Imprime `N questões, M puladas (sem gabarito: a; já têm cards: b), K lotes, P pendentes`. Grava `pastasObsidian` em cada questão (também com `--so-lotes`, que por isso regrava o `questoes.json`: `ja-no-anki` e `mais-cards` refazem os lotes a partir dele) e avisa `Sem pasta do Obsidian`, com as disciplinas sem pasta e quantas questões cada uma tem; a skill para no aviso e pergunta ao aluno. Sem `config/obsidian.json` ou sem o cofre, sai com código 2 antes de gravar qualquer coisa (`cofre do Obsidian não encontrado`): regra do aluno, nenhum card sem consultar o cofre. Os testes que rodam o `extrair` usam um cofre falso (`test/cofre-falso.js`). PDF sai com código 2 e a instrução para o Claude escrever o `questoes.json` à mão. Pasta: usa o `… - índice.md` dela (export dividido) ou o único `.md`/`.html`; as partes saem na ordem do índice, e parte que falta é erro (código 2). Figura salva em `imagens/` ao lado do `.md` vai para o texto com o caminho absoluto, se o arquivo existir e estiver dentro de `imagens/` (destino que sai da pasta vira `[imagem]`: o subagente abre o arquivo). `questoes.json` é sempre regravado; ver retomada em 7.5.

### 7.2 `ja-no-anki.js`

```
node scripts/ja-no-anki.js trabalho/<nome>
```

Regra do aluno (2026-10-23): nunca gerar cards repetidos. Para cada questão, o id é `id` ou, sem ele, o número do link (`idDaQuestao`). Busca:

- no Anki: `findNotes "Link Tec Concursos:re:(^|[^0-9])<id>([^0-9]|$)"` (entre aspas, porque o nome do campo tem espaços; id exato, acha o link em qualquer formato ou o número sozinho) e `notesInfo` das notas achadas;
- no histórico local: os `lote-NN.cards.json` dos outros cadernos em `trabalho/` (cards gerados e talvez ainda não importados).

O que achar vai para `cardsExistentes` (sem repetir pergunta), e a questão sai dos lotes. A saída termina com um bloco por questão a decidir (`#id • assunto • link • N cards` e os cards, `[origem] pergunta → resposta`): a skill pergunta ao aluno, uma pergunta por questão, se ele quer mais cards. Não entram no bloco as questões já liberadas e as que já têm lote com cards neste caderno. Arquivo ilegível do histórico (card nulo é só ignorado) ou erro do AnkiConnect no meio da verificação: código 2, nada gravado. Usa só `version`, `findNotes`, `notesInfo`, `deckNames` (um teste garante). Anki fechado: `Anki fechado: abra o Anki e rode de novo…`, código 2, não toca em arquivo.

### 7.2a `mais-cards.js`

```
node scripts/mais-cards.js trabalho/<nome> <id> [<id> ...]
```

Roda depois do sim do aluno. Marca `maisCards: true` nas questões e regrava os lotes (elas voltam, com os `cardsExistentes`). Recusa com código 2, sem gravar nada, id fora do caderno, questão sem cards existentes e questão que já tem lote com cards neste caderno. O `extrair` regrava o `questoes.json` e apaga o `maisCards` das questões ainda não geradas: o `ja-no-anki` seguinte as lista de novo, e o aluno é perguntado de novo.

### 7.3 `validar.js`

```
node scripts/validar.js trabalho/<nome>
```

Saída `ok: N questões, M cards` ou uma linha por problema `lote 03 • #3872544 • <problema>`. Problemas: lote sem cards.json; cards.json inválido; questão ausente/repetida/fora do lote; menos de 2 ou mais de 4 cards; sem card certo_errado; sem card aberta; tipo inválido; resposta de certo_errado não é exatamente Certo ou Errado; pergunta de certo_errado termina em ?; pergunta de aberta não termina em ?; campo vazio; TAB no campo; marcação proibida (tags fora da lista, atributos, Markdown); tag sem fechar; pergunta faz referência à questão (frases inteiras, com fronteira Unicode); baralho fora da lista; baralho é Padrão; pergunta duplicada no caderno; pergunta repete card existente da questão (igual ou quase igual, `parecidas`).

### 7.4 `montar.js`

```
node scripts/montar.js trabalho/<nome> [--baralho "<nome>"] [--destino "<baralho novo>=<baralho>"]…
```

Valida antes e recusa (código 1) se houver problema. Grava `saida/<nome>-cards.txt` e `saida/<nome>-relatorio.md`. `--baralho` força a coluna 5 em todas as linhas: baralho de teste, ou o baralho que o aluno pediu para o caderno inteiro (ex.: `--baralho "CASP"`, `--baralho "NF-e ECD"`); rodar de novo sem a opção regrava o arquivo com o baralho de cada questão (o que o subagente escolheu), com os mesmos cards.

Sem `--baralho`, se alguma questão iria para um baralho que não está em `config/baralhos.json` (a disciplina do TEC sem baralho igual, como "Administração Geral e Pública"), o `montar` não grava nada e sai com código 2 e o bloco `Baralho novo: …`: uma linha por baralho (`"<baralho>" • N questões, M cards`) e uma por questão (`#id • assunto • link`). A skill pergunta ao aluno e roda de novo com um `--destino "<baralho novo>=<baralho>"` por baralho (repetível): um baralho existente, ou o mesmo nome dos dois lados para criar (qualquer nome à direita vale, porque foi o aluno que escolheu). `--destino` sem `=` ou com um lado vazio sai com 2 e o uso.

### 7.5 Retomada

Toda execução de `extrair` ou `ja-no-anki` mantém intactos os lotes que já têm `.cards.json`, apaga os lotes sem cards e reloteia só as questões elegíveis ainda não cobertas, numerando a partir do maior lote mantido + 1. Assim um caderno reexportado com mais questões, ou uma amostra seguida da rodada completa, não perde nem regera nada.

## 8. A geração dos cards (LLM)

### 8.1 Prompt (`prompt/regras-cards.md`)

Porta das regras do prompt da extensão (`extensao-tec/extensao-chrome/src/lib/anki-regras.js`), com as mesmas regras pedagógicas e os mesmos 5 exemplos reescritos para o formato de lote. Seções: A mensagem; Onde mirar; Quantos cards; Os campos; Fidelidade; Obsidian (somente leitura); Marcação; Baralho; Saída (com checklist igual ao validador); Exemplos.

Regras centrais:

- **2 cards por padrão** (1 Certo/Errado + 1 aberta), 3 ou 4 só quando a armadilha troca dois detalhes independentes. Nunca 1, nunca mais de 4.
- **A resposta do Certo/Errado segue o julgamento que o aluno errou.** Aceitou uma afirmação falsa → o card é a afirmação falsa, resposta "Errado", explicação com `<errado>`/`<certo>`. Rejeitou uma verdadeira → o card é a verdadeira, resposta "Certo". Na múltipla "incorreta/exceto", a armadilha é uma afirmação verdadeira.
- Tabela comparativa quando a armadilha é de confusão entre conceitos vizinhos.
- Card autossuficiente (sem "a questão", "a alternativa C"); nada de artigo, prazo ou percentual inventado; lei literal só quando vem do material.
- Obsidian: primeiro `grep -rilw` pelo id no cofre inteiro (a nota da questão costuma ter o link do TEC); se achar e for a mesma questão, ela é a fonte principal; senão até 3 notas das pastas `pastasObsidian` da questão (já resolvidas pelo `extrair`; o subagente não deduz a pasta do nome). O subagente informa na resposta as notas que usou, e a skill as repassa ao aluno. **Nunca escrever no cofre.**

### 8.2 Despacho (`SKILL.md` §4)

Um subagente `general-purpose` por lote pendente, **sem `model` e sem `effort`** (herda os da sessão, decisão do aluno: qualidade acima de custo), no máximo 4 ao mesmo tempo. O prompt do subagente passa os **caminhos** de `prompt/regras-cards.md`, `config/obsidian.json`, `config/baralhos.json` e do `lote-NN.json`, com "leia integralmente"; ele escreve só o `.cards.json`, roda o `validar` e responde em duas linhas (caminho e contagens; notas do Obsidian usadas). Passar caminhos em vez de colar o texto evita encher o contexto da sessão (≈33 KB por lote).

Correção: se o `validar` acusar problemas, a sessão retoma o subagente do lote com as linhas dele; até 3 rodadas, depois corrige à mão e registra.

### 8.3 Amostra validada

Em 2026-10-22 a amostra das 4 primeiras questões do caderno `TI Errei(Caderno filtrado + comentários)` (73 questões de TI - Ciência de Dados) gerou 8 cards, passou no validador de primeira, foi aprovada pelo aluno ("Ta perfeito, é isso mesmo") e importada no baralho TI. Ela é a referência de qualidade: questões #3872544, #3970358, #2876053, #3041186. Os cards estão em `trabalho/TI_Errei_Caderno_filtrado___coment_rios_/lotes/lote-01.cards.json` (fora do git).

## 9. Decisões e divergências da spec

| Decisão | Por quê | Custo se estiver errada |
|---|---|---|
| TXT com 6 colunas e `#deck column`/`#tags column`, sem `.apkg` | usar o tipo de nota existente sem risco ao template; baralho e etiqueta no próprio arquivo | o diálogo de importação ignora o baralho escolhido (resolvido com `--baralho`) |
| `certo_errado` exige textos "Certo"/"Errado", não só letras C/E | o caderno mostra só 2 alternativas; múltiplas com C e E eram confundidas (Q24 e Q29 do caderno real) | questão C/E com texto diferente vira `multipla` (inofensivo) |
| Retomada por chave da questão, não por posição | a versão por posição perdia questões em caderno reexportado ou depois de `--ate` | numeração de lotes com buracos |
| `--ate N` no `extrair` e reagrupamento depois do `ja-no-anki` na amostra | o `ja-no-anki` regrava todos os lotes e desfazia o limite | nenhum |
| Subagentes recebem caminhos, não texto colado | contexto da sessão; mesmo conteúdo | leitura parcial pelo subagente (mitigada pela instrução) |
| `montar` pula questões que já têm cards mesmo em lotes já gerados, salvo `maisCards` no lote | evitar reimportar cards que o aluno pode ter editado | nenhum |
| Cards existentes = Anki + histórico local; Anki fechado para | pedido do aluno: nenhum card repetido; o histórico pega o gerado e ainda não importado | exige o Anki aberto a cada rodada |
| Uma pergunta por questão com cards, e só o sim libera (`mais-cards.js`) | pedido do aluno | cansa em caderno com muitas repetidas |
| `notesInfo` liberado no AnkiConnect (só leitura) | o gerador precisa ver os cards antigos para mirar outro ponto | nenhum |
| "Card diferente" garantido pelo prompt; o validador só barra pergunta igual ou quase igual (≥ 80 % das palavras) | diferença de ponto é julgamento; regex não decide | paráfrase com outras palavras passa no validador |
| Pergunta "teste ou final?" antes de montar | pedido do aluno: não editar nada à mão nem no Anki | nenhum |
| Baralho fora de `config/baralhos.json` faz o `montar` parar; o aluno escolhe com `--destino` | pedido do aluno (2026-11-18): as 4 questões de BPM de "Administração Geral e Pública" iam criar um baralho novo, e ele quer classificar antes | `--destino` precisa ser repetido a cada `montar` (teste → final); sem ele, para de novo e pergunta |
| Fixtures geradas pelos renderers atuais da extensão (`extensao-tec/extensao-chrome/src/render/`, modo `ultima-resolucao`) | os exports em `extensao-tec/exports/` são de versões antigas | se a extensão mudar o formato, regerar com `node scripts/dev/gerar-fixtures.mjs`. Em 2026-10-28 o gerador ainda apontava para o caminho antigo da extensão (`extensao-tec/src/render/`) e para o modo `erradas-duvidas`, que não existe mais; as fixtures ficaram velhas e o formato novo só apareceu num caderno real (CASP). Ao mudar a extensão, rodar o gerador e o `npm test`. |
| Pasta do Obsidian resolvida no `extrair` (`pastasObsidian`), não pelo subagente; aviso e pergunta quando falta | o subagente pulava a pasta calado quando o nome do TEC não batia com a chave (4 cadernos sem consulta à pasta) | apelido novo a cada nome de disciplina diferente do TEC (o aviso pede) |
| Disciplina larga do TEC aponta para lista de pastas (`["Auditoria NFE", "ICMS", "LTE Geral"]`, `["CASP", "AFO"]`), não para a pasta do caderno da vez | o mesmo nome cobre cadernos de temas diferentes; apontar para uma pasta mandaria o próximo caderno para a errada sem aviso | o subagente lê mais pastas (grep barato) |
| Subagente relata as notas do Obsidian usadas; a entrega as lista | o aluno quer saber se o cofre foi consultado | as notas não ficam no relatório em arquivo (ideia 4 da seção 12) |
| Sem cofre não há cards: `extrair` sai com 2, subagente não escreve, skill pergunta e não oferece seguir | regra do aluno (2026-10-28): consultar o Obsidian em todo caderno e nunca prosseguir sem ele | com o Drive desmontado nada roda até o aluno resolver |
| Cadernos de 26/10 e de Constitucional (28/10) gerados sem consulta à pasta do cofre ficam como estão | decisão do aluno: usa os cards que já tem | nenhum |
| `config/baralhos.json` versionado com os 16 baralhos reais | a primeira execução não exige o Anki aberto | o arquivo muda quando `ja-no-anki` roda (árvore suja) |
| Testes usam `test/fixtures/baralhos.json` | não depender do arquivo vivo do aluno | nenhum |

Divergências pontuais da spec original: o caderno real tem 68 comentários (a spec/plano diziam 69); a spec previa PDF lido "à mão" pelo Claude, o que continua valendo, mas nunca foi exercitado.

## 10. Como foi construído

1. **Verificação inicial.** A pasta tinha só um kit de prompt antigo (4 arquivos para colar em outra IA, gerando só Certo/Errado). Não era git nem estava ligada a outro projeto; foi substituída com autorização.
2. **Conversa de requisitos** (skill de brainstorming): entrada = export da extensão, foco em erro e dúvida, arquivo único, regra de quantidade da extensão, etiqueta quando houver disciplina, Obsidian só consulta, qualidade acima de custo.
3. **Spec** escrita e conferida por um revisor independente ("builder check"), que apontou o formato real do Markdown atual, a lista real de baralhos e o modelo dos subagentes.
4. **Plano** com 14 tarefas, cada uma com interfaces, testes e critérios.
5. **Execução subagent-driven** (escolha do aluno): para cada tarefa, um implementador novo com TDD, depois um revisor independente de conformidade e qualidade; achados importantes voltavam ao implementador em rodadas de correção com re-revisão restrita. Rodadas de correção ocorreram nas tarefas 5 (tipo Certo/Errado), 7 (retomada perdia questões), 9 (falso positivo de "a questão" em "pena alternativa"), 12 (modo amostra desfeito pelo `ja-no-anki`).
6. **Amostra** de 8 cards gerada com o caderno real e aprovada pelo aluno. A rodada completa (tarefa 14) foi cancelada por ele ("depois eu crio").
7. **Tarefa extra 15**: `--baralho`, após o aluno notar que a amostra foi direto para TI.
8. **Revisão final do branch** (modelo mais capaz): 4 achados importantes (cards de questões já no Anki, stack traces no `extrair` e um teste que não testava nada, skill colando texto, retomada perdendo questões sem id), corrigidos numa onda única e re-revisados.
9. **Pergunta teste/final** na skill, merge em `main`, push para o GitHub.
10. **2026-10-23**: verificação de cards existentes (Anki + outros cadernos) e `mais-cards.js`.
11. **2026-10-28, uso real** (Direito Tributário, Constitucional, Administrativo, Contabilidade Geral, Auditoria, Auditoria NFe, CASP): três correções nasceram dos cadernos reais.
    - Pastas do Obsidian: o subagente deduzia a pasta pelo nome da disciplina e, sem chave igual, pulava a consulta calada (Constitucional "(CF/1988 e Doutrina)", Economia "e Finanças Públicas"…). Agora o `extrair` resolve `pastasObsidian` e avisa quando falta; disciplina larga do TEC aponta para uma lista de pastas; o subagente relata as notas usadas.
    - Formato novo da extensão: atributos nas divs e etiqueta da resposta do aluno; o gerador de fixtures apontava para o caminho antigo da extensão, então os testes não viram a mudança.
    - Baralho pedido pelo aluno no próprio comando ("Baralho CASP", "Baralho NF-e ECD"): `montar --baralho` também serve ao arquivo final.
12. **2026-11-18, Markdown `schema_version: 2` da extensão** (Reforma Tributária, TI - Ciência de Dados): o id e o link vêm numa ficha em lista (`- id_questao:`, `- link:`) no lugar da frase do cabeçalho, e as citações de lei em `>` passaram a ficar no comentário (só o aviso `> ⚠` sai). O export grande vem dividido em `parte N` mais um `índice`, com a numeração das questões contínua. Na primeira rodada as partes foram juntadas à mão, e a revisão do formato achou mais quatro coisas, corrigidas no mesmo dia:
    - Etiqueta genérica: o título passou a trazer o caminho inteiro do assunto (`Matéria › Área › … › Assunto`) e o extrator pegava o 2.º nível (`TI_-_Ciência_de_Dados…::Bancos_de_Dados_Dimensionais` em 44 cards; `…::Leis_Complementares_Federais_Tributárias` nas 73 da Reforma). Agora a matéria vem da ficha e o assunto é o último nível, como nos cadernos antigos (`::Normalização`).
    - Imagens: a extensão salva as figuras em `imagens/`, ao lado do `.md`; o extrator as tratava como omitidas (`![imagem]`). Agora vão ao subagente como `[imagem: caminho]`, e o prompt manda abri-las e escrever no card, em texto, o dado que a pergunta usa.
    - Partes: o `extrair` aceita a pasta do export ou o índice e junta as partes sozinho.
    - Gabarito: sem a frase "tem gabarito **X**", a reserva para questão sem alternativas é o `- gabarito:` da ficha.
    - Fora do formato: `textoPlano` apagava o `<` e o `>` que vinham de `&lt;`/`&gt;` nos cards já existentes (`C4&lt;&gt;"D"` aparecia como `C4"D"` na pergunta ao aluno e no lote do subagente).
    - As fixtures passaram a ter caminho de assunto, imagens salvas e um export dividido (`test/fixtures/partes/`), gerados pelos renderers da extensão.
13. **2026-11-18, baralho novo só com o aluno** (TI - Desenvolvimento de Sistemas): 4 questões de BPM vinham com a disciplina "Administração Geral e Pública", sem baralho no Anki, e o `montar` criaria esse baralho. O aluno as pôs em TI e pediu para ser perguntado antes de qualquer baralho novo: o `montar` para (código 2) e aceita `--destino`.

14. **2026-12-27, revisão das instruções**: `CLAUDE.md` e skill sem dado vencido, subagente só grava o `.cards.json` com o lote inteiro pronto (lote com esse arquivo conta como concluído), e limpeza de `saida/` e `trabalho/`. Item a item, com como desfazer: `docs/registros/2026-12-27-auditoria-instrucoes.md`.

Histórico em `git log`.

## 11. Pendências conhecidas

Da revisão final, deixadas para depois (não bloqueiam o uso):

| # | Onde | Problema | Correção sugerida |
|---|---|---|---|
| M8 | `scripts/extrair.js` | O `extrair` cria lotes com todas as questões, antes da verificação; se o `ja-no-anki` falhar, só a skill (que para) impede gerar cards repetidos. O `extrair` também apaga o `maisCards` ainda não gerado, e o aluno é perguntado de novo. | Preservar `maisCards` por id, ou um marcador "verificado" que `validar` e `montar` exijam. |
| M9 | `scripts/lib/montar-txt.js` | Questão gerada neste caderno e depois achada no Anki (o aluno importou o TXT e rodou o `ja-no-anki` de novo) some do TXT; só o relatório avisa ("Já tinham cards"). É o comportamento desejado se as notas são as importadas deste caderno; com notas de um baralho de teste não apagadas, perde cards. | A skill lembra de apagar o baralho de teste; se incomodar, comparar as notas achadas com o próprio `.cards.json`. |
| M3 | `scripts/lib/caderno-disco.js:15-19` | JSON mal formado do LLM vira só "cards.json inválido" | incluir `erro.message` |
| M5 | `scripts/lib/montar-txt.js` (relatório) | depois de `--ate`, não diz quantas elegíveis ficaram sem gerar | linha "ainda não geradas: N" |
| M6 | `scripts/lib/extrair-html.js:39,50` | link vem do `href` sem validar (o template executa JS) | montar o link a partir do id |
| M7 | 4 CLIs | `falhar`, raiz/config e leitura repetidos | `scripts/lib/cli.js` (opcional) |

Menores registrados nas revisões por tarefa (podem ficar):

- `htmlParaTexto` some com `<` literal não escapado; regex com custo quadrático em entrada patológica; tabelas aninhadas achatadas.
- `extrair-md`: continuação de alternativa iniciada por `- ` é descartada. (O descarte de qualquer blockquote foi corrigido em 2026-11-18: só `> ⚠` sai.)
- `<b>Certo</b>` como texto de alternativa faria a questão cair em `multipla`.
- `invocar` trata HTTP 500 ou resposta não-JSON como "Anki fechado" e não tem timeout (`AbortSignal.timeout` é barato); Anki fechando no meio do `ja-no-anki` dá stack trace com código 1.
- Validador: `?<br>` no fim de uma aberta dá falso positivo; `<br >` é rejeitado embora a conversão aceite.
- `campoAnki` não trata `\r` sozinho (os campos HTML já vêm convertidos).
- `saida/` é relativa ao diretório atual, `config/` à raiz do projeto.
- Imagens do HTML: vêm em base64 dentro do arquivo e continuam indo ao subagente como `[imagem]`; só o Markdown entrega as figuras (`imagens/`). Se o aluno voltar ao HTML, gravar as figuras em `trabalho/<nome>/imagens/` no `extrair`.
- O HTML do caderno `TI Errei` sumiu de `entrada/` por volta das 14:27 de 2026-10-22, causa não identificada (nenhum script apaga `entrada/`). O `questoes.json` com as 73 questões continua em `trabalho/`.

## 12. Ideias de melhoria

Em ordem sugerida:

1. **Rodar a amostra** com o prompt novo (seção "Questão que já tem cards"), incluindo uma questão liberada com `mais-cards`. (M2, a busca por prefixo de id, foi corrigida em 2026-10-23; M2b, a busca contra o Anki real, conferida em 2026-10-28: `findNotes` com `consultaJaNoAnki` acha as 2 notas de #3872544 e de #3970358, e 0 para um id inexistente.)
2. **Rodar o caderno completo** e revisar uma amostra de 10 cards de lotes diferentes; ajustar o prompt pelo que aparecer.
3. **Exercitar o caminho PDF** com um PDF real e decidir se vale um extrator por código (a extensão já gera HTML, então talvez não).
4. **Relatório mais útil**: questões geradas por assunto, questões que usaram nota do Obsidian (hoje só no relato dos subagentes, repassado no chat; gravar no `.cards.json` permitiria pôr no relatório), cards com tabela.
5. **Prompt mais curto**: os lotes dos exemplos estão expandidos; compactá-los corta ≈30% dos 32 KB lidos por cada subagente.
6. ~~Ampliar `config/obsidian.json`~~: resolvido em 2026-10-28; disciplina com o mesmo nome de uma subpasta do cofre acha a pasta sem chave. Só falta apelido quando o nome do TEC difere do da pasta.
7. **Importação opcional pelo AnkiConnect** (`addNotes` com `allowDuplicate: false`), só se o aluno pedir: hoje é proibido por regra do projeto.
8. **Teste ponta a ponta** com cards gerados fixos (sem LLM): extrair → validar → montar sobre o caderno de fixture, comparando o TXT com um arquivo esperado.
9. **Usar a etiqueta da resposta do aluno**: os extratores descartam `sua resposta — errou` e afins (no Markdown schema 2 ela também está na ficha: `- sua_resposta: A (errou)`, e `- historico:` marca quem errou 2 vezes ou mais). Guardá-la num campo (`respostaAluno`) diria ao subagente se a armadilha é o erro dele ou a mais marcada (modo "tudo"), e se ele acertou com dúvida.
10. ~~Export dividido em partes~~: resolvido em 2026-11-18; o `extrair` aceita a pasta do export ou o `… - índice.md`.

## 13. Como continuar (checklist para uma sessão nova)

1. Ler `CLAUDE.md` e este documento.
2. `npm test` deve passar inteiro antes de mexer.
3. Mudança em script: teste primeiro (TDD), `npm test`, commit `tipo: descrição` em português.
4. Mudança no prompt: rodar a amostra (`/gerar-cards --amostra …`) e mostrar os cards ao aluno antes de usar no caderno inteiro.
5. Mudança no formato da extensão (ou "formato não reconhecido" num caderno novo): conferir o caminho dos renderers em `scripts/dev/gerar-fixtures.mjs` (hoje `extensao-tec/extensao-chrome/src/render/`), atualizar `test/fixtures/questoes-sinteticas.json` se preciso (ela já tem caminho de assunto e imagens salvas), regerar com `node scripts/dev/gerar-fixtures.mjs` (grava também `test/fixtures/partes/`), ver o que o `npm test` quebra e ajustar os extratores (TDD).
6. Disciplina nova do TEC sem pasta: o `extrair` avisa; acrescentar o apelido em `config/obsidian.json` (lista, se o nome cobre mais de uma pasta) e rodar `extrair --so-lotes`.
7. Atualizar a seção 11 ou 12 deste documento quando resolver ou criar uma pendência.
8. `git push` para `origin main` quando o aluno pedir.
