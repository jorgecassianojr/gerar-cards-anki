# Gerar cards do Anki em lote a partir de cadernos do TEC — desenho

> Documento histórico (2026-10-22). O estado atual, as decisões que mudaram este texto e as pendências estão em `docs/DOCUMENTACAO.md`.

Data: 2026-10-22. Autor do pedido: Jorge (aluno de concursos de auditor fiscal).
Projeto novo em `C:\Claude-Code\gerar-cards-anki`, independente da extensão
`C:\Claude-Code\extensao-tec` (que gera cards de uma questão por vez, pela API).

## 1. Intenção

O aluno exporta da extensão TEC um caderno com as questões que **errou** ou
**acertou com dúvida** (marcadas como favoritas), com gabarito e, às vezes, o
comentário do professor. Ele quer soltar esse arquivo neste projeto, rodar um
comando e receber **um único arquivo** pronto para `Arquivo > Importar` no Anki,
com todos os cards de todas as questões: mesmo estilo, mesmas regras e mesmo
tipo de nota (`Card Certo/Errado`) dos cards que a extensão já cria.

Os cards existem para que, na próxima questão daquele tipo, ele não caia na
mesma armadilha. É a "fase 2" prevista na spec da extensão
(`extensao-tec/docs/superpowers/specs/2026-10-21-cards-anki-design.md` §12):
gerar pelo Claude Code local, sem crédito de API, só que em lote.

## 2. Objetivos

- Um arquivo de entrada (HTML ou Markdown exportado pela extensão; PDF como
  alternativa) → um arquivo `.txt` de importação do Anki com todos os cards.
- Cards com a **mesma qualidade e regras** da extensão: miram no erro/dúvida,
  2 por questão (1 Certo/Errado + 1 aberta), até 4 quando a questão tem mais
  de um detalhe que pega, tabela comparativa para conceitos vizinhos, marcas
  `<errado>`/`<certo>`.
- Cada card já entra no **baralho da disciplina** e com a **etiqueta**
  `Matéria::Assunto`, sem o aluno escolher nada na importação.
- Funciona com o Anki fechado (importação por arquivo). Com o Anki aberto,
  aproveita o AnkiConnect só para duas coisas opcionais: pular questões que já
  têm cards e atualizar a lista de baralhos.
- Validação por código antes de entregar: nenhum card sai com campo vazio,
  resposta fora de "Certo"/"Errado", HTML fora da lista ou Markdown residual.
- As notas do Obsidian do aluno servem de fonte extra para a explicação.

## 3. Não objetivos

- Não entra no Anki sozinho (o aluno importa o arquivo). Nada de `.apkg`.
- Não gera prévia em HTML, não tem interface, não é extensão de navegador.
- Não altera template, CSS, FSRS ou opções de baralho.
- Não resolve questões sem gabarito nem questões cujo conteúdo essencial está
  numa imagem que não veio no arquivo: essas viram pendência no relatório.
- Não chama a API da Anthropic. O gerador é o próprio Claude Code (assinatura).

## 4. Antiobjetivos (falha mesmo se "funcionar")

- Card genérico que o aluno responde no automático ("O que é provisão?").
- Dado inventado (artigo, percentual, prazo, nome de norma) na explicação.
- Card que só faz sentido com a questão ao lado ("a alternativa C…").
- Arquivo que o Anki importa "com sucesso" mas com campos trocados, TAB
  perdido, resposta "Certo." (com ponto) que o template não colore, ou HTML
  com `style`/`class`/Markdown aparecendo como texto.
- Cards duplicados de questões que a extensão já cobriu no Anki.

## 5. Restrições

- **Tipo de nota** `Card Certo/Errado`, campos na ordem: `Pergunta`,
  `Resposta`, `Explicação`, `Link Tec Concursos`. Já existe no Anki do aluno
  (76 notas em 2026-10-22). O template só colore a resposta quando o campo é
  exatamente `Certo` ou `Errado`; monta o rodapé do TEC a partir da URL pura
  `https://www.tecconcursos.com.br/questoes/{id}`.
