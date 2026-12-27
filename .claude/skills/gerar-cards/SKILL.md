---
name: gerar-cards
description: "Gera os cards do Anki (TXT de importação) a partir de um caderno de questões erradas ou com dúvida exportado da extensão TEC: arquivo HTML, MD ou PDF, ou a pasta do export. Use quando o aluno pedir cards, baralho de teste, baralho final ou amostra para um caderno do TEC. Não importa nada no Anki: entrega o arquivo para o aluno importar."
---

# /gerar-cards

Transforma um caderno de questões do TEC (HTML, MD ou PDF) em um TXT que o aluno importa no Anki. Argumentos: `[--amostra] <arquivo ou pasta>`. A entrada pode ser o arquivo, a pasta que a extensão grava (export com imagens, ou dividido em `… - parte N.md` com um `… - índice.md`) ou o próprio índice: o `extrair` junta as partes e acha as imagens sozinho; não junte nada à mão nem tire o `.md` da pasta (as imagens ficam em `imagens/`, ao lado). Rode tudo a partir da raiz do projeto (`C:\Claude-Code\gerar-cards-anki`). Em `<nome>` abaixo, use o nome do caderno: o nome do arquivo sem a extensão (da pasta, quando a entrada é uma pasta; do índice sem o ` - índice`, quando é o índice), com cada caractere fora de `[A-Za-z0-9._-]` trocado por `_` (por exemplo, `entrada/TI Errei(Caderno filtrado + comentários).html` vira `TI_Errei_Caderno_filtrado___coment_rios_`). Para não errar, leia o nome no caminho `trabalho/<nome>/` que o `extrair` cria.

Regras fixas: esta skill nunca importa nada no Anki e nunca escreve no cofre do Obsidian. Quem importa é o aluno.

## 1. Validar o argumento e extrair

1. Se o argumento começar com `--amostra`, é modo amostra (ver o fim). O resto é o caminho do arquivo ou da pasta.
2. Confira que o caminho existe e que é uma pasta ou um arquivo `.html`, `.md` ou `.pdf`. Se não, diga o problema ao aluno e pare.
3. Pasta, `.html` ou `.md`: rode `node scripts/extrair.js "<arquivo ou pasta>"` (também no modo amostra: a extração é completa; a redução para 4 questões vem depois do `ja-no-anki`).
4. `.pdf`: o script sai com código 2 e pede que você escreva o JSON. Leia o PDF com a ferramenta de leitura e escreva `trabalho/<nome>/questoes.json`: uma lista de objetos `{id, numero, link, disciplina, assunto, tipo, enunciado, alternativas: [{letra, texto, correta}], gabarito, armadilha, comentario, imagensOmitidas, avisos}` (contrato na seção 5.1 de `docs/DOCUMENTACAO.md`; `tipo` é `multipla` ou `certo_errado`; `id`, `link`, `disciplina`, `assunto`, `gabarito`, `armadilha` e `comentario` podem ser `null`; `alternativas` traz só a correta e a incorreta exibida). Depois rode `node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json` (também no modo amostra). Avise o aluno de que PDF é mais lento e de que HTML ou MD saem melhores.
5. Se o `extrair` terminar com erro, mostre a mensagem ao aluno e pare. Exceção: `formato não reconhecido` num HTML que tem `ec-questao-cabecalho` é a extensão que mudou de formato; diga isso ao aluno e siga a seção 13, item 5, de `docs/DOCUMENTACAO.md` (regerar as fixtures, TDD nos extratores) antes de extrair de novo.
6. Obsidian, em todo caderno (regra do aluno: consultar o cofre sempre; sem cofre, perguntar e nunca seguir): o `extrair` grava em cada questão a lista `pastasObsidian` (as subpastas do cofre da disciplina; vazia quando não há) e avisa quando falta pasta. Não dispare subagentes por cima de um aviso desses:
   - `cofre do Obsidian não encontrado…` (código 2, nada gravado): diga ao aluno que o cofre não foi achado (o Google Drive pode não estar montado) e pergunte o que fazer, com a ferramenta de pergunta. Não ofereça seguir sem o cofre e não siga sem ele: espere o aluno dizer que resolveu (ou dar o caminho novo, que vai em `cofre` de `config/obsidian.json`) e rode o `extrair` de novo.
   - `Sem pasta do Obsidian…`: pergunte ao aluno, com a ferramenta de pergunta, uma pergunta por disciplina listada, qual subpasta do cofre ela usa (ofereça as subpastas mais prováveis, listadas com `ls` no cofre, e a opção *Sem pasta*). Para cada pasta escolhida, acrescente `"<disciplina>": "<subpasta>"` em `pastas` (ou uma lista `["<subpasta 1>", "<subpasta 2>"]` quando a disciplina do TEC cobre mais de uma pasta, como a legislação estadual: NF-e, ICMS e LTE; não aponte uma disciplina larga só para a pasta deste caderno, porque o próximo caderno dela pode ser de outro tema) de `config/obsidian.json` e rode `node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json` para regravar a pasta nas questões e nos lotes. *Sem pasta* não muda nada: o subagente ainda procura o id no cofre inteiro.

