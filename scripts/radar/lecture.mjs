// Ce lecteur ne possède que le lien temporaire d'un jeu de mesures filtré.
// Ne jamais inclure l'URL dans un diagnostic, même en cas d'erreur réseau.
const champs = ['auteur', 'video', 'publication', 'releve', 'vues', 'likes', 'commentaires', 'partages', 'favoris'];
const entier = (n) => Number.isSafeInteger(n) && n >= 0;
const date = (s) => typeof s === 'string' && Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;

function valide(ligne) {
  return (
    ligne &&
    Object.keys(ligne).length === champs.length &&
    typeof ligne.auteur === 'string' &&
    /^[a-z0-9._]{1,24}$/.test(ligne.auteur) &&
    typeof ligne.video === 'string' &&
    /^\d{15,22}$/.test(ligne.video) &&
    date(ligne.publication) &&
    date(ligne.releve) &&
    ligne.publication <= ligne.releve &&
    champs.slice(4).every((k) => entier(ligne[k]))
  );
}

export function mesures(lignes) {
  if (!Array.isArray(lignes) || lignes.length > 588) throw new Error('Volume inattendu');
  const uniques = new Map();
  for (const ligne of lignes) {
    if (!valide(ligne)) throw new Error('Mesure invalide');
    const cle = [ligne.video, ligne.releve].join('/');
    const avant = uniques.get(cle);
    if (avant && champs.some((k) => avant[k] !== ligne[k])) throw new Error('Mesures contradictoires');
    uniques.set(cle, ligne);
  }
  return [...uniques.values()].sort((a, b) => a.releve.localeCompare(b.releve) || a.video.localeCompare(b.video));
}

export async function lireRadar(lien, requete = fetch) {
  if (typeof lien !== 'string' || !/^https:\/\/api\.apify\.com\/v2\/datasets\/[a-zA-Z0-9]+\/items\?signature=[a-zA-Z0-9._%~-]+$/.test(lien))
    throw new Error('Lien de lecture attendu');
  let lignes;
  try {
    const reponse = await requete(lien, { redirect: 'error', signal: AbortSignal.timeout(20000) });
    if (!reponse.ok) throw new Error();
    lignes = await reponse.json();
  } catch {
    throw new Error('Lecture impossible. Vérifie la connexion et la validité du lien.');
  }
  return mesures(lignes);
}

// Les relevés du collecteur restent locaux. Seuls ces champs vont dans le jeu partagé.
export function aAjouter(existantes, collectees, auteurs) {
  const connues = mesures(existantes);
  const aPublier = mesures(
    collectees.map((x) => ({
      auteur: x.author,
      video: x.id,
      publication: x.published,
      releve: x.observed,
      vues: x.playCount,
      likes: x.diggCount,
      commentaires: x.commentCount,
      partages: x.shareCount,
      favoris: x.collectCount,
    })),
  );
  if (connues.length !== existantes.length) throw new Error('Doublons dans le jeu distant');
  const index = new Map(connues.map((x) => [`${x.video}/${x.releve}`, x]));
  const nouvelles = [];
  for (const x of aPublier) {
    const avant = index.get(`${x.video}/${x.releve}`);
    if (avant) mesures([avant, x]);
    else nouvelles.push(x);
  }
  if (auteurs.length !== 4 || new Set(auteurs).size !== 4 || mesures([...connues, ...nouvelles]).some((x) => !auteurs.includes(x.auteur)))
    throw new Error('Périmètre inattendu');
  return nouvelles;
}
