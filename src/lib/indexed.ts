// Lecture de l'ancien profil lors de la migration et stockage de l'aperçu hors Electron.
export type Store = 'pkgs' | 'media' | 'state';
let db: IDBDatabase;

export const openDB = () =>
  new Promise<void>((res, rej) => {
    const q = indexedDB.open('studio-local', 1);
    q.onupgradeneeded = () => {
      for (const n of ['pkgs', 'media', 'state']) q.result.createObjectStore(n);
    };
    q.onsuccess = () => {
      db = q.result;
      res();
    };
    q.onerror = () => rej(q.error);
  });

export function get<T = unknown>(st: Store, k: string) {
  return read<T | undefined>(st, (store) => store.get(k));
}
export function keys(st: Store) {
  return read<IDBValidKey[]>(st, (store) => store.getAllKeys()).then((list) => list.map(String));
}
function read<T>(st: Store, query: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(st);
    const q = query(tx.objectStore(st));
    tx.oncomplete = () => resolve(q.result);
    tx.onabort = () => reject(tx.error ?? new Error('Lecture interrompue'));
    q.onerror = () => reject(q.error);
  });
}

type Write = [Store, string, unknown];
export const put = (st: Store, k: string, v: unknown) => commit([[st, k, v]]);
/** Le fichier et l’avancement deviennent visibles ensemble, après validation de la transaction. */
export function commit(writes: Write[], mode: 'save' | 'restore' = 'save', removeMedia: string[] = []) {
  return new Promise<void>((resolve, reject) => {
    const restore = mode === 'restore';
    const tx = restore
      ? db.transaction(stores, 'readwrite', { durability: 'strict' })
      : db.transaction([...new Set<Store>([...writes.map(([store]) => store), ...removeMedia.map(() => 'media' as const)])], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Enregistrement interrompu'));
    tx.onerror = (event) => reject((event.target as IDBRequest).error ?? tx.error ?? new Error('Enregistrement impossible'));
    try {
      // Les comptages passent avant les ajouts dans la même transaction exclusive.
      if (restore)
        for (const store of stores) {
          const q = tx.objectStore(store).count();
          q.onsuccess = () => {
            if (q.result) tx.abort();
          };
        }
      for (const key of removeMedia) tx.objectStore('media').delete(key);
      for (const [store, key, value] of writes) {
        if (restore) tx.objectStore(store).add(value, key);
        else tx.objectStore(store).put(value, key);
      }
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export type StudioRow = Write;
const stores: Store[] = ['pkgs', 'state', 'media'];

/** Une seule vue cohérente, y compris si une génération termine pendant la lecture. */
export function snapshotStudio() {
  return new Promise<StudioRow[]>((resolve, reject) => {
    const rows: StudioRow[] = [];
    const tx = db.transaction(stores);
    tx.onabort = () => reject(tx.error ?? new Error('Lecture interrompue'));
    tx.oncomplete = () => resolve(rows);
    for (const store of stores) {
      const cursor = tx.objectStore(store).openCursor();
      cursor.onsuccess = () => {
        const entry = cursor.result;
        if (!entry) return;
        if (typeof entry.key !== 'string') return tx.abort();
        rows.push([store, entry.key, entry.value]);
        entry.continue();
      };
    }
  });
}

/** Le nom d’affichage reste indépendant du package, du chemin d’export et du brouillon. */
export const projectNameKey = (key: string) => `__name:${key}`;

export function deleteProject(key: string) {
  return new Promise<void>((resolve, reject) => {
    const match = /^(pkg|draft):([^:]+)$/.exec(key);
    if (!match) throw new Error('Projet inconnu. Redémarre le Studio.');
    const [, kind, id] = match;
    const tx = db.transaction(['pkgs', 'state', 'media'], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Suppression interrompue'));
    try {
      const state = tx.objectStore('state');
      const media = tx.objectStore('media');
      state.delete(projectNameKey(key));
      if (kind === 'draft') {
        state.delete(key);
        media.delete(`${key}:video`);
      } else {
        tx.objectStore('pkgs').delete(id);
        state.delete(id);
        // Le séparateur fait partie du préfixe pour préserver les films dont l'id commence pareil.
        media.delete(IDBKeyRange.bound(`${id}:`, `${id}:\uffff`));
      }
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export function fermer() {
  db.close();
}