- **Marcação dos cards** = a da extensão (`extensao-tec/src/lib/anki-html.js`):
  tags permitidas sem atributos `b i u br p ul ol li blockquote table thead
  tbody tr th td sub sup`, mais `<errado>…</errado>` (vermelho riscado) e
  `<certo>…</certo>` (azul negrito), convertidas para os `<span style>` fixos.
  Tudo o mais vira texto escapado.
- **Formato de importação**: texto UTF-8, TAB real, HTML ligado, cabeçalhos do
  Anki (`#separator:Tab`, `#html:true`, `#notetype:Card Certo/Errado`,
  `#deck column:5`, `#tags column:6`, `#columns:…`). Seis colunas por linha:
  Pergunta, Resposta, Explicação, Link, Baralho, Etiquetas. Campos entre aspas
  duplas, aspas internas duplicadas, sem TAB nem quebra de linha dentro do
  campo. Referência: https://docs.ankiweb.net/importing/text-files.html
- **Duplicatas na importação**: o Anki identifica pelo primeiro campo
  (Pergunta). O relatório lembra o aluno de escolher "ignorar duplicatas".
- **Entrada**: exportação da extensão TEC. O HTML tem, por questão,
  `div.questao` com `.ec-questao-cabecalho` (`Q{n} • #{id} • Disciplina •
  Assunto`, link `a.ec-questao-link`), enunciado em
  `.questao-enunciado-texto`, `ul.questao-enunciado-alternativas` com `li`
  (a correta marcada `(gabarito correto ✓)`, a outra `(gabarito incorreto ✗)`)
  e, opcional, `.ec-comentario`. O Markdown tem front matter YAML
  (`schema_version: 1`), `## Questão {n} — Disciplina › Assunto`, a frase
  `A Questão {n}, de Disciplina › Assunto, tem gabarito **X** e corresponde a
  [#id](url) no TEC Concursos.` (ou `tem gabarito não disponível`), seções
  `### Enunciado`, `### Alternativas` (itens `- **B)** texto (gabarito
  correto ✓)`), `### Comentário do professor`.
  **O alvo é o formato que a extensão instalada gera hoje**
  (`extensao-tec/src/render/html.js` e `markdown.js`, v1.1.0). Os arquivos em
  `extensao-tec/exports/` são de versões antigas (cabeçalho com banca/ano/órgão,
  etiqueta `✓ Gabarito`, linha `**Gabarito:**`) e **não** servem de fixture:
  as fixtures de teste são geradas rodando os renderers atuais da extensão
  sobre objetos `Questao` sintéticos (esses módulos são ES modules puros, sem
  `chrome.*`). Exports antigos não precisam funcionar.
  **O arquivo não diz qual alternativa o aluno marcou**: mostra a correta e
  uma incorreta (a que ele marcou, nas erradas; a mais marcada pelos outros,
  nas de dúvida). Essa incorreta é a armadilha a mirar. Disciplina e assunto
  podem faltar.
- **Volume**: um caderno pode ter de dezenas a centenas de questões. A geração
  precisa ser dividida em lotes, em paralelo, sem estourar o contexto de uma
  sessão, e precisa ser retomável (rodar de novo só o que falta).
- **Ferramentas no computador**: Node 26 (sem dependências externas: usar só
  o Node), Python 3.15 sem pacotes. Anki com AnkiConnect em `localhost:8765`
  quando aberto. Sem git no projeto hoje (o construtor inicia o repositório).
- **Obsidian**: cofre em `D:\Google Drive\03-Inteligência Artificial (IA)\Obsidian -
  Material Concursos`, 480 notas `.md` em pastas por disciplina (AFO, CASP,
  Direito Tributário, TI, Economia…), a maioria resoluções de questões com
  front matter (`title`, `source`, `tags`). Só leitura.
