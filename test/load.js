/* Accès aux fichiers du dépôt et au lecteur de package (src/lib/parse.ts) pour les tests */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as parse from '../src/lib/parse';

// Vitest tourne à la racine du dépôt (sous happy-dom, import.meta.url n'est pas une URL file:)
export const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');
export const fixture = (name) => read(`test/fixtures/${name}.md`);
export { parse };
