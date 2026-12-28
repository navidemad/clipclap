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
  for (const suffixe of ['studio', 'clipclap']) assert.ok(suffixes.includes(suffixe));
} else {
  for (const type of ['Film', 'Sauvegarde']) {
    const commande = execFileSync('reg', ['query', 'HKCU\\Software\\Classes\\ClipClap.' + type + '\\shell\\open\\command', '/ve'], {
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
  await boite.getByText('Restaurer une copie', { exact: true }).click();
  // Le film restauré est ouvert. Lire le bandeau : sur le petit écran du poste Windows, la barre latérale n’a pas la place d’un film.
  await page.locator('h1').filter({ hasText: 'La clé oubliée' }).waitFor({ state: 'attached' });
  await boite.waitFor({ state: 'hidden' });
  // L’import écrit son journal en différé. Attendre cette écriture pour isoler l’effet du fichier refusé.
  await page.evaluate(async () => {
    const projets = window.studio.projets;
    const [film] = await projets.cles('pkgs');
    if (!film) throw new Error('Film importé introuvable');
    const limite = Date.now() + 10000;
    while (Date.now() < limite) {
      const journal = await projets.lire('state', '__activity');
      if (journal && JSON.parse(journal).some((entree) => entree.filmId === film)) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('Journal du film importé introuvable');
  });
  const avant = await page.evaluate(() => window.studio.projets.instantane());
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
  console.log('✔ Associations installées, restauration à froid, refus à chaud dans la même fenêtre');
} finally {
  await navigateur.close();
}