- Tudo em português do Brasil: nomes de arquivos, comandos, mensagens, código.

## 6. Como funciona (fluxo)

```
entrada/<caderno>.html|.md|.pdf
   │  1. extrair   (node scripts/extrair.js)              → trabalho/<caderno>/questoes.json
   │  2. já-no-anki (node scripts/ja-no-anki.js, opcional) → marca questões já cobertas
   │  3. lotear    (dentro do extrair)                    → trabalho/<caderno>/lotes/lote-01.json …
   │  4. gerar     (Claude Code: 1 subagente por lote)    → trabalho/<caderno>/lotes/lote-01.cards.json …
   │  5. validar   (node scripts/validar.js)              → lista de problemas por lote (ou "ok")
   │  6. montar    (node scripts/montar.js)               → saida/<caderno>-cards.txt + relatório
   ▼
Anki: Arquivo > Importar > saida/<caderno>-cards.txt
```

O aluno aciona tudo com um comando do Claude Code neste projeto:
`/gerar-cards entrada/<caderno>.html`. A skill do projeto
(`.claude/skills/gerar-cards/SKILL.md`) encadeia as etapas, despacha os
subagentes, corrige o que a validação apontar e entrega o relatório.

### 6.1 Extrair (`scripts/extrair.js`)

Entrada: caminho do arquivo. Saída: `trabalho/<caderno>/questoes.json`, uma
lista de:

```js
{
  id: "3989935",            // número da questão no TEC (string); null se não achou
  numero: 12,               // posição no caderno
  link: "https://www.tecconcursos.com.br/questoes/3989935",   // null sem id
  disciplina: "TI - Redes de Computadores",  // null se não veio
  assunto: "Topologias de Redes",            // null se não veio
  tipo: "certo_errado" | "multipla",         // certo_errado = só C/E
  enunciado: "texto limpo",   // HTML → texto com quebras; tabelas → linhas com TAB
  alternativas: [ { letra: "B", texto: "…", correta: true }, { letra: "E", texto: "…", correta: false } ],
  gabarito: "B",              // null quando o arquivo não traz
  armadilha: "E",             // a incorreta exibida (null se só veio a correta)
  comentario: "texto limpo" | null,
  imagensOmitidas: 2,         // contagem de [imagem] / <img> no enunciado+alternativas
  avisos: ["sem gabarito", "imagem no enunciado"]   // o que a geração deve saber
}
```

- Lê HTML e Markdown da extensão (os dois formatos acima). Formato não
  reconhecido → erro claro. PDF: não é lido pelo script; a skill manda o
  Claude ler o PDF e escrever o mesmo `questoes.json` à mão (mais lento; o
  relatório recomenda exportar HTML/MD da próxima vez).
- Limpeza do HTML: decodifica entidades, preserva negrito como `<b>` e itálico
  como `<i>`, tabelas como linhas separadas por TAB, `<img>` vira `[imagem]`.
- Loteia em `lotes/lote-NN.json` com **8 questões** por lote (ordem do
  caderno). Lotes já gerados (`lote-NN.cards.json` existente e válido) não são
  refeitos ao rodar de novo: é assim que a geração é retomável.
- Questão sem gabarito ou já no Anki fica no `questoes.json` com o aviso, mas
  **fora dos lotes**; vai para o relatório como pendência.

### 6.2 Já no Anki (`scripts/ja-no-anki.js`, opcional)

Com o Anki aberto, para cada id pergunta ao AnkiConnect
`findNotes "Link Tec Concursos:*questoes/{id}*"` (ou `*{id}`, cobrindo nota
que guardou só o número) e marca `jaNoAnki: true` com a quantidade. Também
salva `config/baralhos.json` com `deckNames` atuais. Com o Anki fechado,
avisa e segue sem marcar nada (o arquivo `config/baralhos.json` anterior
continua valendo). Nunca cria, altera ou apaga nada no Anki.