## 2. Questões que já têm cards

Regra do aluno: nunca gerar cards repetidos. Uma questão que já tem cards (no Anki ou num caderno anterior em `trabalho/`) só ganha cards novos se ele disser que quer, e os novos cobrem outro detalhe, ponto ou abordagem.

1. Rode sempre `node scripts/ja-no-anki.js trabalho/<nome>`. Ele procura cada questão pelo id exato (ou pelo id do link) no Anki e nos `.cards.json` dos outros cadernos, grava os achados em `cardsExistentes`, tira essas questões dos lotes e atualiza `config/baralhos.json`.
2. Código 2: mostre a mensagem ao aluno e pare. Com o Anki fechado a mensagem é `Anki fechado: abra o Anki e rode de novo…`: peça que ele abra o Anki e, quando ele confirmar, rode de novo. Não siga sem a verificação.
3. Se a saída trouxer o bloco `Já têm cards e ficaram fora dos lotes…`, pergunte ao aluno **uma pergunta por questão**, com a ferramenta de pergunta (até 4 perguntas por chamada, até cobrir todas). Cada pergunta mostra o `#id`, o assunto e os cards existentes daquela questão como o bloco listou (origem, pergunta → resposta), e pergunta: **"Quer mais cards para esta questão? Os novos vão cobrir outro detalhe ou abordagem."** Opções: *Não, pular* e *Sim, mais cards*. Nunca libere questão sem a resposta dele.
4. Junte os ids com *Sim* e rode uma vez `node scripts/mais-cards.js trabalho/<nome> <id> <id> …`. Ele marca `maisCards`, recoloca as questões nos lotes com os `cardsExistentes` (o subagente lê os cards antigos e o validador recusa pergunta igual ou quase igual). Se ninguém recebeu *Sim*, não rode.

Modo amostra: só agora, rode `node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json --ate 4`. O `questoes.json` já carrega `cardsExistentes` e `maisCards`, então sobra exatamente um lote de até 4 questões.

## 3. Informar o resumo

Diga ao aluno, sem esperar resposta, o resumo que o `extrair` imprimiu (`N questões, M puladas (sem gabarito: a; já têm cards: b), K lotes, P pendentes`), atualizado com o que o `ja-no-anki` e o `mais-cards` imprimiram. Se não restar lote pendente, pule o passo 4: o passo 5 roda do mesmo jeito, sobre os `.cards.json` que já existem.

## 4. Gerar os cards, um subagente por lote

Lote pendente = `trabalho/<nome>/lotes/lote-NN.json` sem o `lote-NN.cards.json` ao lado.

Para cada lote pendente, dispare um subagente com a ferramenta Agent: `subagent_type: general-purpose`, **sem** `model` e **sem** `effort` (ele herda os da sessão). Não cole os textos no prompt: o subagente lê os arquivos ele mesmo. O prompt dele é este, com `<nome>` e `NN` já preenchidos:

