# gerar-cards-anki — documentação do projeto

Estado em 2026-10-22, commit `c710c9d` em `main`, 137 testes passando.
Repositório: https://github.com/jorgecassianojr/gerar-cards-anki

Este documento registra o que o projeto faz, como foi construído, por que cada decisão foi tomada, o que está pendente e como continuar. É a referência para retomar o trabalho. O desenho original está em `docs/superpowers/specs/2026-10-22-gerar-cards-anki-design.md` e o plano em `docs/superpowers/plans/2026-10-22-gerar-cards-anki.md`; onde o código divergiu deles, vale o que está aqui (ver seção 9).

---

## 1. Para que serve

O aluno estuda para concursos de auditor fiscal e resolve questões no TEC Concursos. A extensão de navegador dele (`C:\Claude-Code\extensao-tec`) exporta cadernos de questões **erradas** ou **acertadas com dúvida**. Este projeto lê um caderno desses e produz **um único arquivo `.txt`** que o Anki importa de uma vez, com 2 a 4 cards por questão, no tipo de nota `Card Certo/Errado` que o aluno já usa.

Os cards miram a **armadilha**: a alternativa errada que pegou o aluno (ou a mais marcada pelos outros, quando ele acertou com dúvida). O objetivo é que, na próxima questão daquele tipo, ele não caia no mesmo erro.

A extensão já criava cards de uma questão por vez, pela API da Anthropic, enquanto o aluno estudava. Este projeto é a "fase 2" prevista na spec da extensão (`extensao-tec/docs/superpowers/specs/2026-10-21-cards-anki-design.md` §12): gerar em lote pelo Claude Code local, usando a assinatura em vez de crédito de API.

## 2. Como usar (resumo)

1. Exportar o caderno na extensão TEC em **HTML** (preferido) ou Markdown.
2. Colocar o arquivo em `entrada/`.
3. No Claude Code, dentro do projeto: `/gerar-cards --amostra "entrada/<caderno>.html"` para provar com 4 questões, ou `/gerar-cards "entrada/<caderno>.html"` para o caderno inteiro.
4. Responder à pergunta **"Baralho de teste ou baralho final?"**.
5. No Anki: Arquivo > Importar o `saida/<nome>-cards.txt`. Conferir tipo de nota `Card Certo/Errado`, separador Tab, HTML permitido, Duplicatas: ignorar.

Detalhes de uso para o aluno estão no `README.md`.

## 3. Dependências externas

| O quê | Onde | Papel | Se faltar |
|---|---|---|---|
| Node.js 26 | sistema | roda os scripts e os testes | nada funciona |
| Claude Code | sistema | executa a skill e os subagentes que escrevem os cards | sem geração de cards |
| Extensão TEC | `C:\Claude-Code\extensao-tec` | produz o HTML/MD de entrada; o formato alvo é o de `src/render/html.js` e `markdown.js` (v1.1.0) | sem entrada; se o formato mudar, o extrator quebra |
| Anki + tipo de nota `Card Certo/Errado` | `C:\Users\Jorge\AppData\Local\Programs\Anki` | recebe o TXT; o template dá cores, caixas, tabelas e o rodapé do TEC | o TXT importa, mas sem o visual |
| AnkiConnect (complemento `2055492159`) | Anki, `localhost:8765` | opcional: pular questões já no Anki e atualizar a lista de baralhos | segue sem pular repetidas |
| Cofre do Obsidian | `D:\Google Drive\03-Inteligência Artificial (IA)\Obsidian - Material Concursos` | opcional e **somente leitura**: resoluções prontas de questões | cards saem só do enunciado e do comentário |

Não há dependências npm. Isso é regra do projeto.

## 4. Arquitetura e fluxo

