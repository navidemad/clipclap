const depot = 'https://github.com/navidemad/clipclap/releases';

function installateur(publication) {
  const tag = publication?.tag_name;
  const version = /^coquille-v(\d+\.\d+\.\d+)$/.exec(tag)?.[1];
  if (!version || publication.draft || publication.prerelease || !Array.isArray(publication.assets)) return;
  for (const prefixe of ['ClipClap', 'Studio-local']) {
    const nom = `${prefixe}-${version}-windows-x64.exe`;
    const url = `${depot}/download/${tag}/${nom}`;
    const fichier = publication.assets.find((a) => a?.name === nom && a.browser_download_url === url);
    if (fichier?.state === 'uploaded' && Number.isSafeInteger(fichier.size) && fichier.size > 0)
      return { version, tag, url, taille: Math.round(fichier.size / 1e6) };
  }
}

export function afficher(publication) {
  const liste = document.querySelector('main ul');
  const lien = document.querySelector('#version');
  const resultat = installateur(publication);
  liste.replaceChildren();
  const guide = `https://github.com/navidemad/clipclap/blob/${resultat?.tag ?? 'main'}/SETUP.md`;
  document.querySelector('#licences').href = guide + '#ffmpeg-et-ses-licences';
  lien.hidden = !resultat;
  document.querySelector('#secours').hidden = !!resultat;
  document.querySelector('#etat').textContent = resultat ? '' : 'Les liens directs sont indisponibles. Télécharge ClipClap sur GitHub.';
  if (!resultat) return;

  lien.href = `${depot}/tag/${resultat.tag}`;
  lien.querySelector('span').textContent = resultat.version;
  const ligne = document.querySelector('template').content.cloneNode(true);
  ligne.querySelector('a').href = resultat.url;
  ligne.querySelector('small').textContent = `x64 · EXE · ${resultat.taille} Mo`;
  liste.append(ligne);
}

// Le bouton n'apparaît qu'avec JavaScript et un presse-papiers ; sinon la commande reste sélectionnable.
export function copier(presse = navigator.clipboard) {
  if (!presse) return;
  const statut = document.querySelector('#copie');
  for (const bouton of document.querySelectorAll('[data-copier]')) {
    bouton.hidden = false;
    bouton.addEventListener('click', async () => {
      try {
        await presse.writeText(document.getElementById(bouton.dataset.copier).textContent);
        bouton.textContent = 'Copiée';
        statut.textContent = 'Commande copiée. Colle-la dans le terminal.';
        setTimeout(() => {
          bouton.textContent = 'Copier';
          statut.textContent = '';
        }, 2500);
      } catch {
        statut.textContent = 'Copie impossible. Sélectionne la commande puis copie-la.';
      }
    });
  }
}
