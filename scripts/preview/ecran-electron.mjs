// Lancé par Electron (voir ecran.mjs) : seul un vrai cadre donne la hauteur de la barre de titre et des menus.
import { writeSync } from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { occuperEcran } from '../../desktop/src/ecran.ts';

if (process.platform === 'darwin') app.setActivationPolicy('accessory');
void app.whenReady().then(() => {
  const w = new BrowserWindow({ show: false, focusable: false, minWidth: 1180, minHeight: 700 });
  occuperEcran(w);
  const [width, height] = w.getContentSize();
  writeSync(1, `ecran=${JSON.stringify({ width, height })}\n`);
  app.exit();
});