```
entrada/<caderno>.html|.md|.pdf
   │ 1. node scripts/extrair.js "<arquivo>"        → trabalho/<nome>/questoes.json + lotes/lote-NN.json
   │ 2. node scripts/ja-no-anki.js trabalho/<nome> → marca jaNoAnki, regrava lotes, atualiza config/baralhos.json
   │    (amostra: node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json --ate 4)
   │ 3. Claude Code: 1 subagente por lote pendente → lotes/lote-NN.cards.json
   │ 4. node scripts/validar.js trabalho/<nome>    → ok, ou lista de problemas (corrige e repete)
   │ 5. pergunta: baralho de teste ou final?
   │ 6. node scripts/montar.js trabalho/<nome> [--baralho "Teste"] → saida/<nome>-cards.txt + -relatorio.md
   ▼
Anki: Arquivo > Importar
```

A skill `.claude/skills/gerar-cards/SKILL.md` encadeia essas etapas. Os scripts são determinísticos e testados; a única parte feita por LLM é a etapa 3, e ela é cercada pelo validador.

`<nome>` é o nome do arquivo sem extensão, com todo caractere fora de `[A-Za-z0-9._-]` trocado por `_`. Exemplo: `TI Errei(Caderno filtrado + comentários).html` → `TI_Errei_Caderno_filtrado___coment_rios_`.

### 4.1 Estrutura de pastas

```
.claude/skills/gerar-cards/SKILL.md  orquestração (lida pela sessão do Claude Code)
CLAUDE.md                            contexto curto para sessões do Claude Code
README.md                            uso, para o aluno
config/baralhos.json                 baralhos do Anki (versionado; ja-no-anki regrava)
config/obsidian.json                 caminho do cofre + tabela disciplina → pasta
prompt/regras-cards.md               prompt dos subagentes geradores (≈32 KB, com 5 exemplos)
scripts/extrair.js                   CLI: caderno → questoes.json + lotes
scripts/ja-no-anki.js                CLI: AnkiConnect (só leitura)
scripts/validar.js                   CLI: valida os .cards.json
scripts/montar.js                    CLI: TXT de importação + relatório
scripts/lib/*.js                     núcleo puro e testado (ver seção 6)
scripts/dev/gerar-fixtures.mjs       regera as fixtures a partir dos renderers da extensão
test/*.test.js                       node --test
test/fixtures/                       caderno.html, caderno.md, questoes-sinteticas.json, baralhos.json
entrada/ trabalho/ saida/            fora do git (só .gitkeep)
docs/                                este documento, a spec e o plano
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
  enunciado: "texto limpo, com <b>/<i>, tabelas em linhas com TAB, [imagem]",
  alternativas: [{ letra: "D", texto: "…", correta: true }, { letra: "A", texto: "…", correta: false }],
  gabarito: "D" | null,
  armadilha: "A" | null,           // a incorreta exibida no caderno
  comentario: "texto do professor" | null,
  imagensOmitidas: 0,              // imagens no enunciado + alternativas
  avisos: ["sem gabarito", "imagem no enunciado", "sem disciplina"],
  jaNoAnki: false, notasNoAnki: 0  // só depois do ja-no-anki
}
```

O caderno exportado mostra **só duas alternativas**: a correta e uma incorreta. O arquivo **não diz** qual o aluno marcou; a incorreta exibida é a dele (nas erradas) ou a mais marcada pelos outros (nas de dúvida). Por isso o campo se chama `armadilha`.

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
- `config/obsidian.json`: `{"cofre": "D:\\…", "pastas": {"TI": "TI", "Contabilidade Pública": "CASP", …}, "regra": "…"}`. Chave = disciplina do TEC ou o trecho antes de `" - "`.
- Variáveis de ambiente (usadas nos testes): `ANKI_CONNECT_URL` (padrão `http://localhost:8765`), `ANKI_CONFIG_DIR` (padrão `<raiz>/config`).

## 6. Módulos (`scripts/lib/`)

