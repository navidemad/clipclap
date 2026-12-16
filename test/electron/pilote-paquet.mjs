// Uniquement dans les paquets d'essai avec agents synthétiques. Aucun canal de commande dans le paquet distribué.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, BrowserWindow } from 'electron';
import '../../desktop/src/main.ts';

const profil = app.getPath('userData');
// Une ouverture depuis le Finder peut activer l’application sans donner le focus à une fenêtre.
if (process.platform === 'darwin') app.once('did-become-active', () => writeFileSync(join(profil, 'activation'), String(process.pid)));
const sortie = join(profil, 'sortie');
mkdirSync(sortie, { recursive: true });
app.setPath('downloads', sortie);
const panne = setInterval(() => {
  if (!existsSync(join(profil, 'couper'))) return;
  clearInterval(panne);
  const moteur = app.getAppMetrics().find((p) => p.name === 'Studio local · Moteur' && p.type === 'Utility');
  if (!moteur) {
    writeFileSync(join(profil, 'diagnostic'), JSON.stringify(app.getAppMetrics().map((p) => [p.name, p.type])));
    return;
  }
  const page = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL() === 'studio://app/studio.html');
  if (!page) return;
  writeFileSync(join(profil, 'panne'), String(moteur.pid));
  page.destroy();
  process.kill(moteur.pid, 'SIGKILL');
  setTimeout(() => app.emit('second-instance', {}, [], process.cwd(), {}), 1200);
}, 100);
