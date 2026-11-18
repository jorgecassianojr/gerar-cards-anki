// Entrada do extrair: um arquivo, a pasta de um export ou o índice de um export dividido.
// A extensão (src/lib/plano-gravacao.js) grava o caderno grande numa pasta com
// "<base> - índice.md", "<base> - parte N.md" e imagens/; o caderno com imagens e sem
// partes vai numa pasta com "<base>.md" e imagens/.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const INDICE = / - índice\.md$/i;
const LINK_PARTE = /^- \[Parte \d+ de \d+[^\]]*\]\(([^)\s]+)\)\s*$/gm;
const CADERNO = /\.(?:md|html)$/i;

function partesDoIndice(indice) {
  const pasta = path.dirname(indice);
  const arquivos = [...readFileSync(indice, "utf8").matchAll(LINK_PARTE)].map((m) =>
    path.join(pasta, decodeURIComponent(m[1])),
  );
  if (arquivos.length === 0) throw new Error(`índice sem partes: ${indice}`);
  const faltando = arquivos.filter((a) => !existsSync(a));
  if (faltando.length > 0) throw new Error(`parte não encontrada: ${faltando.join(", ")}`);
  return arquivos;
}

/**
 * @param {string} caminho arquivo .html/.md/.pdf, índice "… - índice.md" ou pasta do export
 * @returns {{nome: string, arquivos: string[]}} nome do caderno (sem sanitizar) e os
 *   arquivos a extrair, na ordem
 */
export function arquivosDaEntrada(caminho) {
  if (statSync(caminho, { throwIfNoEntry: false })?.isDirectory()) {
    const nomes = readdirSync(caminho);
    const indices = nomes.filter((n) => INDICE.test(n));
    const cadernos = nomes.filter((n) => CADERNO.test(n));
    const arquivos =
      indices.length === 1 ? partesDoIndice(path.join(caminho, indices[0]))
        : cadernos.length === 1 ? [path.join(caminho, cadernos[0])]
          : null;
    if (!arquivos) {
      throw new Error(`pasta sem caderno único: ${caminho} (esperava um "… - índice.md" ou um só .md/.html)`);
    }
    return { nome: path.basename(path.resolve(caminho)), arquivos };
  }
  if (INDICE.test(caminho)) return { nome: path.basename(caminho).replace(INDICE, ""), arquivos: partesDoIndice(caminho) };
  return { nome: path.basename(caminho, path.extname(caminho)), arquivos: [caminho] };
}