### 6.3 Gerar (Claude Code, um subagente por lote)

A skill despacha os lotes em paralelo (até 4 de cada vez; o resto na fila).
Os subagentes **herdam o modelo e o esforço da sessão** (decisão do aluno:
qualidade acima de economia; a skill não fixa `model` nem `effort`).
Cada subagente recebe:

- `prompt/regras-cards.md`: as regras da extensão
  (`extensao-tec/src/lib/anki-regras.js`), portadas para a entrada deste
  projeto. O que muda: a mensagem traz **um lote de questões** em vez de uma;
  "minha resposta" não existe, no lugar entra "armadilha" (a incorreta
  exibida); não há "resolução do chat"; o cofre do Obsidian entra como fonte
  opcional; "baralho" é escolhido da lista em `config/baralhos.json`; sem
  disciplina/assunto, baralho e etiqueta ficam vazios. Os 5 exemplos do
  prompt da extensão continuam, adaptados ao novo formato de entrada.
- O arquivo `lotes/lote-NN.json`.
- Instrução de consultar o Obsidian (**somente leitura**; nunca criar, editar
  ou mover nada no cofre): o cofre é um atalho, porque muitas questões já
  estão comentadas lá. Primeiro `grep -ril` no cofre inteiro pelo id da
  questão (o link do TEC costuma estar na nota); se achar, essa resolução é
  a fonte principal da explicação e poupa raciocínio. Se não achar, um
  `grep -ril` na pasta da disciplina por 2 ou 3 termos-chave do assunto,
  lendo no máximo 3 notas. Usar com as próprias palavras; nunca copiar
  trechos longos nem herdar dado que contradiga o gabarito.

Saída de cada subagente: `lotes/lote-NN.cards.json`:

```js
{ "questoes": [ { "id": "3989935", "numero": 12, "baralho": "TI", "cards": [
    { "tipo": "certo_errado", "pergunta": "…", "resposta": "Certo"|"Errado", "explicacao": "…" },
    { "tipo": "aberta",       "pergunta": "…?", "resposta": "…",             "explicacao": "…" } ] },
  … ] }
```

Regra de quantidade (a mesma da extensão): 2 cards por questão, 1 de cada
tipo; 3 ou 4 só quando a questão tem mais de um ponto que pega; nunca 1,
nunca 5. A resposta do Certo/Errado segue o julgamento que o aluno errou: se
a armadilha é uma afirmação falsa que ele aceitou, o card é essa afirmação
e a resposta é "Errado"; se ele rejeitou a verdadeira (Certo/Errado em que a
armadilha é "Errado" num item certo), o card é a afirmação verdadeira e a
resposta é "Certo".

### 6.4 Validar (`scripts/validar.js`)

Lê todos os `lote-NN.cards.json` do caderno e imprime, por lote e questão, o
que está errado; sai com código 1 se houver qualquer problema. Verifica:

- todo lote tem `.cards.json` (lote faltando = problema);
- cada questão do lote aparece uma vez, com 2 a 4 cards, pelo menos 1
  `certo_errado` e 1 `aberta`;
- `certo_errado`: `resposta` é exatamente `Certo` ou `Errado`; `pergunta` não
  termina em `?`; `aberta`: `pergunta` termina em `?`, `resposta` não vazia;
- `pergunta`, `resposta`, `explicacao` não vazias; nenhum campo com TAB;
- marcação: só tags da lista e as marcas; sem `**`, `##`, `[x](y)`, `<span`,
  `<div`, `style=`, `class=`; tags abertas fechadas (a conversão tolera, mas o
  validador avisa para o Claude corrigir);
- `pergunta` não contém "a questão", "a alternativa", "o item acima", "como
  vimos" (lista curta e configurável no próprio script);