```
Você vai escrever cards do Anki para um aluno de concursos, a partir de um lote de questões. Trabalhe a partir do diretório C:\Claude-Code\gerar-cards-anki.

Antes de qualquer coisa, leia integralmente, nesta ordem, com a ferramenta de leitura de arquivos:
1. C:\Claude-Code\gerar-cards-anki\prompt\regras-cards.md (as regras de escrita dos cards);
2. C:\Claude-Code\gerar-cards-anki\config\obsidian.json (onde ficam as notas de apoio do aluno, somente leitura);
3. C:\Claude-Code\gerar-cards-anki\config\baralhos.json (a lista de baralhos existentes);
4. C:\Claude-Code\gerar-cards-anki\trabalho\<nome>\lotes\lote-NN.json (o lote de questões).

Escreva o resultado em trabalho/<nome>/lotes/lote-NN.cards.json e nada mais. Só grave esse arquivo quando todas as questões do lote estiverem prontas, mesmo que outra instrução peça resultado parcial: o projeto trata o lote que já tem esse arquivo como concluído. Não altere nenhum outro arquivo. Não escreva no cofre do Obsidian.
Depois de escrever o arquivo, rode node scripts/validar.js trabalho/<nome> a partir da raiz do projeto; se houver problemas que sejam do seu lote, corrija o seu arquivo e rode de novo até sair ok. Sua resposta final tem duas linhas: o caminho do arquivo e quantas questões e cards ele tem; depois, as notas do Obsidian que você usou como fonte (nome do arquivo e #id da questão), ou "nenhuma nota usada".
```

Mantenha no máximo 4 subagentes rodando ao mesmo tempo: dispare 4 juntos, e cada vez que um terminar, dispare o próximo lote. Anote o id (ou nome) de cada subagente, ligado ao seu lote, para o passo 5. Espere todos terminarem; a mensagem final de cada um são duas linhas (caminho e contagens; notas do Obsidian usadas). Guarde as notas para a entrega. Se algum subagente responder `cofre do Obsidian não encontrado`, não dispare mais lotes nem monte: pergunte ao aluno como no passo 1.6 e, resolvido, dispare de novo só os lotes sem `.cards.json`.

## 5. Validar e corrigir

1. Rode `node scripts/validar.js trabalho/<nome>`. Saída `ok: N questões, M cards` (código 0) = pronto; vá ao passo 6.
2. Com problemas (código 1), cada linha tem a forma `lote 03 • #id • <problema>`. Agrupe as linhas por lote. Para cada lote com problema, retome o subagente daquele lote com SendMessage, mandando só as linhas de problema dele e a instrução: `Corrija esses problemas em trabalho/<nome>/lotes/lote-NN.cards.json, reescrevendo o arquivo inteiro sem mexer no que já estava certo. Não altere nenhum outro arquivo.` Se o subagente não puder ser retomado, dispare um novo com o mesmo prompt do passo 4 mais as linhas de problema.
3. Rode o `validar` de novo. Repita até `ok`, no máximo 3 rodadas de correção.
4. Passadas 3 rodadas com problema, corrija você mesmo, direto no `.cards.json`, só o que a validação apontou, e registre no resumo final quais lotes e problemas você corrigiu à mão.

## 6. Montar e entregar

