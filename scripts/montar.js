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

const USO = 'uso: node scripts/montar.js trabalho/<nome> [--baralho "<nome do baralho>"]';

const lerArgumentos = (args) => {
  const posicionais = [];
  let baralhoFixo = "";
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== "--baralho") {
      posicionais.push(args[i]);
      continue;
    }
    baralhoFixo = (args[++i] ?? "").trim();
    if (!baralhoFixo) falhar(USO);
  }
  return { dirTrabalho: posicionais[0] ?? falhar(USO), baralhoFixo };
};

const { dirTrabalho, baralhoFixo } = lerArgumentos(process.argv.slice(2));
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
const { txt, relatorio, totais } = montarTxt({ questoes, cards, lotes, baralhos, nome, baralhoFixo });

mkdirSync("saida", { recursive: true });
writeFileSync(path.join("saida", `${nome}-cards.txt`), txt, "utf8");
writeFileSync(path.join("saida", `${nome}-relatorio.md`), relatorio, "utf8");
console.log(`saida/${nome}-cards.txt: ${totais.cards} cards de ${totais.questoes} questões`);
