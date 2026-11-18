# gerar-cards-anki

Projeto de um aluno de concursos de auditor fiscal. Transforma um caderno de questões erradas ou com dúvida, exportado pela extensão TEC (`C:\Claude-Code\extensao-tec`), em um TXT de importação do Anki com 2 a 4 cards por questão, mirados na armadilha em que o aluno caiu, no tipo de nota `Card Certo/Errado`.

**Leia `docs/DOCUMENTACAO.md` antes de mudar qualquer coisa**: contratos de dados, módulos, CLIs, decisões, pendências e ideias de melhoria. A spec e o plano em `docs/superpowers/` são históricos; onde divergem, vale a documentação.

## Como usar

`/gerar-cards --amostra "entrada/<caderno>.html"` (4 questões, para aprovar) ou `/gerar-cards "entrada/<caderno>.html"` (caderno inteiro). A entrada também pode ser a pasta que a extensão grava (Markdown com `imagens/`, ou dividido em partes com índice): o `extrair` junta as partes e passa as figuras aos subagentes. A skill `.claude/skills/gerar-cards/SKILL.md` encadeia tudo; siga-a à risca, inclusive a pergunta "baralho de teste ou final?" antes de montar.

## Estrutura

- `scripts/`: CLIs `extrair.js`, `ja-no-anki.js`, `mais-cards.js`, `validar.js`, `montar.js`; `scripts/lib/` tem o núcleo puro e testado.
- `prompt/regras-cards.md`: prompt dos subagentes que escrevem os cards (porta de `extensao-tec/extensao-chrome/src/lib/anki-regras.js`).
- `config/obsidian.json` (cofre e apelidos disciplina → pasta ou lista de pastas) e `config/baralhos.json` (baralhos; `ja-no-anki` regrava).
- `entrada/`, `trabalho/<nome>/` (questoes.json, lotes/), `saida/`: fora do git.
- `test/` com `test/fixtures/` geradas por `scripts/dev/gerar-fixtures.mjs` a partir dos renderers da extensão (`extensao-tec/extensao-chrome/src/render/`).

## Regras do projeto

- Só Node 26, sem npm: nada de dependências nem `npm install`. Testes com `npm test` (`node --test`); hoje 196 passando.
- TDD para mudança de comportamento; commits `tipo: descrição` em português.
- O cofre do Obsidian é somente leitura: nunca criar, editar, mover nem apagar nada nele.
- Em todo caderno, consultar o cofre é obrigatório: sem cofre (`cofre do Obsidian não encontrado`, código 2 no `extrair`, ou um subagente que não o acha), pergunte ao aluno e nunca prossiga sem ele, nem ofereça prosseguir.
- Toda questão chega à pasta certa do cofre: o `extrair` grava `pastasObsidian` e avisa `Sem pasta do Obsidian`; com o aviso, pare e pergunte ao aluno, acrescente o apelido e rode `extrair --so-lotes`. Disciplina larga do TEC (ex.: legislação estadual, "AFO, Direito Financeiro e Contabilidade Pública") aponta para uma lista de pastas, nunca só para a do caderno da vez. A entrega lista as notas que os subagentes usaram.
- Baralho dito no pedido ("baralho final", "Baralho CASP"): não pergunte teste/final; baralho nomeado → `montar.js --baralho "<baralho>"`.
- Extensão mudou de formato ("formato não reconhecido" num caderno real): regere as fixtures e ajuste os extratores com TDD (seção 13 de `docs/DOCUMENTACAO.md`).
- Não importar no Anki pelo AnkiConnect: o aluno importa o arquivo. O AnkiConnect só é lido (`version`, `findNotes`, `notesInfo`, `deckNames`), e só por `ja-no-anki.js`.
- Nada de cards repetidos: questão que já tem cards (Anki ou outro caderno em `trabalho/`, busca por id exato ou id do link) só ganha cards novos se o aluno disser sim, perguntado uma questão por vez, e os novos cobrem outro detalhe ou abordagem. Anki fechado: parar, não seguir sem verificar.
- Subagentes de geração herdam modelo e esforço da sessão: não fixe `model` nem `effort`. Passe a eles os caminhos dos arquivos, não o texto colado.
- O campo Resposta do Certo/Errado é exatamente `Certo` ou `Errado`: o template do Anki só colore esses valores.
- Nunca criar baralho sem perguntar: card que iria para baralho que não existe no Anki faz o `montar` parar (código 2, bloco `Baralho novo`); pergunte ao aluno, um baralho por vez, para onde vão as questões listadas, e rode de novo com `--destino "<baralho novo>=<baralho>"` (o mesmo nome dos dois lados cria).
- O TXT tem `#deck column:5`: o baralho da tela de importação é ignorado. Para teste, `montar.js --baralho "Teste"`.
- Mudou o prompt? Rode a amostra e mostre os cards ao aluno antes do caderno inteiro.
- Resolveu ou criou uma pendência? Atualize as seções 11 e 12 de `docs/DOCUMENTACAO.md`.

## Próximo passo sugerido

Guardar a etiqueta da resposta do aluno (ideia 9 da seção 12) e pôr as notas do Obsidian usadas no relatório (ideia 4).
