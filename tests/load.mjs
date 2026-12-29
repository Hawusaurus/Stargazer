// Loads the page's scripts into Node so the sky maths can be tested without a browser.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
globalThis.window = globalThis;
export const load = (...files) => {
  for (const f of files) vm.runInThisContext(readFileSync(fileURLToPath(new URL(`../js/${f}`, import.meta.url)), 'utf8'), { filename: f });
  return globalThis.SG;
};
