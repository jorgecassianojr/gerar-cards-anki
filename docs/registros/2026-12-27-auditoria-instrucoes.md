# Registro — auditoria das instruções e limpeza (2026-12-27)

O que mudou, por quê, como foi feito e como desfazer. Só mudaram **instruções** (texto que o Claude lê) e configuração: nenhum script nem teste foi alterado.

Os arquivos ficam em dois lugares:

- **No projeto**: o Git guarda o antes e o depois.
- **Fora do projeto** (`~/.claude`, vale para todos os projetos): os originais estão em `~/.claude/copias-antes-auditoria-2026-12-27/`, com a mesma estrutura de pastas, e a comparação linha a linha em `diferencas.diff`, na mesma pasta.

## 1. Mudanças no projeto

| # | Arquivo | Tipo | Antes | Depois | Por quê |
|---|---|---|---|---|---|
| 1 | `CLAUDE.md` | removido | "hoje 196 passando" | sem o número | o número muda a cada teste novo |
| 2 | `docs/DOCUMENTACAO.md` (linha 3 e seção 13, item 2) | modificado | "190 testes passando"; "deve dar 190 passando" | sem o número; "deve passar inteiro" | estava errado: a suíte tem 196 |
| 3 | `.claude/skills/gerar-cards/SKILL.md`, passo do PDF | modificado | "spec §6.1" | "contrato na seção 5.1 de `docs/DOCUMENTACAO.md`" | a spec é histórica; vale a documentação |
| 4 | mesma skill, prompt do subagente | removido | "O JSON do lote é o conteúdo do item 4; onde as regras dizem que o lote vem na mensagem, considere esse arquivo." | — | `prompt/regras-cards.md` já diz que a mensagem traz o caminho do arquivo |
| 5 | mesma skill, prompt do subagente | incluído | — | só gravar o `lote-NN.cards.json` quando o lote inteiro estiver pronto (as correções pedidas pelo `validar` continuam valendo) | a regra global manda gravar resultado parcial, mas aqui lote com esse arquivo conta como concluído e seria pulado na retomada |
| 6 | mesma skill, `description` | modificado | "Gera o TXT de importação do Anki a partir de um caderno HTML/MD/PDF…" | inclui a pasta do export, "baralho de teste", "baralho final" e "amostra", e diz que não importa nada no Anki | é por esse texto que o Claude decide usar a skill |
| 7 | `docs/DOCUMENTACAO.md` (seções 4.1 e 10) | incluído | — | referência a este registro | achar o histórico |

Junto, em commit separado, foi a configuração que já estava alterada pelo uso de 2026-12-24:

- `config/obsidian.json`: Direito Tributário também consulta Reforma Tributária; Auditoria Privada e Contabilidade Geral também consultam Auditoria NFE; apelidos novos "Administração de Recursos Materiais" → Auditoria NFE e "Finanças e Conhecimentos Bancários" → Economia.
- `config/baralhos.json`: só a data; a lista de baralhos é a mesma.

## 2. Mudanças fora do projeto (`~/.claude`, todos os projetos)

| # | Arquivo | Tipo | O que mudou | Por quê |
|---|---|---|---|---|
| 8 | `karpathy.md` | removido | a frase "priorizam cautela em vez de velocidade"; ficou "Para tarefas triviais, use o bom senso." | cautela genérica, sem dizer qual é o risco |
| 9 | `skills/livro-didatico-erros/SKILL.md`, `description` | modificado | cerca de 20 gatilhos quase iguais viraram uma descrição por intenção | ocupava espaço em toda sessão e citava skills não encontradas |
| 10 | mesma skill, tabela de diferenças, triagem e seção 9 | modificado | saíram os nomes `resumo-questoes*`, `compilado-…`, `gerar-questoes-*`, `resolver-questoes-concursos`, `concurso-exatas-resolver` e `resolver-questoes-ti`; entraram `resumo-questoes-erradas`, `00-resolver-questoes-concursos` e `01-resolver-questoes-cespe` | o livro indicaria skills que não foram encontradas |
| 11 | mesma skill, quando perguntar | modificado | saíram as regras genéricas ("qualquer decisão que afete…"); ficaram os casos concretos e a aprovação do plano | o modelo parava em decisões de rotina |
| 12 | mesma skill, seções 2.2, 2.3 e 3.1 | modificado | saíram "PROIBIDO", "JAMAIS" e os pedidos de "pensamento estendido"; ficaram a mesma profundidade em todos os capítulos e a regra de não inventar dados | ênfase exagerada; a profundidade do raciocínio se ajusta no nível de esforço do aplicativo |
| 13 | mesma skill, seção 10 | removido | "Registre mentalmente padrões…" e os links sobre escrita de prompts | não há memória entre sessões por esse caminho |
| 14 | `skills/impeccable/SKILL.md`, "Setup" e "Design guidance" | modificado | saíram "MUST", "Non-optional" e as frases motivacionais; ficou a conferência visual antes de concluir | pressão sem informação nova. Skill de terceiros: uma atualização dela pode desfazer isto |

