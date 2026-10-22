import { test } from "node:test";
import assert from "node:assert/strict";
import { campoAnki, linhaAnki, CABECALHO_ANKI, lerTxtAnki } from "../scripts/lib/csv-anki.js";

test("campo com aspas, TAB e quebra", () => assert.equal(campoAnki('a "b"\tc\nd'), '"a ""b"" c<br>d"'));
test("cabeçalho exato", () => assert.equal(CABECALHO_ANKI, "#separator:Tab\n#html:true\n#notetype:Card Certo/Errado\n#deck column:5\n#tags column:6\n#columns:Pergunta\tResposta\tExplicação\tLink Tec Concursos\tBaralho\tEtiquetas\n"));
test("ida e volta", () => assert.deepEqual(lerTxtAnki(CABECALHO_ANKI + linhaAnki(["x \"y\"", "Certo", "<b>z</b> & w", "", "TI", ""]) + "\n"), [["x \"y\"", "Certo", "<b>z</b> & w", "", "TI", ""]]));
