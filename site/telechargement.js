const depot = 'https://github.com/navidemad/studio-tiktok/releases';
const systemes = [
  ['Mac Apple Silicon', 'mac-arm64.dmg'],
  ['Mac Intel', 'mac-x64.dmg'],
  ['Windows 64 bits', 'windows-x64.exe'],
];

function installateurs(publication) {
  const tag = publication?.tag_name;
  const version = /^coquille-v(\d+\.\d+\.\d+)$/.exec(tag)?.[1];
  if (!version || publication.draft || publication.prerelease || !Array.isArray(publication.assets)) return;
  const fichiers = [];
  for (const [nom, suffixe] of systemes) {
    const fichier = `Studio-local-${version}-${suffixe}`;
    const url = `${depot}/download/${tag}/${fichier}`;
    const asset = publication.assets.find((a) => a?.name === fichier && a.browser_download_url === url);
    if (asset?.state !== 'uploaded' || !Number.isSafeInteger(asset.size) || asset.size <= 0) continue;
    fichiers.push({ nom, url, suffixe, type: suffixe.endsWith('.dmg') ? 'mac' : 'windows', taille: Math.round(asset.size / 1e6) });
  }
  if (fichiers.length) return { version, tag, fichiers };
}

export function afficher(publication) {
  const liste = document.querySelector('main ul');
  const lien = document.querySelector('#version');
  const resultat = installateurs(publication);
  liste.replaceChildren();
  const aide = document.querySelector('details');
  aide.hidden = !resultat?.fichiers.some((f) => f.type === 'mac');
  const guide = `https://github.com/navidemad/studio-tiktok/blob/${resultat?.tag ?? 'main'}/SETUP.md`;
  document.querySelector('#guide').href = guide + '#installer-lapplication';
  document.querySelector('#licences').href = guide + '#ffmpeg-et-ses-licences';
  lien.hidden = !resultat;
  document.querySelector('#secours').hidden = !!resultat;
  document.querySelector('#etat').textContent = resultat ? '' : 'Les liens directs sont indisponibles. Télécharge le Studio sur GitHub.';
  if (!resultat) return;

  const disponible = (suffixe) => resultat.fichiers.some((f) => f.suffixe === suffixe);
  document.querySelector('#puce').textContent = disponible('mac-arm64.dmg')
    ? 'Pour une puce Apple (M1 ou plus récente), choisis Mac Apple Silicon.'
    : 'Cette version ne propose aucun fichier pour les Mac Apple Silicon.';
  document.querySelector('#intel').textContent = disponible('mac-x64.dmg')
    ? 'Pour un processeur Intel, choisis Mac Intel.'
    : 'Cette version ne propose aucun fichier pour les Mac Intel.';
  lien.href = `${depot}/tag/${resultat.tag}`;
  lien.querySelector('span').textContent = resultat.version;
  for (const { nom, url, type, taille } of resultat.fichiers) {
    const ligne = document.querySelector('template').content.cloneNode(true);
    ligne.querySelector('a').href = url;
    ligne.querySelector('.systeme use').setAttribute('href', '#' + type);
    ligne.querySelector('strong').textContent = nom;
    ligne.querySelector('small').textContent = `${type === 'mac' ? 'DMG' : 'EXE'} · ${taille} Mo`;
    liste.append(ligne);
  }
}
