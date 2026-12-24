import { type BrowserWindow, screen } from 'electron';

/**
 * Donne à une fenêtre la place qu'elle aurait agrandie, sans l'afficher : maximize() montre une fenêtre cachée.
 * Une fenêtre agrandie sous Windows pousse ses bordures hors de l'écran : son contenu en occupe toute la largeur.
 */
export function occuperEcran(w: BrowserWindow) {
  const zone = screen.getPrimaryDisplay().workArea;
  const bord = Math.round((w.getBounds().width - w.getContentBounds().width) / 2);
  w.setBounds({ x: zone.x - bord, y: zone.y - bord, width: zone.width + 2 * bord, height: zone.height + 2 * bord });
}
