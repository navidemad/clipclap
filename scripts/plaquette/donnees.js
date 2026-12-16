// Le faux pont précède le chargement des modules, comme le preload dans Electron.
window.studio.outils = {
  etat: async () => ({ etat: 'prets' }),
  ecouter: (callback) => {
    window.etatOutils = callback;
  },
};
window.studio.comptes = { connecter: async () => {} };
window.studio.bureau = {
  archive: async () => null,
  destination: async () => null,
  ecouter: () => () => {},
  espace: async () => ({ libre: 42e9, originaux: 730e6, cache: 87e6 }),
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