- `baralho` é vazio ou está em `config/baralhos.json`, e nunca é `Padrão`/`Default`;
- perguntas únicas no caderno inteiro (duplicata exata = problema).

A skill repassa os problemas ao subagente do lote (ou corrige ela mesma) e
valida de novo, até `ok`.

### 6.5 Montar (`scripts/montar.js`)

Gera `saida/<caderno>-cards.txt`:

```
#separator:Tab
#html:true
#notetype:Card Certo/Errado
#deck column:5
#tags column:6
#columns:Pergunta	Resposta	Explicação	Link Tec Concursos	Baralho	Etiquetas
"…"	"Certo"	"…"	"https://www.tecconcursos.com.br/questoes/3989935"	"TI"	"TI_-_Redes_de_Computadores::Topologias_de_Redes"
```

- Marcação → HTML pela porta de `anki-html.js` (mesma função, copiada para
  `scripts/lib/marcacao.js`, com os mesmos testes).
- Baralho por questão: (1) baralho existente cujo nome é a disciplina (sem
  acento/caixa); (2) senão, baralho existente cujo nome é o trecho da
  disciplina antes de ` - ` (o TEC usa `TI - Redes de Computadores`,
  `Direito Tributário - …`; o aluno tem baralhos `TI`, `Direito Tributário`);
  (3) senão, o `baralho` sugerido pelo Claude se for exatamente um da lista;
  (4) senão, o nome da disciplina (o Anki cria o baralho na importação);
  (5) sem disciplina, coluna vazia (o Anki usa o baralho escolhido na tela de
  importação). Nunca `Padrão`.
- `config/baralhos.json` **nasce com o projeto**, com a lista real lida do
  AnkiConnect em 2026-10-22: `AFO, Auditoria, CASP, Contabilidade de Custos,
  Contabilidade Geral, Direito Administrativo, Direito Constitucional, Direito
  Tributário, Economia, ICMS, LTE Geral, NF-e ECD, Padrão, Português, Reforma
  Tributária, TI`. O `ja-no-anki` só a atualiza; a primeira execução não exige
  Anki aberto. A mesma lista vai nos exemplos de `prompt/regras-cards.md` e
  orienta a tabela disciplina → pasta do Obsidian (as pastas do cofre usam os
  mesmos nomes: `AFO`, `CASP`, `TI`, `Direito Tributário`…).
- Etiqueta: `Matéria::Assunto` com espaços → `_`, acima de 80 caracteres sem
  os parênteses do assunto (porta de `etiquetaAssunto`). Sem disciplina e
  assunto → coluna vazia.
- Link: URL pura; vazio quando a questão não tem id.
- Campos entre aspas, aspas internas duplicadas, quebras já viraram `<br>`.
- Imprime o relatório em `saida/<caderno>-relatorio.md`: total de questões e
  cards, Certo/Errado × aberta, cards por baralho, questões puladas (já no
  Anki, sem gabarito, imagem essencial) e lembretes de importação (tipo de
  nota, "ignorar duplicatas", conferir a prévia).

### 6.6 A skill `/gerar-cards`

1. Confere o arquivo de entrada; roda `extrair`; roda `ja-no-anki` (avisa se
   o Anki está fechado e segue).
2. Mostra ao aluno: quantas questões, quantas puladas e por quê, quantos
   lotes. Não espera resposta: segue.
3. Despacha os subagentes dos lotes pendentes; espera todos; roda `validar`;
   corrige e revalida até `ok`.
4. Roda `montar`; entrega o caminho do `.txt` e o resumo do relatório.

## 7. Estrutura do projeto

