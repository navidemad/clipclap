// Pilotage de la seule instance d'essai sur profil jetable. Aucun pilote livré dans l'application.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [app, profil, port] = process.argv.slice(2);
const mac = process.platform === 'darwin';
if (mac) {
  const types = JSON.parse(
    execFileSync('/usr/bin/plutil', ['-extract', 'CFBundleDocumentTypes', 'json', '-o', '-', join(app, 'Contents', 'Info.plist')], {
      encoding: 'utf8',
    }),
  );
  const suffixes = types.flatMap((type) => type.CFBundleTypeExtensions);
  for (const suffixe of ['studio', 'studio-local']) assert.ok(suffixes.includes(suffixe));
} else {
  for (const type of ['Film', 'Sauvegarde']) {
    const commande = execFileSync('reg', ['query', 'HKCU\\Software\\Classes\\StudioLocal.' + type + '\\shell\\open\\command', '/ve'], {
      encoding: 'utf8',
    });
    assert.ok(commande.toLowerCase().includes(('"' + app + '" "%1"').toLowerCase()), commande);
  }
}
const navigateur = await chromium.connectOverCDP('http://127.0.0.1:' + readFileSync(port, 'utf8').split(/\r?\n/)[0]);
try {
  const contexte = navigateur.contexts()[0];
  const page = contexte.pages().find((p) => p.url().startsWith('studio://app/studio.html'));
  assert.ok(
    page,
    contexte
      .pages()
      .map((p) => p.url())
      .join(','),
  );
  const boite = page.locator('dialog[open]');
  await boite.getByText('Restaurer une copie', { exact: true }).waitFor();
  const avant = await page.evaluate(() => window.studio.projets.instantane());
  const recu = await page.evaluate(async () => {
    const p = window.studio.projets;
    const photo = await p.lire('media', 'f-101:prise');
    return [
      await p.cles('pkgs'),
      JSON.parse(await p.lire('state', 'f-101')).jobs['img:1'].request.id,
      JSON.parse(await p.lire('state', 'draft:ancien')).transcript,
      await (await fetch('/media/' + photo.id)).text(),
      (await window.studio.stockage.lire('settings')).settings.folder,
    ];
  });
  assert.deepEqual(recu, [['f-100', 'f-101'], 'à retrouver', 'Bonjour', 'avant', 'Travail']);
  assert.equal(await page.locator('nav [data-project]').count(), 3);
  console.log('✔ Migration après installation, homonymes, brouillon, prise, tentative incertaine et réglages');
  await page.keyboard.press('Escape');
  const fichier = join(profil, 'Fausse sauvegarde.studio');
  writeFileSync(fichier, '<script>window.pirate = true</script>');
  // Sans -g, Launch Services active même une application dont toutes les fenêtres sont masquées.
  if (mac) execFileSync('/usr/bin/open', ['-g', '-a', app, fichier, '--args', '--user-data-dir=' + profil]);
  else execFileSync(app, ['--user-data-dir=' + profil, fichier], { timeout: 20000, stdio: 'ignore' });
  await boite.getByText(/Lecture impossible/).waitFor();
  assert.equal(await page.evaluate(() => window.pirate), undefined);
  assert.deepEqual(await page.evaluate(() => window.studio.projets.instantane()), avant);
  assert.equal(contexte.pages().filter((p) => p.url().startsWith('studio://app/studio.html')).length, 1);
  await page.keyboard.press('Escape');
  console.log('✔ Associations installées, aperçu à froid, refus à chaud dans la même fenêtre');
} finally {
  await navigateur.close();
}
