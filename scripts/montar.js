import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validarCaderno } from "./lib/validar-cards.js";
import { formatarProblema, lerBaralhos, lerLotesECards } from "./lib/caderno-disco.js";
import { montarTxt } from "./lib/montar-txt.js";

const falhar = (mensagem) => {
  console.error(mensagem);
  process.exit(2);
};

const USO = 'uso: node scripts/montar.js trabalho/<nome> [--baralho "<nome do baralho>"] [--destino "<baralho novo>=<baralho>"]…';

// "<baralho novo>=<baralho>": os dois lados preenchidos; o mesmo nome dos dois lados cria o baralho.
const lerDestino = (valor) => {
  const sinal = (valor ?? "").indexOf("=");
  const de = sinal < 0 ? "" : valor.slice(0, sinal).trim();
  const para = sinal < 0 ? "" : valor.slice(sinal + 1).trim();
  return de && para ? [de, para] : falhar(USO);
};

const lerArgumentos = (args) => {
  const posicionais = [];
  const destinos = {};
  let baralhoFixo = "";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--destino") {
      const [de, para] = lerDestino(args[++i]);
      destinos[de] = para;
    } else if (args[i] === "--baralho") {
      baralhoFixo = (args[++i] ?? "").trim();
      if (!baralhoFixo) falhar(USO);
    } else {
      posicionais.push(args[i]);
    }
  }
  return { dirTrabalho: posicionais[0] ?? falhar(USO), baralhoFixo, destinos };
};

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

const avisoBaralhosNovos = (novos) => [
  'Baralho novo: estes baralhos não existem no Anki, e nada foi gravado. Pergunte ao aluno para onde vai cada um e rode de novo com --destino "<baralho novo>=<baralho>" (o mesmo nome dos dois lados cria o baralho).',
  ...novos.flatMap(({ baralho, cards, questoes }) => [
    `"${baralho}" • ${plural(questoes.length, "questão", "questões")}, ${plural(cards, "card", "cards")}`,
    ...questoes.map((q) => `  #${q.id} • ${q.assunto || "(sem assunto)"}${q.link ? ` • ${q.link}` : ""}`),
  ]),
].join("\n");

const { dirTrabalho, baralhoFixo, destinos } = lerArgumentos(process.argv.slice(2));
const dirLotes = path.join(dirTrabalho, "lotes");
if (!existsSync(dirLotes)) falhar(`não encontrei ${dirLotes}`);

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dirConfig = process.env.ANKI_CONFIG_DIR ?? path.join(raiz, "config");

let baralhos;
try {
  baralhos = lerBaralhos(dirConfig);
} catch (erro) {
  falhar(`não consegui ler config/baralhos.json: ${erro.message}`);
}

const { lotes, cards } = lerLotesECards(dirLotes);
const problemas = validarCaderno({ lotes, cards, baralhos });
if (problemas.length > 0) {
  for (const p of problemas) console.log(formatarProblema(p));
  process.exit(1);
}

const arquivoQuestoes = path.join(dirTrabalho, "questoes.json");
let questoes;
try {
  questoes = JSON.parse(readFileSync(arquivoQuestoes, "utf8"));
} catch (erro) {
  falhar(`não consegui ler ${arquivoQuestoes}: ${erro.message}`);
}

const nome = path.basename(path.resolve(dirTrabalho));
const { txt, relatorio, totais, baralhosNovos } = montarTxt({ questoes, cards, lotes, baralhos, nome, baralhoFixo, destinos });
if (baralhosNovos.length > 0) falhar(avisoBaralhosNovos(baralhosNovos));

mkdirSync("saida", { recursive: true });
writeFileSync(path.join("saida", `${nome}-cards.txt`), txt, "utf8");
writeFileSync(path.join("saida", `${nome}-relatorio.md`), relatorio, "utf8");
console.log(`saida/${nome}-cards.txt: ${totais.cards} cards de ${totais.questoes} questões`);
