export function inventaire(page) {
  return page.evaluate(async () => {
    const lignes = await window.studio.projets.instantane();
    const contenu = [];
    for (const [type, cle, valeur] of lignes) {
      if (type === 'pkgs') contenu.push([cle, JSON.parse(valeur).html]);
      if (type !== 'media') continue;
      const reponse = await fetch('/media/' + valeur.id);
      if (!reponse.ok) throw new Error('Original introuvable ' + cle);
      const donnees = await reponse.arrayBuffer();
      if (donnees.byteLength !== valeur.taille) throw new Error('Original tronqué ' + cle);
      const sha = new Uint8Array(await crypto.subtle.digest('SHA-256', donnees)).toHex();
      let duree;
      if (cle.includes(':video:')) {
        const video = document.createElement('video');
        video.src = '/media/' + valeur.id;
        await new Promise((ok, non) => {
          video.onloadedmetadata = ok;
          video.onerror = () => non(new Error(cle));
        });
        duree = Math.round(video.duration * 1000);
      }
      contenu.push([cle, sha, duree ?? null]);
    }
    return contenu.sort(([a], [b]) => a.localeCompare(b));
  });
}
