# gerar-cards-anki

Transforma um caderno de questões do TEC Concursos em um arquivo `.txt` que você importa no Anki. Os cards (2 a 4 por questão, um Certo/Errado e uma pergunta aberta, no mínimo) miram a armadilha em que você caiu. O Claude Code escreve os cards; o projeto só usa Node, sem `npm install`.

## 1. Exportar o caderno

Na extensão do TEC, exporte o caderno com gabarito e comentários. Prefira **Markdown**: as figuras vêm salvas em `imagens/` e o Claude as vê antes de escrever os cards. HTML também funciona, mas as figuras ficam de fora. PDF funciona, mas é mais lento (o Claude lê o PDF e monta as questões à mão).

Os cards miram a alternativa incorreta que o arquivo mostra. Para que ela seja a **sua** resposta, exporte nos modos "erradas" ou "última resolução"; no modo "tudo" a extensão mostra a incorreta mais marcada pelos usuários do site.

## 2. Colocar na pasta `entrada/`

Copie o arquivo para `entrada/` neste projeto. Export em Markdown com figuras, ou grande o bastante para vir dividido em partes, chega numa pasta (`… - índice.md`, `… - parte N.md`, `imagens/`): copie a pasta inteira, sem juntar nem tirar nada, e passe a pasta ao comando (`/gerar-cards "entrada/<pasta>"`).

## 3. Rodar

No Claude Code, aberto na pasta do projeto:

```
/gerar-cards entrada/<caderno>.html
```

Para provar o estilo antes, com só 4 questões (8 a 16 cards), que o Claude mostra no chat para você aprovar:

```
/gerar-cards --amostra entrada/<caderno>.html
```

Aprovou? Apague `trabalho/<nome>/` e rode o comando completo. Por baixo, a skill roda `node scripts/extrair.js`, `ja-no-anki.js`, despacha um subagente por lote de até 8 questões (até 4 ao mesmo tempo), roda `validar.js` até passar e termina com `montar.js`. Se a geração parar no meio, rode de novo: os lotes que já têm `lote-NN.cards.json` não são refeitos.

O resultado fica em `saida/`:

- `<nome>-cards.txt`: o arquivo para importar;
- `<nome>-relatorio.md`: o relatório.

## 4. Importar no Anki

1. `Arquivo > Importar` e escolha o `-cards.txt`.
2. Confira: tipo de nota `Card Certo/Errado`, separador **Tab**, "Permitir HTML nos campos" ligado e `Duplicatas: ignorar`.
3. Baralho e etiqueta já vêm do arquivo (colunas 5 e 6); não precisa escolher.
4. Veja a prévia, importe e abra um card.

### Testar num baralho antes

Antes de montar o arquivo, o `/gerar-cards` pergunta se você quer um **baralho de teste** (para conferir o visual) ou o **baralho final**. O arquivo começa com a linha `#deck column:5`, então o Anki lê o baralho de cada nota na coluna 5 e ignora o baralho escolhido na tela de importação. O comando que a skill usa no modo teste é:

```
node scripts/montar.js trabalho/<nome> --baralho "Teste"
```

Todas as notas do `-cards.txt` vão para o baralho `Teste` (o Anki cria se não existir; ele não precisa estar em `config/baralhos.json`). Depois de conferir o visual, apague as notas de teste (Procurar, selecione o baralho `Teste`, apague as notas) e rode o comando de novo **sem** `--baralho`: o arquivo é regravado com o mesmo nome e agora cada card vai para o baralho da sua disciplina.

Alternativa: apague à mão a linha `#deck column:5` do TXT; aí o baralho escolhido na tela de importação vale para todas as notas.

### Escolher o baralho no próprio pedido

Se você já disser no pedido, o `/gerar-cards` não pergunta: "baralho final" usa o baralho de cada disciplina; um nome ("Baralho CASP", "Baralho NF-e ECD") põe o caderno inteiro nesse baralho (`montar.js --baralho "CASP"`).

### Baralho que não existe no Anki

Se alguma questão fosse para um baralho que você não tem (por exemplo, a disciplina do TEC "Administração Geral e Pública" sem baralho com esse nome), o `/gerar-cards` não cria nada sozinho: pergunta para onde vão essas questões, mostrando o `#id` e o assunto de cada uma. Você escolhe um baralho existente ou manda criar o novo; por baixo, a skill roda `montar.js trabalho/<nome> --destino "Administração Geral e Pública=TI"` (o mesmo nome dos dois lados cria o baralho).

## Notas do Obsidian

Cada subagente procura a questão no seu cofre: primeiro pelo id no cofre inteiro, depois por termos do assunto nas pastas da disciplina. O `extrair.js` liga a disciplina do TEC à pasta do cofre (nome igual, trecho antes de " - " ou de " (", ou um apelido em `config/obsidian.json`). Se uma disciplina ficar sem pasta, ele avisa `Sem pasta do Obsidian`, e o `/gerar-cards` pergunta qual pasta usar antes de gerar. No fim, a resposta lista quais questões usaram nota e quais.

Consultar o cofre é obrigatório: se ele não for achado (por exemplo, com o Google Drive desmontado), o `extrair.js` para com `cofre do Obsidian não encontrado`, nenhum card é gerado e o `/gerar-cards` pergunta a você o que fazer. Resolva e peça de novo.

O projeto nunca importa nada sozinho e nunca escreve no seu cofre do Obsidian (que só é lido, para aproveitar as resoluções que você já tem lá).

## O que o relatório lista

Total de questões, questões geradas e cards (Certo/Errado e abertos), cards por baralho, questões puladas (sem gabarito; já tinham cards), questões que ganharam mais cards a seu pedido, questões com imagem omitida (confira o enunciado no TEC) e os passos de importação.

## Questões que já têm cards

Antes de gerar, o `ja-no-anki.js` procura cada questão pelo id (ou pelo id que está no link) no Anki e nos cadernos já gerados em `trabalho/`. Questão que já tem cards fica de fora, e o `/gerar-cards` pergunta, uma por uma, mostrando os cards que você já tem, se você quer mais cards para ela. Só com o seu *sim* ela volta (`node scripts/mais-cards.js trabalho/<nome> <id> …`), e os cards novos cobrem outro detalhe, ponto ou abordagem: o validador recusa pergunta igual ou quase igual a uma que você já tem.

## E se o Anki estiver fechado?

O `ja-no-anki.js` para com `Anki fechado: abra o Anki e rode de novo`: sem o Anki não dá para garantir que não há cards repetidos. Abra o Anki (com o AnkiConnect) e rode de novo.

## Configuração

- `config/obsidian.json`: pasta do cofre e apelidos de disciplina → pasta (ou lista de pastas, quando o nome do TEC cobre mais de uma, como a legislação estadual: Auditoria NFE, ICMS e LTE Geral).
- `config/baralhos.json`: baralhos do Anki (atualizado pelo `ja-no-anki.js` com o Anki aberto).
- `prompt/regras-cards.md`: as regras que os subagentes seguem ao escrever os cards.

## Testes

`npm test` (usa `node --test`, sem dependências).

## Para quem vai mexer no projeto

Veja `docs/DOCUMENTACAO.md`: arquitetura, contratos, decisões, pendências e ideias de melhoria.
