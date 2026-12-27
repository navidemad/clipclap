import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as patienter } from 'node:timers/promises';
import { app, BrowserWindow, ipcMain } from 'electron';
import { Moteur } from '../../desktop/src/moteur/supervision.ts';

if (process.platform === 'darwin' && process.env.STUDIO_VISIBLE !== '1') app.setActivationPolicy('accessory');

app.on('window-all-closed', () => {});
void app
  .whenReady()
  .then(async () => {
    const ouvrir = async () => {
      const w = new BrowserWindow({
        show: false,
        webPreferences: { preload: join(dossier, 'lecture.cjs'), sandbox: true, contextIsolation: true },
      });
      await w.loadURL('about:blank');
      return w;
    };
    const dossier = process.env.STUDIO_ESSAI_MOTEUR;
    const appels = [],
      copies = new Map();
    const demande = (tache) => ({ id: randomUUID(), projet: 'film-a', tache, revision: 'v1' });
    const attendre = async (f) => {
      const fin = Date.now() + 7000;
      do {
        if (await f()) return;
        await patienter(25);
      } while (Date.now() < fin);
      throw new Error('Délai dépassé ' + JSON.stringify(appels));
    };
    let etape;
    const journal = [];
    const moteur = new Moteur(
      dossier,
      async (t, signal) => {
        const { id, etat } = t;
        appels.push([id, etat]);
        if (etat === 'envoi' && t.tache !== 'absent') copies.set(id, 'prise-' + id);
        if (etape?.id === id && etape.etat === etat) {
          const { fin, debut } = etape;
          etape = undefined;
          debut.resolve(signal);
          await fin.promise;
        }
        return etat === 'preparation' ? 'prêt' : copies.get(id);
      },
      process.env.STUDIO_PROCESSUS,
      (message) => journal.push(message),
    );
    const relire = (t) => moteur.appeler({ type: 'relire', id: t.id });
    ipcMain.handle('essai:relire', (_e, id) => relire({ id }));
    const ajouter = (demande, remplacer) => moteur.appeler({ type: 'ajouter', demande, remplacer });
    const bloquer = async (t, etat) => {
      const debut = Promise.withResolvers(),
        fin = Promise.withResolvers();
      etape = { id: t.id, etat, debut, fin };
      await ajouter(t);
      const signal = await debut.promise;
      return { signal, liberer: () => fin.resolve() };
    };
    const couper = async () => {
      const pid = moteur.pid;
      assert.ok(pid);
      process.kill(pid, 'SIGKILL');
      await attendre(() => moteur.pid && moteur.pid !== pid);
    };
    const verifier = async (t, etat) => {
      await attendre(async () => (await relire(t))?.etat === etat);
      if (etat === 'reussite') assert.equal((await relire(t)).resultat, 'prise-' + t.id);
      assert.equal(appels.filter(([id, e]) => id === t.id && e === 'envoi').length, 1);
    };
    try {
      const a = demande('planche');
      const w = await ouvrir();
      const envoi = await bloquer(a, 'envoi');
      w.destroy();
      assert.equal(BrowserWindow.getAllWindows().length, 0);
      envoi.liberer();
      await verifier(a, 'reussite');
      const autre = await ouvrir();
      assert.equal(await autre.webContents.executeJavaScript(`window.relire('${a.id}').then(t=>t.resultat)`), 'prise-' + a.id);
      autre.destroy();

      // Le fournisseur a répondu. Même sous verrou, on peut lire pendant que seule l'écriture du résultat attend.
      const payee = demande('sous-verrou');
      const reponse = await bloquer(payee, 'envoi');
      const pid = moteur.pid;
      const verrou = new DatabaseSync(join(dossier, 'studio.sqlite'));
      try {
        verrou.exec('BEGIN IMMEDIATE');
        reponse.liberer();
        await attendre(() => journal.some((message) => message.includes('autre programme')));
        assert.equal((await relire(payee)).etat, 'envoi');
        assert.equal(await moteur.projets({ nom: 'active', args: [] }), false);
      } finally {
        verrou.close();
      }
      await verifier(payee, 'reussite');
      assert.equal(moteur.pid, pid);
      assert.deepEqual(
        appels.filter(([id]) => id === payee.id).map(([, etat]) => etat),
        ['preparation', 'envoi'],
      );

      const b = demande('image');
      const preparation = await bloquer(b, 'preparation');
      await couper();
      assert.ok(preparation.signal.aborted);
      preparation.liberer();
      await verifier(b, 'reussite');

      const c = demande('video');
      const enCours = await bloquer(c, 'envoi');
      await couper();
      await verifier(c, 'reussite');
      assert.ok(enCours.signal.aborted);
      enCours.liberer();
      assert.deepEqual(
        appels.filter(([id]) => id === c.id).map(([, e]) => e),
        ['preparation', 'envoi', 'verification'],
      );
      const nombre = appels.length;
      await couper();
      await verifier(c, 'reussite');
      await ajouter(c);
      assert.equal(appels.length, nombre);

      const d = demande('absent');
      await ajouter(d);
      await verifier(d, 'incertaine');
      await assert.rejects(ajouter(demande('absent')), /tentative précédente/);
      copies.set(d.id, 'prise-' + d.id);
      await moteur.appeler({ type: 'recuperer', id: d.id });
      await verifier(d, 'reussite');

      const e = demande('retard');
      const ancien = await bloquer(e, 'envoi');
      const nouveau = { ...demande('retard'), revision: 'v2' };
      await ajouter(nouveau, e.id);
      await verifier(nouveau, 'reussite');
      assert.ok(ancien.signal.aborted);
      ancien.liberer();
      await verifier(e, 'annulation');
      assert.equal((await relire(e)).resultat, null);
      await verifier(nouveau, 'reussite');
      await moteur.fermer();
      assert.equal(moteur.pid, undefined);

      // Un moteur qui tombe au démarrage doit laisser sa vraie erreur : sans elle, la panne reste introuvable.
      const pannes = [];
      const casse = new Moteur(
        dossier,
        async () => undefined,
        join(dossier, 'panne.mjs'),
        (detail) => pannes.push(detail),
      );
      await attendre(() => pannes.length === 4);
      for (const detail of pannes) assert.match(detail, /database is locked/);
      await casse.fermer();
      writeFileSync(join(dossier, 'resultat'), 'ok');
      app.exit(0);
    } catch (e) {
      console.error(e);
      await moteur.fermer().catch(console.error);
      app.exit(1);
    }
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
