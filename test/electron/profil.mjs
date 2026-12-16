// Même contenu sur la version installée de référence et sur le moteur de développement.
export async function profilTemoin(page, html) {
  await page.evaluate(async (html) => {
    const db = await new Promise((ok, non) => {
      const req = indexedDB.open('studio-local', 1);
      req.onupgradeneeded = () => {
        for (const n of ['pkgs', 'media', 'state']) req.result.createObjectStore(n);
      };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => non(req.error);
    });
    const tx = db.transaction(['pkgs', 'media', 'state'], 'readwrite');
    for (const id of ['f-100', 'f-101']) tx.objectStore('pkgs').put({ id, title: 'Même titre', html }, id);
    tx.objectStore('state').put({ jobs: { 'img:1': { st: 'run', sent: 42, request: { id: 'à retrouver' } } }, takes: ['prise'] }, 'f-101');
    tx.objectStore('state').put({ local: { settings: { folder: 'Travail' } }, summary: 'Réglages repris' }, '__restoreSettings');
    tx.objectStore('state').put({ name: 'Films' }, '__outDir');
    tx.objectStore('state').put(
      { id: 'ancien', desc: 'Montagne', transcript: 'Bonjour', turns: [], frames: [], phase: 'source' },
      'draft:ancien',
    );
    tx.objectStore('media').put(
      new File([new Uint8Array(8 * 1024 * 1024), 'fin'], 'ma vidéo.mp4', { lastModified: 12, type: 'video/mp4' }),
      'draft:ancien:video',
    );
    tx.objectStore('media').put(new Blob(['avant']), 'f-101:prise');
    await new Promise((ok, non) => {
      tx.oncomplete = ok;
      tx.onabort = () => non(tx.error);
    });
    db.close();
  }, html);
}
