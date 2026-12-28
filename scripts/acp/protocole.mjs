export function demande(q) {
  // Un ancien hôte ignore les champs supplémentaires de « codex » et lancerait une image.
  // Un destinataire distinct le fait échouer avant tout envoi.
  if (!['grok', 'claude', 'claude-brouillon', 'codex', 'codex-text', 'codex-write'].includes(q?.agent)) throw new Error('Agent inconnu');
  const agent = q.agent === 'claude-brouillon' ? 'claude' : q.agent === 'grok' || q.agent === 'claude' ? q.agent : 'codex';
  const writing = q.writing;
  if (writing !== undefined || q.agent.endsWith('-write')) {
    if (!writing || typeof writing !== 'object' || Array.isArray(writing) || q.agent === 'codex' || agent === 'grok')
      throw new Error('Choix invalide');
    for (const [k, v] of Object.entries(writing)) {
      if (!['model', 'effort', 'target'].includes(k) || typeof v !== 'string' || v.length > 160) throw new Error('Choix invalide');
    }
  }
  const modeTexte = q.agent !== 'codex' && agent !== 'grok';
  if (modeTexte && (q.collect !== undefined || q.id !== undefined)) throw new Error('Demande inconnue');
  if (!modeTexte && (q.collect !== undefined || q.id !== undefined)) {
    const id = q.collect ?? q.id;
    if (typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) throw new Error('Demande inconnue');
    if (q.collect !== undefined) return { agent, collect: id };
  }
  if (q.check === true) return { agent, check: true, ...(writing && { writing }) };
  if (typeof q.text !== 'string' || !q.text.trim() || !Array.isArray(q.images)) throw new Error('Demande invalide');
  if (
    agent === 'grok' &&
    (!Number.isInteger(q.duration) || q.duration < 1 || q.duration > 15 || !q.id || !q.images.length || q.images.length > 15)
  )
    throw new Error('Scène invalide');
  const images = q.images.map((dataUrl) => {
    if (typeof dataUrl !== 'string') throw new Error('Image manquante');
    const mimeType = /^data:(image\/(?:png|jpeg|webp));base64,/.exec(dataUrl)?.[1];
    if (!mimeType) throw new Error('Format d’image non pris en charge');
    const data = dataUrl.slice(dataUrl.indexOf(',') + 1);
    if (!/^[a-zA-Z0-9+/]+=*$/.test(data)) throw new Error('Image invalide');
    return { type: 'image', mimeType, data };
  });
  return { agent, modeTexte, writing, text: q.text, images, id: q.id, ...(agent === 'grok' && { duration: q.duration }) };
}

// Lecture d’une source TikTok : un lien, le rang de la version vidéo à essayer, ou le texte seul (analyse du Radar).
export function demandeTikTok(q) {
  const essai = q.essai ?? 0;
  const texte = q.texte ?? false;
  if (Object.keys(q).some((k) => !['agent', 'url', 'essai', 'texte'].includes(k))) throw new Error('Demande inconnue');
  if (
    typeof q.url !== 'string' ||
    q.url.length > 2048 ||
    !Number.isInteger(essai) ||
    essai < 0 ||
    essai > 50 ||
    typeof texte !== 'boolean' ||
    (texte && essai)
  )
    throw new Error('Demande invalide');
  return texte ? { url: q.url, essai, texte } : { url: q.url, essai };
}

export function trame(message) {
  const corps = Buffer.from(JSON.stringify(message));
  const taille = Buffer.alloc(4);
  taille.writeUInt32LE(corps.length);
  return Buffer.concat([taille, corps]);
}

// Un port correspond à une seule demande. Les lectures du tube peuvent couper le préfixe ou un caractère UTF-8.
export function lire(entree) {
  return new Promise((ok, non) => {
    const morceaux = [];
    let n = 0,
      taille;
    const fin = (e) => {
      entree.off('data', suite);
      non(e);
    };
    function suite(b) {
      morceaux.push(b);
      n += b.length;
      if (taille == null && n >= 4) taille = 4 + Buffer.concat(morceaux, 4).readUInt32LE();
      if (taille == null) return;
      if (taille > 48 * 1024 * 1024 || n > taille) return fin(new Error('Taille incorrecte'));
      if (n === taille) {
        entree.off('data', suite);
        try {
          ok(JSON.parse(Buffer.concat(morceaux).toString('utf8', 4)));
        } catch (e) {
          non(e);
        }
      }
    }
    entree.on('data', suite);
    entree.once('error', fin);
    entree.once('end', () => fin(new Error('Message incomplet')));
  });
}

// L’agent accumule la réponse. Transmettre uniquement le suffixe inédit, au plus quatre fois
// par seconde. Si le tube est occupé, le prochain envoi rattrapera le retard.
export function diffusion(envoyer) {
  let position = 0;
  let prochain = 0;
  let ecriture;
  let erreur;
  async function publier(texte) {
    while (position < texte.length) {
      // Chrome limite chaque message à 1 Mo, échappement JSON compris.
      const part = texte.slice(position, position + 160000);
      await envoyer({ part });
      position += part.length;
    }
  }
  return {
    apercu(texte) {
      if (ecriture || erreur || Date.now() < prochain) return;
      prochain = Date.now() + 250;
      ecriture = publier(texte)
        .catch((e) => {
          erreur = e;
        })
        .finally(() => {
          ecriture = undefined;
        });
    },
    async terminer(texte) {
      await ecriture;
      if (erreur) throw erreur;
      await publier(texte);
    },
  };
}

// L’outil image de Codex n’a pas de réglage de taille : seul le texte qu’il reçoit fixe le format. Le scénario ne cite
// le 9:16 qu’en dernière phrase d’une longue description, et des images sortaient en 2:3.
const consigneImage =
  'Utilise exclusivement l’outil natif image_gen de Codex pour générer exactement une image avec les références jointes si présentes. Aucun autre outil, aucun script, aucune commande, aucun accès disque ou web, aucun appel d’API externe. Ne lance aucune seconde génération. Si l’outil est indisponible, signale-le. ' +
  'Commence le texte transmis à l’outil par cette phrase : « Image verticale au format 9:16, bien plus haute que large, jamais en 2:3. » ' +
  'Garde ce format même si les images jointes en ont un autre. ' +
  'Le texte suivant décrit uniquement le rendu visuel.\n';
export const demandeImage = (description) => consigneImage + description;
