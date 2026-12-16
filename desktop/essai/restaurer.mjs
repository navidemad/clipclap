import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { inventaire } from './inventaire.mjs';

const [profil, port] = process.argv.slice(3);
const navigateur = await chromium.connectOverCDP('http://127.0.0.1:' + readFileSync(port, 'utf8').split(/\r?\n/)[0]);
try {
  const contexte = navigateur.contexts()[0];
  const page = contexte.pages()[0] ?? (await contexte.waitForEvent('page'));
  await page.getByRole('button', { name: 'Restaurer tout le studio' }).click();
  await page.getByText(/Studio restauré ✓/).waitFor();
  const attendu = JSON.parse(readFileSync(join(profil, '../profil/attendu'), 'utf8'));
  const obtenu = await inventaire(page);
  // Le film restauré au lancement, le film produit et ses dix médias.
  assert.equal(attendu.filter((ligne) => ligne.length === 2).length, 2);
  assert.equal(attendu.filter((ligne) => ligne.length === 3).length, 10);
  assert.deepEqual(obtenu, attendu);
  const durees = obtenu.filter((l) => l[0].includes(':video:')).map((l) => l[2]);
  assert.equal(durees.length, 3);
  assert.ok(durees.every((ms) => Math.round(ms / 1000) === 2));
  console.log('✔ Restauration dans un profil vide, textes, empreintes et durées identiques', obtenu.length, durees);
} finally {
  await navigateur.close();
}
