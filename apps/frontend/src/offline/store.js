/**
 * Storage adapters for the offline layer. Same async API, two backends:
 * IndexedDB in the browser, an in-memory Map for tests.
 *   outbox items:  all() / put(item) / remove(id)
 *   snapshots:     getSnapshot(key) / setSnapshot(key, value)
 */
export function createMemoryStore() {
  const items = new Map();
  const snaps = new Map();
  return {
    async all() { return [...items.values()].map((v) => structuredClone(v)); },
    async put(item) { items.set(item.id, structuredClone(item)); },
    async remove(id) { items.delete(id); },
    async getSnapshot(key) { return snaps.has(key) ? structuredClone(snaps.get(key)) : null; },
    async setSnapshot(key, value) { snaps.set(key, structuredClone(value)); },
  };
}

export function createIdbStore(name = "rscc-offline") {
  let dbPromise;
  const open = () => {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore("outbox", { keyPath: "id" });
          db.createObjectStore("snapshots", { keyPath: "key" });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { dbPromise = null; reject(req.error); };
      });
    }
    return dbPromise;
  };
  const run = async (storeName, mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const request = fn(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  return {
    all: () => run("outbox", "readonly", (s) => s.getAll()).then((r) => r || []),
    put: (item) => run("outbox", "readwrite", (s) => s.put(item)),
    remove: (id) => run("outbox", "readwrite", (s) => s.delete(id)),
    getSnapshot: (key) => run("snapshots", "readonly", (s) => s.get(key)).then((r) => r || null),
    setSnapshot: (key, value) => run("snapshots", "readwrite", (s) => s.put({ key, ...value })),
  };
}
