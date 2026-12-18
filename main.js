import { afficher, copier } from './telechargement.js?v=4';

if (navigator.platform.startsWith('Win')) {
  document.querySelector('input[value="windows"]').checked = true;
}

copier();

// pageshow couvre aussi le retour depuis le cache de navigation.
window.addEventListener('pageshow', async () => {
  document.querySelector('#etat').textContent = 'Recherche de la dernière version…';
  let publication;
  try {
    const reponse = await fetch('https://api.github.com/repos/navidemad/clipclap/releases/latest', {
      cache: 'no-cache',
      credentials: 'omit',
      signal: AbortSignal.timeout(8000),
    });
    if (reponse.ok) publication = await reponse.json();
  } catch {
    // Le lien GitHub fonctionne aussi sans JavaScript ou lorsque l’API limite les requêtes.
  }
  afficher(publication);
});
