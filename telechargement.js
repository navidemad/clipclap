const depot = 'https://github.com/navidemad/clipclap/releases';
const systemes = [
  ['Mac Apple Silicon', 'mac-arm64.dmg'],
  ['Windows 64 bits', 'windows-x64.exe'],
];

function installateurs(publication) {
  const tag = publication?.tag_name;
  const version = /^coquille-v(\d+\.\d+\.\d+)$/.exec(tag)?.[1];
  if (!version || publication.draft || publication.prerelease || !Array.isArray(publication.assets)) return;
  const fichiers = [];
  for (const [nom, suffixe] of systemes) {
    // Les versions publiées avant ClipClap portent encore le nom « Studio local ».
    const fichier = [`ClipClap-${version}-${suffixe}`, `Studio-local-${version}-${suffixe}`].find((nom) =>
      publication.assets.some((a) => a?.name === nom),
    );
    const url = `${depot}/download/${tag}/${fichier}`;
    const asset = publication.assets.find((a) => a?.name === fichier && a.browser_download_url === url);
    if (asset?.state !== 'uploaded' || !Number.isSafeInteger(asset.size) || asset.size <= 0) continue;
    fichiers.push({ nom, url, type: suffixe.endsWith('.dmg') ? 'mac' : 'windows', taille: Math.round(asset.size / 1e6) });
  }
  if (fichiers.length) return { version, tag, fichiers };
}

export function afficher(publication) {
  const liste = document.querySelector('main ul');
  const lien = document.querySelector('#version');
  const resultat = installateurs(publication);
  liste.replaceChildren();
  const guide = `https://github.com/navidemad/clipclap/blob/${resultat?.tag ?? 'main'}/SETUP.md`;
  document.querySelector('#licences').href = guide + '#ffmpeg-et-ses-licences';
  lien.hidden = !resultat;
  document.querySelector('#secours').hidden = !!resultat;
  document.querySelector('#etat').textContent = resultat ? '' : 'Les liens directs sont indisponibles. Télécharge ClipClap sur GitHub.';
  if (!resultat) return;

  lien.href = `${depot}/tag/${resultat.tag}`;
  lien.querySelector('span').textContent = resultat.version;
  for (const { nom, url, type, taille } of resultat.fichiers) {
    const ligne = document.querySelector('template').content.cloneNode(true);
    const telecharger = ligne.querySelector('a');
    telecharger.href = url;
    telecharger.addEventListener('click', () => {
      document.querySelector(`input[value="${type}"]`).checked = true;
    });
    ligne.querySelector('.systeme use').setAttribute('href', '#' + type);
    ligne.querySelector('strong').textContent = nom;
    ligne.querySelector('small').textContent = `${type === 'mac' ? 'M1+ · DMG' : 'x64 · EXE'} · ${taille} Mo`;
    liste.append(ligne);
  }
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