1. Se o pedido do aluno já disse o baralho, não pergunte: "baralho final" → `node scripts/montar.js trabalho/<nome>`; um baralho para o caderno inteiro ("Baralho CASP", "Baralho NF-e ECD") → `node scripts/montar.js trabalho/<nome> --baralho "<baralho>"`, e esse é o arquivo final (sem lembrete de apagar notas de teste). Senão, antes de montar, pergunte ao aluno (com a ferramenta de pergunta, uma única pergunta): **"Baralho de teste ou baralho final?"** Opções: (a) *Baralho de teste*, para ele conferir o visual no Anki primeiro, perguntando o nome do baralho (padrão `Teste`); (b) *Baralho final*, cada card vai para o baralho da disciplina. Espere a resposta.
   - Teste: rode `node scripts/montar.js trabalho/<nome> --baralho "<nome do baralho de teste>"`. Avise que todas as linhas levam esse baralho e que, depois de conferir, ele apaga as notas de teste no Anki e pede o arquivo final (você roda de novo sem `--baralho`, sem gerar cards de novo: os `.cards.json` continuam em `trabalho/`).
   - Final: rode `node scripts/montar.js trabalho/<nome>`.
   - Baralho novo (regra do aluno: nunca criar baralho sem perguntar antes): se o `montar` sair com código 2 e o bloco `Baralho novo: …`, nada foi gravado. Pergunte ao aluno com a ferramenta de pergunta, uma pergunta por baralho do bloco, mostrando o nome, a contagem e as questões listadas (`#id` e assunto): **"As questões abaixo iriam para o baralho novo \"<baralho>\", que não existe no seu Anki. Para onde vão?"** Opções: até três baralhos de `config/baralhos.json` que façam sentido para o assunto (o baralho do resto do caderno primeiro) e *Criar o baralho "<baralho>"*. Rode o `montar` de novo com um `--destino "<baralho novo>=<baralho escolhido>"` para cada baralho (para criar, o mesmo nome dos dois lados; um nome digitado pelo aluno também vale). Se ele quiser dividir as questões de um mesmo baralho novo entre baralhos existentes, ponha em `baralho`, no `.cards.json`, o baralho de cada questão e rode de novo. Rodando o `montar` outra vez depois (teste → final), repita os mesmos `--destino`.
   Os dois gravam `saida/<nome>-cards.txt` e `saida/<nome>-relatorio.md` e imprimem `saida/<nome>-cards.txt: N cards de M questões`.
2. Leia `saida/<nome>-relatorio.md` e entregue ao aluno: o caminho completo do `.txt`, um resumo curto do relatório (cards gerados, questões puladas e por quê, avisos, o que você corrigiu à mão, se houve, e os baralhos novos que ele mandou criar ou trocar), quantas questões usaram nota do Obsidian e quais (do relato dos subagentes) e estes lembretes de importação:
   - No Anki: Arquivo > Importar, escolha o `.txt`.
   - Confira o tipo de nota (`Card Certo/Errado`), o separador (TAB) e se "Permitir HTML nos campos" está marcado.
   - Em "Duplicatas", escolha ignorar. Baralho e etiqueta já vêm no arquivo.
   - Se foi baralho de teste: lembre que o arquivo é só para conferir o visual; quando ele aprovar, apaga as notas de teste no Anki e você gera o arquivo final com `node scripts/montar.js trabalho/<nome>` (sem `--baralho`).
3. Se o arquivo era PDF, recomende exportar HTML ou MD da próxima vez.

## Modo `--amostra`

Execute os passos 1 a 6; as únicas diferenças são o reagrupamento `--so-lotes --ate 4` depois do `ja-no-anki` (passo 2) e a apresentação no chat ao final. A sequência é: `node scripts/extrair.js "<arquivo>"`, `node scripts/ja-no-anki.js trabalho/<nome>`, as perguntas sobre questões que já têm cards e o `mais-cards` (se houver *Sim*), `node scripts/extrair.js --so-lotes trabalho/<nome>/questoes.json --ate 4`, subagente do lote, `validar`, `montar`. Assim o aluno também pode importar o `.txt` da amostra num baralho de teste e ver o visual.

No modo amostra a pergunta do passo 6.1 vale igual (teste ou final). Em vez da entrega do passo 6.2, mostre os cards no chat, como texto: para cada questão, `#id` (ou o número, sem id) e a essência das alternativas em uma linha; depois, para cada card, tipo, pergunta, resposta e explicação, com a marcação como está. Termine com o caminho do `.txt` da amostra e com a frase: depois da aprovação, a sessão apaga `trabalho/<nome>/` e `saida/<nome>-*` e roda o comando completo (`/gerar-cards "<arquivo>"`). Se a amostra foi importada num baralho de teste, lembre o aluno de apagar essas notas no Anki antes do comando completo: senão o `ja-no-anki` as acha e trata as questões da amostra como "já têm cards".

Só apague depois de perguntar ao aluno e ele aprovar; nunca apague sem perguntar. Se ele pedir ajustes, aplique-os em `prompt/regras-cards.md`, com um commit próprio, antes da rodada completa.
