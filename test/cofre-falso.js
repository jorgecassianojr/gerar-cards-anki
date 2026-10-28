// Config do Obsidian com um cofre falso (subpasta TI) dentro de `dir`: os testes que rodam o
// extrair não dependem do cofre real, e o extrair para sem cofre.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

export function envComCofre(dir, extra = {}) {
  const config = path.join(dir, "config");
  mkdirSync(path.join(dir, "cofre", "TI"), { recursive: true });
  mkdirSync(config, { recursive: true });
  writeFileSync(path.join(config, "obsidian.json"), JSON.stringify({ cofre: path.join(dir, "cofre"), pastas: {} }));
  return { ...process.env, ANKI_CONFIG_DIR: config, ...extra };
}
