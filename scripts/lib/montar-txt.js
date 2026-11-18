import { marcacaoParaHtml } from "./marcacao.js";
import { etiquetaAssunto } from "./etiqueta.js";
import { escolherBaralho } from "./baralho.js";
import { CABECALHO_ANKI, linhaAnki } from "./csv-anki.js";
import { motivoPulo } from "./lotes.js";

const chave = (q) => ((q?.id ?? null) !== null ? `id:${q.id}` : `n:${q?.numero}`);
const rotulo = (q) => ((q.id ?? null) !== null ? String(q.id) : String(q.numero));
const referencia = (q) => (q.link ? `[#${rotulo(q)}](${q.link})` : `#${rotulo(q)}`);

const BLOCO_IMPORTACAO = [
  "## Como importar no Anki",
  "",
  "1. No Anki, abra `Arquivo > Importar` e selecione o arquivo `-cards.txt`.",
  "2. Confira: tipo de nota `Card Certo/Errado`, separador Tab, \"Permitir HTML nos campos\" ligado, `Duplicatas: ignorar`.",
  "3. Baralho e etiquetas vêm das colunas 5 e 6 (o baralho da tela só vale para linhas com a coluna vazia).",
  "4. Confira a prévia e, depois de importar, abra um card.",
];

function listaPorMotivo(titulo, questoes) {
  return [`**${titulo}:** ${questoes.length === 0 ? "nenhuma" : ""}`.trimEnd(), ...questoes.map((q) => `- ${referencia(q)}`)];
}

function montarRelatorio({ nome, totalCaderno, totais, puladas, maisCards, imagem, baralhoFixo }) {
  const baralhos = Object.entries(totais.porBaralho);
  return [
    `# Relatório — ${nome}`,
    "",
    `- Questões no caderno: ${totalCaderno}`,
    `- Questões geradas: ${totais.questoes}`,
    `- Cards: ${totais.cards}`,
    `- Certo/Errado: ${totais.certoErrado}`,
    `- Abertas: ${totais.aberta}`,
    "",
    "## Cards por baralho",
    "",
    ...(baralhoFixo ? [`Baralho forçado pela opção --baralho: ${baralhoFixo}`, ""] : []),
    "| Baralho | Cards |",
    "| --- | ---: |",
    ...baralhos.map(([b, n]) => `| ${b === "" ? "(sem baralho)" : b} | ${n} |`),
    "",
    "## Questões puladas",
    "",
    ...listaPorMotivo("Sem gabarito", puladas.semGabarito),
    "",
    ...listaPorMotivo("Já tinham cards", puladas.jaTemCards),
    "",
    ...listaPorMotivo("Mais cards a pedido do aluno", maisCards),
    "",
    "## Questões com imagem omitida",
    "",
    "Geradas, mas confira o enunciado original no TEC:",
    "",
    ...(imagem.length === 0 ? ["nenhuma"] : imagem.map((q) => `- ${referencia(q)}`)),
    "",
    ...BLOCO_IMPORTACAO,
    "",
  ].join("\n");
}

// Baralho que não existe no Anki, nem foi escolhido pelo aluno em --destino: o aluno decide antes de criar.
function anotarBaralhoNovo(novos, { baralho, questao, nCards, baralhos, aprovados }) {
  if (baralho === "" || baralhos.includes(baralho) || aprovados.has(baralho)) return;
  const grupo = novos.get(baralho) ?? { baralho, cards: 0, questoes: [] };
  grupo.cards += nCards;
  grupo.questoes.push({ id: rotulo(questao), assunto: questao.assunto ?? "", link: questao.link ?? "" });
  novos.set(baralho, grupo);
}

export function montarTxt({ questoes, cards, lotes, baralhos, nome = "caderno", baralhoFixo = "", destinos = {} }) {
  const porChave = new Map(questoes.map((q) => [chave(q), q]));
  const aprovados = new Set(Object.values(destinos));
  const novos = new Map();
  const linhas = [];
  const geradas = [];
  const maisCards = [];
  const totais = { questoes: 0, cards: 0, certoErrado: 0, aberta: 0, porBaralho: {} };

  for (const lote of [...lotes].sort((a, b) => a.numero - b.numero)) {
    const doLote = cards.get(lote.numero)?.questoes ?? [];
    const cardsPorChave = new Map(doLote.map((c) => [chave(c), c]));
    for (const entrada of lote.questoes) {
      const dados = cardsPorChave.get(chave(entrada));
      if (!dados) continue;
      const questao = porChave.get(chave(entrada)) ?? entrada;
      // Liberada pelo aluno vale pelo lote: o questoes.json pode ter sido reextraído depois.
      const liberada = entrada.maisCards === true || questao.maisCards === true;
      if (motivoPulo({ ...questao, maisCards: liberada }) !== null) continue;
      const escolhido = escolherBaralho(questao.disciplina, dados.baralho, baralhos);
      const baralho = baralhoFixo || (destinos[escolhido] ?? escolhido);
      if (!baralhoFixo) anotarBaralhoNovo(novos, { baralho, questao, nCards: dados.cards.length, baralhos, aprovados });
      const etiqueta = etiquetaAssunto(questao.disciplina, questao.assunto);
      geradas.push(questao);
      if (liberada) maisCards.push(questao);
      totais.questoes++;
      for (const c of dados.cards) {
        linhas.push(linhaAnki([
          marcacaoParaHtml(c.pergunta), marcacaoParaHtml(c.resposta), marcacaoParaHtml(c.explicacao),
          questao.link ?? "", baralho, etiqueta,
        ]));
        totais.cards++;
        if (c.tipo === "certo_errado") totais.certoErrado++;
        else totais.aberta++;
        totais.porBaralho[baralho] = (totais.porBaralho[baralho] ?? 0) + 1;
      }
    }
  }

  const semGabarito = questoes.filter((q) => (q.avisos ?? []).includes("sem gabarito"));
  const geradasChaves = new Set(geradas.map(chave));
  const jaTemCards = questoes.filter((q) => motivoPulo(q) === "já tem cards" && !geradasChaves.has(chave(q)));
  const imagem = geradas.filter((q) => (q.imagensOmitidas ?? 0) > 0);
  const ids = (lista) => lista.map(rotulo);
  const puladas = { semGabarito: ids(semGabarito), jaTemCards: ids(jaTemCards), imagem: ids(imagem) };

  const relatorio = montarRelatorio({
    nome,
    totalCaderno: questoes.length,
    totais,
    puladas: { semGabarito, jaTemCards },
    maisCards,
    imagem,
    baralhoFixo,
  });
  const txt = CABECALHO_ANKI + linhas.map((l) => `${l}\n`).join("");
  return { txt, relatorio, totais: { ...totais, puladas, maisCards: ids(maisCards) }, baralhosNovos: [...novos.values()] };
}