| Arquivo | Exporta | Faz |
|---|---|---|
| `marcacao.js` | `marcacaoParaHtml`, `TAGS_PERMITIDAS`, `MARCAS` | Cópia de `extensao-tec/src/lib/anki-html.js`: converte a marcação dos cards em HTML seguro, `<errado>`/`<certo>` nos spans coloridos, quebras em `<br>`. O template do Anki executa JS, então nada da entrada vira atributo. |
| `etiqueta.js` | `etiquetaAssunto` | Porta da extensão: `Matéria::Assunto`, espaços → `_`, acima de 80 caracteres tira parênteses do assunto. |
| `baralho.js` | `escolherBaralho` | 5 regras em ordem: nome igual à disciplina (sem acento/caixa); trecho antes de `" - "`; sugestão exata do LLM; nome da disciplina (Anki cria); vazio. Nunca `Padrão`/`Default`. |
| `html-texto.js` | `htmlParaTexto`, `contarImagens` | HTML do TEC → texto limpo por regex sequenciais (sem DOM), tolerante a `<p>` sem fechar. |
| `tipo-questao.js` | `tipoPorAlternativas`, `normalizar` | `certo_errado` só se as letras ⊆ {C,E} **e** os textos forem "Certo"/"Errado". |
| `extrair-html.js` | `extrairHtml` | Recorta o HTML da extensão pelos marcadores do renderer (`div.questao`, `.ec-questao-cabecalho`, `li.correcao`/`li.erro`, `.ec-comentario`). |
| `extrair-md.js` | `extrairMarkdown` | Mesmo contrato para o Markdown da extensão (`## Questão n — Disciplina › Assunto`, frase "tem gabarito **X**"). |
| `lotes.js` | `TAMANHO_LOTE`, `chaveQuestao`, `motivoPulo`, `montarLotes`, `planejarLotes`, `nomeLote`, `numerosDeLotes`, `temCards`, `lotesPendentes` | Lógica pura de lotes e retomada. |
| `lotes-disco.js` | `lerLotesComCards`, `gravarLotes` | Mantém lotes com `.cards.json`, apaga os sem, grava os novos. Usado por `extrair` e `ja-no-anki`. |
| `anki-connect.js` | `URL_PADRAO`, `consultaJaNoAnki`, `contarNotas`, `invocar` | Cliente mínimo; falha de rede → `Error("Anki fechado")`. |
| `validar-cards.js` | `validarCaderno`, `FRASES_DE_REFERENCIA` | Todas as regras dos cards (seção 7.3). |
| `caderno-disco.js` | `lerBaralhos`, `lerLotesECards`, `formatarProblema` | Leitura comum a `validar` e `montar`. |
| `csv-anki.js` | `CABECALHO_ANKI`, `campoAnki`, `linhaAnki`, `lerTxtAnki` | Formato do TXT e leitor de ida e volta (usado nos testes). |
| `montar-txt.js` | `montarTxt` | Linhas do TXT na ordem lote → questão → card, pula `jaNoAnki`, relatório em Markdown. |

## 7. CLIs

Todos rodam a partir da raiz do projeto. Código 0 = ok, 1 = problemas de validação, 2 = erro de uso ou de entrada (mensagem sem stack trace).

### 7.1 `extrair.js`

```
node scripts/extrair.js "<arquivo.html|.md>" [--ate N]
node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json [--ate N]
```

Imprime `N questões, M puladas (sem gabarito: a; já no Anki: b), K lotes, P pendentes`. PDF sai com código 2 e a instrução para o Claude escrever o `questoes.json` à mão. `questoes.json` é sempre regravado; ver retomada em 7.5.

### 7.2 `ja-no-anki.js`

```
node scripts/ja-no-anki.js trabalho/<nome>
```

Para cada id, `findNotes "Link Tec Concursos:*questoes/<id>*"`. Usa só `version`, `findNotes`, `deckNames` (um teste garante). Anki fechado: imprime `Anki fechado: seguindo sem verificar duplicatas`, código 0, não toca em arquivo.

### 7.3 `validar.js`

```
node scripts/validar.js trabalho/<nome>
```

Saída `ok: N questões, M cards` ou uma linha por problema `lote 03 • #3872544 • <problema>`. Problemas: lote sem cards.json; cards.json inválido; questão ausente/repetida/fora do lote; menos de 2 ou mais de 4 cards; sem card certo_errado; sem card aberta; tipo inválido; resposta de certo_errado não é exatamente Certo ou Errado; pergunta de certo_errado termina em ?; pergunta de aberta não termina em ?; campo vazio; TAB no campo; marcação proibida (tags fora da lista, atributos, Markdown); tag sem fechar; pergunta faz referência à questão (frases inteiras, com fronteira Unicode); baralho fora da lista; baralho é Padrão; pergunta duplicada no caderno.

