# gerar-cards-anki

Projeto de um aluno de concursos de auditor fiscal. Transforma um caderno de questões exportado da extensão TEC (HTML, MD ou PDF) em um TXT de importação do Anki, com 2 a 4 cards por questão, mirados na armadilha em que o aluno caiu.

## Como usar

Use `/gerar-cards entrada/<caderno>.html` (ou `/gerar-cards --amostra entrada/<caderno>.html` para provar com 4 questões antes). A skill `.claude/skills/gerar-cards/SKILL.md` encadeia tudo; siga-a à risca.

## Estrutura

- `entrada/`: cadernos exportados (não versionados).
- `scripts/`: CLIs em Node: `extrair.js`, `ja-no-anki.js`, `validar.js`, `montar.js`; `scripts/lib/` tem o código comum.
- `prompt/regras-cards.md`: prompt dos subagentes que escrevem os cards.
- `config/`: `obsidian.json` (cofre e pastas por disciplina) e `baralhos.json` (baralhos do Anki).
- `trabalho/<nome>/`: `questoes.json` e `lotes/` (lote-NN.json e lote-NN.cards.json). Não versionado.
- `saida/`: `<nome>-cards.txt` e `<nome>-relatorio.md`. Não versionado.
- `test/`: testes (`npm test`). `docs/superpowers/specs/`: o desenho.

## Regras do projeto

- Só Node, sem npm: nada de dependências nem `npm install`; os testes usam `node --test`.
- O cofre do Obsidian é somente leitura: nunca criar, editar, mover nem apagar nada nele.
- Não importar no Anki pelo AnkiConnect: o aluno importa o arquivo. O AnkiConnect só é lido, e só por `ja-no-anki.js`.
- Subagentes de geração herdam modelo e esforço da sessão: não fixe `model` nem `effort`.
- Mudou um script? Rode `npm test`.
