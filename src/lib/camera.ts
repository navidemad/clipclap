export const cameras = ['Dynamique', 'Cinéma', 'Stable'] as const;
export type Camera = (typeof cameras)[number];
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