### 7.4 `montar.js`

```
node scripts/montar.js trabalho/<nome> [--baralho "<nome>"]
```

Valida antes e recusa (código 1) se houver problema. Grava `saida/<nome>-cards.txt` e `saida/<nome>-relatorio.md`. `--baralho` força a coluna 5 em todas as linhas (baralho de teste); rodar de novo sem a opção regrava o arquivo final com os mesmos cards.

### 7.5 Retomada

Toda execução de `extrair` ou `ja-no-anki` mantém intactos os lotes que já têm `.cards.json`, apaga os lotes sem cards e reloteia só as questões elegíveis ainda não cobertas, numerando a partir do maior lote mantido + 1. Assim um caderno reexportado com mais questões, ou uma amostra seguida da rodada completa, não perde nem regera nada.

## 8. A geração dos cards (LLM)

### 8.1 Prompt (`prompt/regras-cards.md`)

Porta das regras do prompt da extensão (`extensao-tec/src/lib/anki-regras.js`), com as mesmas regras pedagógicas e os mesmos 5 exemplos reescritos para o formato de lote. Seções: A mensagem; Onde mirar; Quantos cards; Os campos; Fidelidade; Obsidian (somente leitura); Marcação; Baralho; Saída (com checklist igual ao validador); Exemplos.

Regras centrais:

- **2 cards por padrão** (1 Certo/Errado + 1 aberta), 3 ou 4 só quando a armadilha troca dois detalhes independentes. Nunca 1, nunca mais de 4.
- **A resposta do Certo/Errado segue o julgamento que o aluno errou.** Aceitou uma afirmação falsa → o card é a afirmação falsa, resposta "Errado", explicação com `<errado>`/`<certo>`. Rejeitou uma verdadeira → o card é a verdadeira, resposta "Certo". Na múltipla "incorreta/exceto", a armadilha é uma afirmação verdadeira.
- Tabela comparativa quando a armadilha é de confusão entre conceitos vizinhos.
- Card autossuficiente (sem "a questão", "a alternativa C"); nada de artigo, prazo ou percentual inventado; lei literal só quando vem do material.
- Obsidian: primeiro `grep -rilw` pelo id no cofre inteiro (a nota da questão costuma ter o link do TEC); se achar e for a mesma questão, ela é a fonte principal; senão até 3 notas da pasta da disciplina. **Nunca escrever no cofre.**

### 8.2 Despacho (`SKILL.md` §4)

Um subagente `general-purpose` por lote pendente, **sem `model` e sem `effort`** (herda os da sessão, decisão do aluno: qualidade acima de custo), no máximo 4 ao mesmo tempo. O prompt do subagente passa os **caminhos** de `prompt/regras-cards.md`, `config/obsidian.json`, `config/baralhos.json` e do `lote-NN.json`, com "leia integralmente"; ele escreve só o `.cards.json`, roda o `validar` e responde numa linha. Passar caminhos em vez de colar o texto evita encher o contexto da sessão (≈33 KB por lote).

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
| `montar` pula questões `jaNoAnki` mesmo em lotes já gerados | evitar reimportar cards que o aluno pode ter editado | nenhum |
| Pergunta "teste ou final?" antes de montar | pedido do aluno: não editar nada à mão nem no Anki | nenhum |
| Fixtures geradas pelos renderers atuais da extensão | os exports em `extensao-tec/exports/` são de versões antigas | se a extensão mudar o formato, regerar com `node scripts/dev/gerar-fixtures.mjs` |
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

Histórico em `git log`: 20 commits de `bed1f08` (docs) a `c710c9d`.

## 11. Pendências conhecidas

Da revisão final, deixadas para depois (não bloqueiam o uso):

