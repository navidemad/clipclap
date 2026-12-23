// Compteur propre au parcours, conservé entre deux navigations du même onglet.
crypto.randomUUID = () => {
  const id = Number(sessionStorage.numero ?? 0) + 1;
  sessionStorage.numero = String(id);
  return `${id.toString(16).padStart(8, '0')}-aaaa-4000-8000-000000000000`;
};

// Horodater chaque image indépendamment du temps de rendu. Le contrôle qualité lit le vrai WebM.
window.studioDemo.encode = async (canvas, draw, seconds, color) => {
  const file = (bytes) => new File([bytes], 'demo.webm', { type: 'video/webm' });
  if (sessionStorage[color]) return file(Uint8Array.fromBase64(sessionStorage[color]));
  const { Output, WebMOutputFormat, BufferTarget, CanvasSource } = await import('/encodeur.mjs');
  const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: 'vp8', bitrate: 500000 });
  output.addVideoTrack(source);
  await output.start();
  for (let i = 0; i < seconds * 20; i++) {
    draw(i);
    await source.add(i / 20, 1 / 20);
  }
  await output.finalize();
  sessionStorage[color] = new Uint8Array(output.target.buffer).toBase64();
  return file(output.target.buffer);
};

// Le faux pont précède le chargement des modules, comme le preload dans Electron.
window.studio.outils = {
  etat: async () => ({ etat: 'prets' }),
  ecouter: (callback) => {
    window.etatOutils = callback;
  },
};
window.studio.comptes = { connecter: async () => {} };
// Seule la vue de la préparation part de comptes jamais vérifiés.
if (!location.search.includes('premier'))
  void window.studio.stockage.ecrire({ comptes: { verifies: ['claude', 'gpt', 'grok', 'wan', 'magi'] } });
window.studio.bureau = {
  archive: async () => null,
  destination: async () => null,
  ecouter: () => () => {},
};

// Seul le profil éphémère de l’aperçu reçoit ces lignes. Le Studio les relit comme après un redémarrage.
window.enregistrer = async (lignes) => {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('studio-local');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = db.transaction(['media', 'state'], 'readwrite');
  for (const [magasin, cle, valeur] of lignes) tx.objectStore(magasin).put(valeur, cle);
  db.close();
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
};
