// src/utils/crypto/keyStore.ts

const DB_NAME = 'MSF_Crypto_Store';
const STORE_NAME = 'user_key_pairs';

/**
 * Initialise ou récupère l'instance IndexedDB
 */
function getDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Sauvegarde une paire de clés de façon sécurisée dans IndexedDB.
 * Enregistre à la fois sous la clé scopée par utilisateur (`${keyId}_${userId}`)
 * et sous la clé générique (`${keyId}`) pour garantir la rétrocompatibilité
 * et éviter toute erreur de clé introuvable lors d'appels non scopés.
 */
export async function storeKey(
  keyId: 'ecdh' | 'ecdsa',
  keyPair: CryptoKeyPair,
  userId?: string
): Promise<void> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    if (userId) {
      store.put(keyPair, `${keyId}_${userId}`);
    }
    store.put(keyPair, keyId);

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

/**
 * Récupère une paire de clés stockée avec résolution multi-niveaux :
 * 1. Clé scopée `${keyId}_${userId}` si `userId` est fourni
 * 2. Clé générique `${keyId}`
 * 3. Toute clé existante préfixée par `${keyId}_` sur l'appareil
 */
export async function loadKey(
  keyId: 'ecdh' | 'ecdsa',
  userId?: string
): Promise<CryptoKeyPair | null> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);

    const scanPrefixedKeys = () => {
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const allKeys = (keysReq.result || []).map((k) => String(k));
        const matchingKey = allKeys.find((k) => k.startsWith(`${keyId}_`));
        if (!matchingKey) {
          resolve(null);
          return;
        }
        const valReq = store.get(matchingKey);
        valReq.onsuccess = () => resolve((valReq.result as CryptoKeyPair) || null);
        valReq.onerror = () => reject(valReq.error);
      };
      keysReq.onerror = () => reject(keysReq.error);
    };

    const loadGenericOrPrefixed = () => {
      const genericReq = store.get(keyId);
      genericReq.onsuccess = () => {
        if (genericReq.result) {
          resolve(genericReq.result as CryptoKeyPair);
        } else {
          scanPrefixedKeys();
        }
      };
      genericReq.onerror = () => reject(genericReq.error);
    };

    if (userId) {
      const userRequest = store.get(`${keyId}_${userId}`);
      userRequest.onsuccess = () => {
        if (userRequest.result) {
          resolve(userRequest.result as CryptoKeyPair);
        } else {
          loadGenericOrPrefixed();
        }
      };
      userRequest.onerror = () => reject(userRequest.error);
      return;
    }

    loadGenericOrPrefixed();
  });
}