| # | Onde | Problema | Correção sugerida |
|---|---|---|---|
| M2 | `scripts/lib/anki-connect.js:3` | `*questoes/{id}*` casa prefixo: o id 197558 casaria com `questoes/1975582`, dando falso "já no Anki" e um card que nunca sai. Também não acha nota que guardou só o número. | `"Link Tec Concursos:re:(^|questoes/){id}(\\D|$)"` + teste. **Fazer antes da próxima rodada grande.** |
| M3 | `scripts/lib/caderno-disco.js:15-19` | JSON mal formado do LLM vira só "cards.json inválido" | incluir `erro.message` |
| M5 | `scripts/lib/montar-txt.js` (relatório) | depois de `--ate`, não diz quantas elegíveis ficaram sem gerar | linha "ainda não geradas: N" |
| M6 | `scripts/lib/extrair-html.js:39,50` | link vem do `href` sem validar (o template executa JS) | montar o link a partir do id |
| M7 | 4 CLIs | `falhar`, raiz/config e leitura repetidos | `scripts/lib/cli.js` (opcional) |

Menores registrados nas revisões por tarefa (podem ficar):

- `htmlParaTexto` some com `<` literal não escapado; regex com custo quadrático em entrada patológica; tabelas aninhadas achatadas.
- `extrair-md` descarta qualquer blockquote (não só `> ⚠`); continuação de alternativa iniciada por `- ` é descartada.
- `<b>Certo</b>` como texto de alternativa faria a questão cair em `multipla`.
- `invocar` trata HTTP 500 ou resposta não-JSON como "Anki fechado" e não tem timeout (`AbortSignal.timeout` é barato); Anki fechando no meio do `ja-no-anki` dá stack trace com código 1.
- Validador: `?<br>` no fim de uma aberta dá falso positivo; `<br >` é rejeitado embora a conversão aceite.
- `campoAnki` não trata `\r` sozinho (os campos HTML já vêm convertidos).
- `saida/` é relativa ao diretório atual, `config/` à raiz do projeto.
- O HTML do caderno `TI Errei` sumiu de `entrada/` por volta das 14:27 de 2026-10-22, causa não identificada (nenhum script apaga `entrada/`). O `questoes.json` com as 73 questões continua em `trabalho/`.

## 12. Ideias de melhoria

Em ordem sugerida:

1. **Corrigir M2** (busca por id exato no AnkiConnect).
2. **Rodar o caderno completo** e revisar uma amostra de 10 cards de lotes diferentes; ajustar o prompt pelo que aparecer.
3. **Exercitar o caminho PDF** com um PDF real e decidir se vale um extrator por código (a extensão já gera HTML, então talvez não).
4. **Relatório mais útil**: questões geradas por assunto, questões que usaram nota do Obsidian, cards com tabela.
5. **Prompt mais curto**: os lotes dos exemplos estão expandidos; compactá-los corta ≈30% dos 32 KB lidos por cada subagente.
6. **Ampliar `config/obsidian.json`** com as pastas que existem no cofre e não têm chave (Estatística, Direito Civil, Matemática Financeira, Direito Empresarial, Direito Penal, Administração Geral e Pública, RLQ, Auditoria NFE).
7. **Importação opcional pelo AnkiConnect** (`addNotes` com `allowDuplicate: false`), só se o aluno pedir: hoje é proibido por regra do projeto.
8. **Teste ponta a ponta** com cards gerados fixos (sem LLM): extrair → validar → montar sobre o caderno de fixture, comparando o TXT com um arquivo esperado.

## 13. Como continuar (checklist para uma sessão nova)

1. Ler `CLAUDE.md` e este documento.
2. `npm test` deve dar 137 passando antes de mexer.
3. Mudança em script: teste primeiro (TDD), `npm test`, commit `tipo: descrição` em português.
4. Mudança no prompt: rodar a amostra (`/gerar-cards --amostra …`) e mostrar os cards ao aluno antes de usar no caderno inteiro.
5. Mudança no formato da extensão: atualizar `test/fixtures/questoes-sinteticas.json` se preciso, regerar com `node scripts/dev/gerar-fixtures.mjs` e ajustar os extratores.
6. Atualizar a seção 11 ou 12 deste documento quando resolver ou criar uma pendência.
7. `git push` para `origin main` quando o aluno pedir.
