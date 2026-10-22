export const URL_PADRAO = "http://localhost:8765";

export const consultaJaNoAnki = (id) => `Link Tec Concursos:*questoes/${id}*`;

export const contarNotas = (resultado) => (Array.isArray(resultado) ? resultado.length : 0);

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
