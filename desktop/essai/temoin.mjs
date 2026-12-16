import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { profilTemoin } from '../../test/electron/profil.mjs';

const port = process.argv[4];
const navigateur = await chromium.connectOverCDP('http://127.0.0.1:' + readFileSync(port, 'utf8').split(/\r?\n/)[0]);
try {
  const page = navigateur.contexts()[0].pages()[0];
  await page.getByRole('heading', { name: 'Profil témoin' }).waitFor();
  const html = readFileSync(join(import.meta.dirname, '../../test/fixtures/conforme.md'), 'utf8');
  await profilTemoin(page, html);
} finally {
  await navigateur.close();
}
