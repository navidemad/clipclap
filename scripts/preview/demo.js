/* Données de démonstration pour l'aperçu : window.studioDemo, à appeler depuis la console
   ou un outil de capture. Images et vidéos sont générées (aplats), aucune donnée réelle. */
(() => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  /** Image 9:16 en dégradé avec un libellé ; « | » passe à la ligne */
  async function image(label, from = '#d9668c', to = '#3a1d4f') {
    const c = document.createElement('canvas');
    c.width = 540;
    c.height = 960;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 960);
    gr.addColorStop(0, from);
    gr.addColorStop(1, to);
    g.fillStyle = gr;
    g.fillRect(0, 0, 540, 960);
    g.fillStyle = 'rgba(255,255,255,.92)';
    g.font = '600 46px sans-serif';
    g.textAlign = 'center';
    label.split('|').forEach((l, i) => {
      g.fillText(l, 270, 470 + i * 60);
    });
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return new File([blob], 'demo.png', { type: 'image/png' });
  }
  const lisible = (fichier) =>
    new Promise((r) => {
      const v = document.createElement('video');
      const url = URL.createObjectURL(fichier);
      const finir = (ok) => {
        URL.revokeObjectURL(url);
        r(ok);
      };
      v.onloadeddata = () => finir(true);
      v.onerror = () => finir(false);
      v.src = url;
    });
  /** Vidéo WebM 9:16 de quelques secondes (un disque qui avance) */
  async function video(from = '#d9668c', to = '#3a1d4f', secs = 2) {
    const c = document.createElement('canvas');
    c.width = 270;
    c.height = 480;
    const g = c.getContext('2d');
    const draw = (i) => {
      const gr = g.createLinearGradient(0, 0, 0, 480);
      gr.addColorStop(0, from);
      gr.addColorStop(1, to);
      g.fillStyle = gr;
      g.fillRect(0, 0, 270, 480);
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.beginPath();
      g.arc(80 + i * 3, 300, 40, 0, 7);
      g.fill();
    };
    if (window.studioDemo.encode) return window.studioDemo.encode(c, draw, secs, from);
    // Sur une machine chargée, l’encodeur peut s’arrêter avant sa première image et ne rendre qu’un en-tête illisible.
    for (let essai = 0; essai < 5; essai++) {
      const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm' });
      const chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.start();
      for (let i = 0; i < secs * 20; i++) {
        draw(i);
        await wait(50);
      }
      rec.stop();
      await new Promise((r) => {
        rec.onstop = r;
      });
      const fichier = new File(chunks, 'demo.webm', { type: 'video/webm' });
      if (await lisible(fichier)) return fichier;
    }
    throw new Error('Vidéo de démonstration illisible après 5 enregistrements');
  }
  function drop(el, file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
    el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }
  /** Importe un scénario de test/fixtures par la fenêtre d'import (aperçu puis confirmation) */
  async function importFixture(name = 'conforme') {
    const md = await (await fetch(`/test/fixtures/${name}.md`)).text();
    button('Réglages')?.click();
    await wait(200);
    document.querySelector('button[aria-label="Sauvegarde"]')?.click();
    await wait(200);
    button('Importer un film ou un scénario IA')?.click();
    await wait(300);
    const dt = new DataTransfer();
    dt.setData('text/plain', md);
    document
      .querySelector('dialog textarea')
      .dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    await wait(400);
    [...document.querySelectorAll('dialog button')].find((b) => b.textContent.includes('Importer ce scénario'))?.click();
    await wait(1000);
  }
  /** Production à mi-chemin : planches et scène 1 prêtes, vidéo 2 non reçue à temps, image 3 en échec, vidéo 3 qui l'attend */
  async function seedProduction({ importer = true } = {}) {
    if (importer) await importFixture('conforme');
    const charCards = [...document.querySelector('#tChars').closest('section').querySelectorAll('article [id^="thumb-"]')];
    drop(charCards[0], await image('Planche|Maëlle', '#c2335a', '#5b1029'));
    await wait(400);
    drop(charCards[1], await image('Planche|Inès', '#8fbf3a', '#2f5410'));
    await wait(400);
    // Les planches prêtes attendent un clic avant les images.
    button('Passer aux images')?.click();
    await wait(300);
    const scene = (n) => [...document.querySelectorAll('[aria-label="Scènes"] button')][n - 1];
    const thumbs = () => document.querySelector('#tScene').closest('section').querySelectorAll('button[id^="thumb-"]');
    scene(1).click();
    await wait(300);
    drop(thumbs()[0], await image('Scène 1|La robe'));
    await wait(400);
    drop(thumbs()[1], await video());
    await wait(600);
    scene(2).click();
    await wait(300);
    drop(thumbs()[0], await image('Scène 2|Le témoin', '#4f7bd9', '#1b2559'));
    await wait(400);
    const db = await new Promise((r, j) => {
      const q = indexedDB.open('studio-local');
      q.onsuccess = () => r(q.result);
      q.onerror = j;
    });
    const get = (store, key) =>
      new Promise((r) => {
        const q = db.transaction(store).objectStore(store)[key === undefined ? 'getAllKeys' : 'get'](key);
        q.onsuccess = () => r(q.result);
      });
    const id = (await get('pkgs'))[0];
    const st = (await get('state', id)) || { jobs: {} };
    st.jobs['vid:2'] = {
      st: 'err',
      sent: Date.now() - 16 * 60000,
      request: { id: 'demo' },
      pendingResult: true,
      err: 'Vidéo non reçue après 15 min. Récupère le résultat sans nouvelle génération.',
      code: 'delai',
    };
    st.jobs['img:3'] = { st: 'err', err: 'Compte ChatGPT déconnecté. Reconnecte-le pour créer l’image.', code: 'connexion' };
    st.jobs['vid:3'] = { st: 'blocked', err: '« Image de départ, scène 3 » est en échec ou bloquée. Corrige-la d’abord.' };
    st.bilan = {
      demandes: [
        { sortie: 'scene:1', reprise: false, ms: 62000 },
        { sortie: 'video:1', reprise: false, ms: 240000, moteur: 'wan', usd: 0.6 },
        { sortie: 'video:1', reprise: true, ms: 235000, moteur: 'wan', usd: 0.6 },
      ],
    };
    await new Promise((r) => {
      const t = db.transaction('state', 'readwrite');
      t.objectStore('state').put(st, id);
      t.oncomplete = r;
    });
    // Le bouton porte aussi le compteur des projets qui attendent.
    [...document.querySelectorAll('nav button')].find((b) => b.textContent.trim().startsWith('Projets')).click();
    await wait(300);
    [...document.querySelectorAll('nav[aria-label=Projets] [data-project]')].find((b) => b.textContent.includes('Robe'))?.click();
    await wait(800);
    scene(2).click();
    return id;
  }
  window.studioDemo = { wait, button, image, video, drop, importFixture, seedProduction };
})();
