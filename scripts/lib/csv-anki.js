// Formato de importação do Anki: TSV com campos entre aspas, HTML permitido.
export const CABECALHO_ANKI =
  "#separator:Tab\n#html:true\n#notetype:Card Certo/Errado\n#deck column:5\n#tags column:6\n" +
  "#columns:Pergunta\tResposta\tExplicação\tLink Tec Concursos\tBaralho\tEtiquetas\n";

export function campoAnki(texto) {
  const limpo = String(texto).replace(/"/g, '""').replace(/\t/g, " ").replace(/\r?\n/g, "<br>");
  return `"${limpo}"`;
}

export const linhaAnki = (campos) => campos.map(campoAnki).join("\t");

// Leitor de ida e volta: campo entre aspas termina em `"` seguido de TAB ou fim de linha.
export function lerTxtAnki(txt) {
  const linhas = [];
  for (const linha of txt.split(/\r?\n/)) {
    if (linha === "" || linha.startsWith("#")) continue;
    const campos = [];
    let i = 0;
    for (;;) {
      if (linha[i] !== '"') {
        const fim = linha.indexOf("\t", i);
        campos.push(linha.slice(i, fim === -1 ? undefined : fim));
        if (fim === -1) break;
        i = fim + 1;
        continue;
      }
      let valor = "";
      i++;
      for (;;) {
        if (i >= linha.length) break;
        if (linha[i] === '"' && linha[i + 1] === '"') {
          valor += '"';
          i += 2;
        } else if (linha[i] === '"') {
          i++;
          break;
        } else valor += linha[i++];
      }
      campos.push(valor);
      if (i >= linha.length) break;
      i++; // TAB
    }
    linhas.push(campos);
  }
  return linhas;
}
