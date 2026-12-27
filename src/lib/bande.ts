/** Où arrive une bande d’images après un clic sur « Suivantes » : presque un écran, pour garder un repère de la vue d’avant. */
export function avancee(place: number, visible: number, sens: -1 | 1) {
  return Math.max(0, place + sens * visible * 0.85);
}

type Molette = Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode' | 'ctrlKey'>;
type Bande = Pick<HTMLElement, 'scrollLeft' | 'clientWidth' | 'scrollWidth'>;
/** Ce que la molette verticale déplace dans la bande. Zéro rend la main à la page : bout atteint, geste horizontal ou zoom. */
export function deplacementMolette(e: Molette, bande: Bande) {
  if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return 0;
  const reste = e.deltaY < 0 ? bande.scrollLeft : bande.scrollWidth - bande.clientWidth - bande.scrollLeft;
  if (reste <= 1) return 0;
  // Certaines souris comptent en lignes (1) ou en pages (2), pas en pixels.
  return e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? bande.clientWidth : 1);
}
