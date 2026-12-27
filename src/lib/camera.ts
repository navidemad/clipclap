export const cameras = ['Dynamique', 'Cinéma', 'Stable'] as const;
export type Camera = (typeof cameras)[number];
/** Trois instants d’un même plan, pour l’écran seulement. Chaque cadre est une transformation CSS de la même image. */
export const exemplesCamera: Record<Camera, { effet: string; cadres: [string, string, string] }> = {
  Dynamique: {
    effet: 'Un mouvement vif souligne chaque retournement.',
    cadres: ['scale(1.05)', 'translate(-14%, 12%) scale(1.7) rotate(-7deg)', 'translate(4%, 34%) scale(2.5) rotate(4deg)'],
  },
  Cinéma: {
    effet: 'La caméra se rapproche lentement aux moments décisifs.',
    cadres: ['scale(1.05)', 'translateY(8%) scale(1.35)', 'translateY(18%) scale(1.75)'],
  },
  Stable: {
    effet: 'Le cadre reste posé pour laisser jouer les personnages.',
    cadres: ['scale(1.05)', 'scale(1.05)', 'scale(1.05)'],
  },
};
export function lireCamera(meta: string[]) {
  const valeur = meta
    .find((t) => /^Caméra\s*:/i.test(t))
    ?.split(':')
    .slice(1)
    .join(':')
    .trim()
    .toLowerCase();
  return cameras.find((c) => c.toLowerCase() === valeur);
}
// La préférence du brouillon reste fiable si ChatGPT oublie ou change l’en-tête.
export function inscrireCamera(html: string, camera?: Camera) {
  if (!camera) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const titre = doc.querySelector('h1') ?? doc.querySelector('h2');
  if (!titre) return html;
  for (let ligne = titre.nextElementSibling; ligne?.tagName === 'P'; ) {
    const suivant = ligne.nextElementSibling;
    if (/^Caméra\s*:/i.test(ligne.textContent.trim())) ligne.remove();
    ligne = suivant;
  }
  const champ = doc.createElement('p');
  champ.textContent = 'Caméra : ' + camera;
  titre.after(champ);
  return doc.body.innerHTML;
}
