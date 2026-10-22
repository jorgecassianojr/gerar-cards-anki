---
name: gerar-cards
description: Gera o TXT de importação do Anki a partir de um caderno HTML/MD/PDF exportado da extensão TEC
---

# /gerar-cards

Transforma um caderno de questões do TEC (HTML, MD ou PDF) em um TXT que o aluno importa no Anki. Argumentos: `[--amostra] <arquivo>`. Rode tudo a partir da raiz do projeto (`C:\Claude-Code\gerar-cards-anki`). Em `<nome>` abaixo, use o nome do caderno: o nome do arquivo sem a extensão, com cada caractere fora de `[A-Za-z0-9._-]` trocado por `_` (por exemplo, `entrada/TI Errei(Caderno filtrado + comentários).html` vira `TI_Errei_Caderno_filtrado___coment_rios_`). Para não errar, leia o nome no caminho `trabalho/<nome>/` que o `extrair` cria.

Regras fixas: esta skill nunca importa nada no Anki e nunca escreve no cofre do Obsidian. Quem importa é o aluno.

## 1. Validar o argumento e extrair

1. Se o argumento começar com `--amostra`, é modo amostra (ver o fim). O resto é o caminho do arquivo.
2. Confira que o arquivo existe e que a extensão é `.html`, `.md` ou `.pdf`. Se não, diga o problema ao aluno e pare.
3. `.html` ou `.md`: rode `node scripts/extrair.js "<arquivo>"`. No modo amostra, acrescente `--ate 4`: `node scripts/extrair.js "<arquivo>" --ate 4`.
4. `.pdf`: o script sai com código 2 e pede que você escreva o JSON. Leia o PDF com a ferramenta de leitura e escreva `trabalho/<nome>/questoes.json`: uma lista de objetos `{id, numero, link, disciplina, assunto, tipo, enunciado, alternativas: [{letra, texto, correta}], gabarito, armadilha, comentario, imagensOmitidas, avisos}` (spec §6.1; `tipo` é `multipla` ou `certo_errado`; `id`, `link`, `disciplina`, `assunto`, `gabarito`, `armadilha` e `comentario` podem ser `null`; `alternativas` traz só a correta e a incorreta exibida). Depois rode `node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json` (no modo amostra, com `--ate 4`). Avise o aluno de que PDF é mais lento e de que HTML ou MD saem melhores.
5. Se o `extrair` terminar com erro, mostre a mensagem ao aluno e pare.

## 2. Já no Anki

Rode sempre `node scripts/ja-no-anki.js trabalho/<nome>`. Com o Anki fechado ele imprime `Anki fechado: seguindo sem verificar duplicatas` e sai com 0: siga em frente. Ele atualiza `config/baralhos.json` e tira dos lotes as questões já no Anki.

## 3. Informar o resumo

Diga ao aluno, sem esperar resposta, o resumo que o `extrair` imprimiu (`N questões, M puladas (sem gabarito: a; já no Anki: b), K lotes, P pendentes`), atualizado com o que o `ja-no-anki` imprimiu. Se não restar lote pendente, pule para o passo 5.

## 4. Gerar os cards, um subagente por lote

Lote pendente = `trabalho/<nome>/lotes/lote-NN.json` sem o `lote-NN.cards.json` ao lado. Leia uma vez o texto integral de `prompt/regras-cards.md`, `config/obsidian.json` e `config/baralhos.json`.

Para cada lote pendente, dispare um subagente com a ferramenta Agent: `subagent_type: general-purpose`, **sem** `model` e **sem** `effort` (ele herda os da sessão). O prompt dele é, nesta ordem, o texto integral de:

1. `prompt/regras-cards.md`;
2. `config/obsidian.json`;
3. `config/baralhos.json`;
4. `trabalho/<nome>/lotes/lote-NN.json`;
5. a frase final: `Escreva o resultado em trabalho/<nome>/lotes/lote-NN.cards.json e nada mais. Não altere nenhum outro arquivo. Não escreva no cofre do Obsidian. Trabalhe a partir do diretório C:\Claude-Code\gerar-cards-anki.` (com `<nome>` e `NN` já preenchidos).

Mantenha no máximo 4 subagentes rodando ao mesmo tempo: dispare 4 juntos, e cada vez que um terminar, dispare o próximo lote. Anote o id (ou nome) de cada subagente, ligado ao seu lote, para o passo 5. Espere todos terminarem; a mensagem final de cada um é uma linha (caminho e contagens).

## 5. Validar e corrigir

1. Rode `node scripts/validar.js trabalho/<nome>`. Saída `ok: N questões, M cards` (código 0) = pronto; vá ao passo 6.
2. Com problemas (código 1), cada linha tem a forma `lote 03 • #id • <problema>`. Agrupe as linhas por lote. Para cada lote com problema, retome o subagente daquele lote com SendMessage, mandando só as linhas de problema dele e a instrução: `Corrija esses problemas em trabalho/<nome>/lotes/lote-NN.cards.json, reescrevendo o arquivo inteiro sem mexer no que já estava certo. Não altere nenhum outro arquivo.` Se o subagente não puder ser retomado, dispare um novo com o mesmo prompt do passo 4 mais as linhas de problema.
3. Rode o `validar` de novo. Repita até `ok`, no máximo 3 rodadas de correção.
4. Passadas 3 rodadas com problema, corrija você mesmo, direto no `.cards.json`, só o que a validação apontou, e registre no resumo final quais lotes e problemas você corrigiu à mão.

## 6. Montar e entregar

1. Rode `node scripts/montar.js trabalho/<nome>`. Ele grava `saida/<nome>-cards.txt` e `saida/<nome>-relatorio.md` e imprime `saida/<nome>-cards.txt: N cards de M questões`.
2. Leia `saida/<nome>-relatorio.md` e entregue ao aluno: o caminho completo do `.txt`, um resumo curto do relatório (cards gerados, questões puladas e por quê, avisos, o que você corrigiu à mão, se houve) e estes lembretes de importação:
   - No Anki: Arquivo > Importar, escolha o `.txt`.
   - Confira o tipo de nota (`Card Certo/Errado`), o separador (TAB) e se "Permitir HTML nos campos" está marcado.
   - Em "Duplicatas", escolha ignorar. Baralho e etiqueta já vêm no arquivo.
3. Se o arquivo era PDF, recomende exportar HTML ou MD da próxima vez.

## Modo `--amostra`

Roda o mesmo fluxo com `--ate 4` (4 questões, de 8 a 16 cards), mas, em vez da entrega do passo 6, mostre os cards gerados ao aluno no chat para aprovação, antes da rodada completa: para cada questão, a pergunta, a resposta e a explicação de cada card, em texto (leia os `lote-NN.cards.json`). Pergunte se o estilo está bom ou o que ajustar. Se ele aprovar, apague `trabalho/<nome>/` (você ou ele) e rode a skill de novo sem `--amostra` para o caderno inteiro. Se pedir ajustes, diga que as regras ficam em `prompt/regras-cards.md`.