## 3. O que foi excluído na limpeza

Foi para a **Lixeira do Windows** (dá para restaurar até ela ser esvaziada):

- 16 arquivos `saida/*-relatorio.md`. Os 16 `-cards.txt` correspondentes já estavam arquivados fora do projeto.
- 8 arquivos `trabalho/*/HANDOFF.md`, todos de cadernos concluídos em 2026-12-24.

Apagada de vez: a pasta `.superpowers/`, que estava vazia.

**Mantido de propósito:**

- `trabalho/` (os 359 `questoes.json` e lotes): o `ja-no-anki.js` lê esses arquivos para não gerar card repetido. **Não apagar.**
- `docs/superpowers/` (spec e plano): são históricos, mas a seção 9 da documentação e comentários do código remetem a eles.

## 4. Como foi feito

1. Auditoria só de leitura das instruções, com o Claude Opus 5.6 como modelo-alvo.
2. Cópia dos três arquivos de fora do projeto antes de qualquer edição.
3. Troca por texto exato: cada trecho tinha de aparecer uma única vez no arquivo, senão nada era gravado.
4. Conferência da comparação antes/depois e `npm test` antes e depois (196 passando nas duas vezes).

**Atenção:** no mesmo dia havia outras sessões de auditoria abertas mexendo nos mesmos arquivos de `~/.claude`. A seção 2 descreve como eles ficaram às 13:51; se algum estiver diferente hoje, a mudança a mais veio de outra sessão.

**Não medido:** o efeito das instruções novas na qualidade dos cards e dos livros. Vale rodar uma amostra (`/gerar-cards --amostra …`) no próximo caderno.

## 5. Como desfazer

O jeito mais simples é pedir ao Claude: "desfaça a mudança nº X do registro `docs/registros/2026-12-27-auditoria-instrucoes.md`". Por baixo:

- **Projeto, tudo:** `git revert <commit>` (os commits estão em `git log -- docs/registros`; o da configuração é o `chore:` do mesmo dia).
- **Projeto, um item:** `git show <commit>` mostra o trecho antigo; recolocar à mão.
- **Fora do projeto, arquivo inteiro:** copiar de `~/.claude/copias-antes-auditoria-2026-12-27/` para o mesmo caminho dentro de `~/.claude/`.
- **Fora do projeto, um item:** pegar o trecho antigo (linhas com `-`) em `diferencas.diff`.
- **Relatórios e resumos:** restaurar pela Lixeira. O relatório também volta rodando `montar.js` no caderno.

## 6. O que ficou sem mexer

- **Skills da conta** (`prompt-master`, `image-prompt-generator`, `modernizar-skill`, as `resolver-questoes-*` e `frontend-completo`): têm nomes ou modelos desatualizados, mas a sincronização provavelmente regrava o arquivo local. A correção é na conta do Claude.
- **Plugin `superpowers`**: instruções com muita pressão; é de terceiros.
- **Regra global do "revisor independente"** e a preferência por subagentes na memória: escolhas do dono.
- **`~/.claude/skills/livro-didatico-erros.backup-20260913-202555-415/`**: cópia antiga com o mesmo nome da skill em uso; ficaria melhor fora de `skills/`.
- **Branch `gerar-cards`** (local e no GitHub): já está toda na `main`; pode ser apagada.
- **Comentários `spec §6.1`** em `scripts/lib/extrair-html.js` e `extrair-md.js`: só comentário de código.
