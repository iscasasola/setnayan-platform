/**
 * 📶 How many of the supplier's changes still wait on this phone (`supplier_queue`, lib/offline/db.ts) — for the question
 * before a sign-out, which erases them. A look only: opened with no version, so it never upgrades or creates the
 * database, and nothing of the offline daemon is loaded for it. Unreadable = 0: a sign-out is never held up by it.
 */
export function supplierChangesWaiting(idb: IDBFactory | undefined = typeof indexedDB === 'undefined' ? undefined : indexedDB): Promise<number> {
  return new Promise((resolve) => {
    if (!idb) return resolve(0);
    try {
      const req = idb.open('setnayan_offline');
      req.onupgradeneeded = () => req.transaction?.abort();
      req.onerror = () => resolve(0);
      req.onblocked = () => resolve(0);
      req.onsuccess = () => {
        const db = req.result;
        const done = (n: number) => {
          db.close();
          resolve(n);
        };
        try {
          if (!db.objectStoreNames.contains('supplier_queue')) return done(0);
          const count = db.transaction('supplier_queue', 'readonly').objectStore('supplier_queue').count();
          count.onsuccess = () => done(count.result);
          count.onerror = () => done(0);
        } catch {
          done(0);
        }
      };
    } catch {
      resolve(0);
    }
  });
}