```
gerar-cards-anki/
  README.md                       como usar (substitui COMO-USAR.md)
  CLAUDE.md                       contexto curto para o Claude Code neste projeto
  .claude/skills/gerar-cards/SKILL.md
  prompt/regras-cards.md          regras + exemplos (prefixo estável)
  config/baralhos.json            lista de baralhos (snapshot do AnkiConnect)
  scripts/extrair.js  ja-no-anki.js  validar.js  montar.js
  scripts/lib/marcacao.js  etiqueta.js  baralho.js  csv-anki.js  html-texto.js
  test/*.test.js                  node --test, com fixtures reais de HTML/MD
  test/fixtures/                  recortes dos exports da extensão
  entrada/   trabalho/   saida/   (gitignored; .gitkeep)
  docs/superpowers/specs/         este documento
```

Os arquivos antigos (`COMO-USAR.md`, `Prompt para gerar os cards anki.txt`,
`PROMPT-CARD-CERTO-ERRADO.md`, `Exemplo Card Anki.docx`) saem: o aluno
autorizou substituir. O `.docx` já está transcrito em
`extensao-tec/docs/anki/exemplos-cards.md`.

## 8. Testes

- `extrair`: fixtures com 1 questão múltipla escolha, 1 Certo/Errado, 1 sem
  gabarito, 1 com comentário, 1 com tabela e imagem, 1 sem disciplina; HTML e
  MD; loteamento e retomada (lote já gerado não é refeito).
- `marcacao`: os casos de `extensao-tec/test/anki-html.test.js`.
- `validar`: um `.cards.json` bom e um com cada tipo de erro.
- `montar`: cabeçalhos, 6 colunas, aspas, baralho pelas 4 regras, etiqueta,
  link vazio. Teste de ida e volta: ler o `.txt` gerado com um leitor
  TAB/aspas e recuperar os campos.
- `ja-no-anki`: só a parte pura (montar a consulta, interpretar a resposta).
- Prova real antes de entregar: importar um `.txt` pequeno no Anki do aluno
  (num baralho de teste) e abrir um card. Só com o aluno presente.

## 9. Decisões já tomadas (pelo aluno)

- Entrada: export do caderno de erradas + dúvidas, com gabarito; comentário
  do professor e indicação da resposta marcada podem vir ou não.
- Foco: mirar no erro e na dúvida.
- Saída: um arquivo único para importar, sem prévia; não entra sozinho.
- Quantidade: regra da extensão (1 C/E + 1 aberta, até 4).
- Etiqueta: regra da extensão quando houver disciplina/assunto; senão vazia.
- Pode substituir os arquivos antigos.
- Obsidian: só consulta, como atalho para questões já comentadas lá. Proibido
  criar ou alterar qualquer coisa no cofre.
- Subagentes com o modelo e o esforço da sessão (qualidade acima de economia).
- Mesmo visual dos cards da extensão: o TXT usa o tipo de nota existente, e o
  template dele fornece cores, caixas, tabelas e rodapé do TEC.

## 10. Decisões minhas (Claude), a conferir

- TXT em vez de `.apkg`: o `.apkg` carrega uma cópia do tipo de nota e pode
  duplicar ou sobrescrever o template do aluno; o TXT usa o tipo existente.
- Seis colunas com `#deck column`/`#tags column`, para o baralho e a etiqueta
  irem no próprio arquivo.
- Lotes de 8 questões, até 4 subagentes em paralelo.
- Dedup pelo AnkiConnect só quando o Anki está aberto; sem Anki, não pula.
- Obsidian: no máximo 3 notas por questão, pela pasta da disciplina.
- Sem dependências npm: só Node e testes com `node --test`.
- O extrator trata PDF como "o Claude lê e escreve o JSON", não por código.

## 11. Fica com quem constrói

- Como mapear a pasta do Obsidian a partir do nome da disciplina do TEC
  (`TI - Redes de Computadores` → `TI`; `Contabilidade Pública` → `CASP`):
  tabela simples em `config/`, com fallback por prefixo.
- Formato exato das mensagens de erro do validador e do relatório.
- Se `grep` não existir no shell do subagente, usar o Grep do próprio Claude.
- Detalhes da limpeza do HTML (entidades, `&nbsp;`, MathJax `\( \)`).
