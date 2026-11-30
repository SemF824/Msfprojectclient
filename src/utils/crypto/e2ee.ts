// src/utils/crypto/e2ee.ts
import type { SupabaseClient } from '@supabase/supabase-js';
import { storeKey, loadKey } from './keyStore';

const ECDH_PARAMS = { name: 'ECDH', namedCurve: 'P-256' };
const ECDSA_PARAMS = { name: 'ECDSA', namedCurve: 'P-256' };

export interface UserPublicKeysJwk {
  ecdhPubJwk: JsonWebKey;
  ecdsaPubJwk: JsonWebKey;
}

/**
 * Génère et stocke les paires de clés si elles n'existent pas encore.
 * Réenregistre systématiquement les paires trouvées pour synchroniser la clé scopée et la clé générique.
 * @returns Les clés publiques au format JWK prêtes à être envoyées à Supabase.
 */
export async function initializeUserKeys(userId?: string): Promise<UserPublicKeysJwk | null> {
  try {
    let ecdhKeys = await loadKey('ecdh', userId);
    let ecdsaKeys = await loadKey('ecdsa', userId);

    if (!ecdhKeys || !ecdhKeys.privateKey || !ecdhKeys.publicKey) {
      ecdhKeys = (await crypto.subtle.generateKey(
        ECDH_PARAMS,
        false,
        ['deriveKey', 'deriveBits']
      )) as CryptoKeyPair;
    }
    await storeKey('ecdh', ecdhKeys, userId);

    if (!ecdsaKeys || !ecdsaKeys.privateKey || !ecdsaKeys.publicKey) {
      ecdsaKeys = (await crypto.subtle.generateKey(
        ECDSA_PARAMS,
        false,
        ['sign', 'verify']
      )) as CryptoKeyPair;
    }
    await storeKey('ecdsa', ecdsaKeys, userId);

    const ecdhPubJwk = await crypto.subtle.exportKey('jwk', ecdhKeys.publicKey);
    const ecdsaPubJwk = await crypto.subtle.exportKey('jwk', ecdsaKeys.publicKey);

    return { ecdhPubJwk, ecdsaPubJwk };
  } catch (error) {
    console.error("Erreur lors de l'initialisation des clés E2EE :", error);
    return null;
  }
}

/**
 * Garantit que les clés locales de l'utilisateur existent dans IndexedDB
 * et que ses clés publiques sont synchronisées dans la table `user_public_keys`.
 */
export async function ensureUserE2EEKeysReady(
  supabaseClient: SupabaseClient | null,
  userId?: string
): Promise<UserPublicKeysJwk | null> {
  const keys = await initializeUserKeys(userId);
  if (!keys) return null;

  if (supabaseClient && userId) {
    try {
      const { error } = await supabaseClient
        .from('user_public_keys')
        .upsert(
          {
            user_id: userId,
            ecdh_pub_key: keys.ecdhPubJwk,
            ecdsa_pub_key: keys.ecdsaPubJwk,
          },
          { onConflict: 'user_id' }
        );

      if (error) {
        console.warn('[E2EE] Avertissement synchronisation user_public_keys :', error.message);
      }
    } catch (err) {
      console.warn('[E2EE] Exception lors de la synchronisation user_public_keys :', err);
    }
  }

  return keys;
}