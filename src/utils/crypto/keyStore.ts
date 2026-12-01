// src/utils/crypto/keyStore.ts

const DB_NAME = "MSF_Crypto_Store";
const STORE_NAME = "user_key_pairs";

// Fallback en mémoire vive si IndexedDB est bloqué par la politique de confidentialité du navigateur
const inMemoryKeyStore = new Map<string, CryptoKeyPair>();

/**
 * Initialise ou récupère l'instance IndexedDB
 */
function getDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB non supporté dans cet environnement."));
      return;
    }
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
 * Sauvegarde une paire de clés de façon sécurisée dans IndexedDB (avec fallback mémoire).
 * Isolée strictement par `userId` lorsqu'il est fourni afin d'éviter toute collision
 * lors de tests multi-comptes (Client / Admin / Agent) sur le même navigateur.
 */
export async function storeKey(
  keyId: "ecdh" | "ecdsa",
  keyPair: CryptoKeyPair,
  userId?: string
): Promise<void> {
  const storageKey = userId ? `${keyId}_${userId}` : keyId;
  inMemoryKeyStore.set(storageKey, keyPair);

  try {
    const db = await getDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], "readwrite");
      const store = transaction.objectStore(STORE_NAME);

      store.put(keyPair, storageKey);
      if (!userId) {
        store.put(keyPair, keyId);
      }

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } catch (err) {
    console.warn("[KeyStore] IndexedDB indisponible, utilisation du cache mémoire :", err);
  }
}

/**
 * Récupère la paire de clés propre à l'utilisateur courant.
 * Ne bascule jamais sur la clé d'un autre utilisateur si `userId` est spécifié.
 */
export async function loadKey(
  keyId: "ecdh" | "ecdsa",
  userId?: string
): Promise<CryptoKeyPair | null> {
  const storageKey = userId ? `${keyId}_${userId}` : keyId;

  if (inMemoryKeyStore.has(storageKey)) {
    return inMemoryKeyStore.get(storageKey) || null;
  }

  try {
    const db = await getDB();
    return await new Promise<CryptoKeyPair | null>((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], "readonly");
      const store = transaction.objectStore(STORE_NAME);

      const request = store.get(storageKey);
      request.onsuccess = () => {
        if (request.result) {
          const pair = request.result as CryptoKeyPair;
          inMemoryKeyStore.set(storageKey, pair);
          resolve(pair);
        } else {
          resolve(null);
        }
      };
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn("[KeyStore] Lecture IndexedDB impossible, lecture mémoire :", err);
    return inMemoryKeyStore.get(storageKey) || null;
  }
}