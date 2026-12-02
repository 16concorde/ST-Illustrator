// Aborting an initial upgrade also works on hosts without indexedDB.databases().
export async function openDeviceDatabase(factory, name, createStores) {
    if (!factory) throw Error('当前设备无法访问 IndexedDB');
    if (!createStores && factory.databases) {
        const databases = await factory.databases();
        if (!databases.some(database => database.name === name)) return null;
    }
    return new Promise((resolve, reject) => {
        const request = factory.open(name);
        let missing = false;
        request.onupgradeneeded = event => {
            if (createStores && event.oldVersion === 0) createStores(request.result);
            else {
                missing = event.oldVersion === 0;
                request.transaction.abort();
            }
        };
        request.onerror = () => missing ? resolve(null) : reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
}

export async function deviceRecord(factory, database, storeName, key, operation = 'get', value) {
    const db = await openDeviceDatabase(factory, database, operation === 'put' ? db => db.createObjectStore(storeName) : undefined);
    if (!db) return undefined;
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, operation === 'get' ? 'readonly' : 'readwrite');
            const store = tx.objectStore(storeName);
            const request = operation === 'put' ? store.put(value, key) : store[operation](key);
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = tx.onerror = () => reject(tx.error || Error('设备记录读写失败'));
        });
    } finally { db.close(); }
}
