import { textoPlano } from "./cards-existentes.js";

export const URL_PADRAO = "http://localhost:8765";

// Id exato no campo do link (não casa prefixo: 197558 ≠ 1975582). Aspas porque o nome do campo tem espaços.
export const consultaJaNoAnki = (id) => `"Link Tec Concursos:re:(^|[^0-9])${id}([^0-9]|$)"`;

export const contarNotas = (resultado) => (Array.isArray(resultado) ? resultado.length : 0);

// Resultado do notesInfo → cards em texto. Nota de outro tipo: usa o 1º e o 2º campos.
export function cardsDasNotas(notas) {
  return notas.map((nota) => {
    const campos = nota.fields ?? {};
    const porOrdem = Object.values(campos).sort((a, b) => a.order - b.order);
    const valor = (nome, ordem) => textoPlano(campos[nome]?.value ?? porOrdem[ordem]?.value ?? "");
    return {
      origem: "anki",
      pergunta: valor("Pergunta", 0),
      resposta: valor("Resposta", 1),
      explicacao: valor("Explicação", Infinity),
    };
  });
}

export async function invocar(action, params = {}, url = URL_PADRAO) {
  let resposta;
  try {
    const http = await fetch(url, {
      method: "POST",
      body: JSON.stringify({ action, version: 6, params }),
    });
    resposta = await http.json();
  } catch {
    throw new Error("Anki fechado");
  }
  if (resposta.error) throw new Error(`AnkiConnect (${action}): ${resposta.error}`);
  return resposta.result;
}
