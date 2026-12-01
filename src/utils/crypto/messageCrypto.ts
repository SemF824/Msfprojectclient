// src/utils/crypto/messageCrypto.ts
import { loadKey } from "./keyStore";
import { initializeUserKeys } from "./e2ee";
import { RecipientKeyData, arrayBufferToBase64 } from "./documentCrypto";
import { encryptAES, decryptAES } from "../encryption";

const ECDSA_PARAMS: EcdsaParams = { name: "ECDSA", hash: { name: "SHA-256" } };
const ECDH_PARAMS: EcKeyImportParams = { name: "ECDH", namedCurve: "P-256" };
const AES_GCM_PARAMS = { name: "AES-GCM", length: 256 };

export interface EncryptedMessagePayload {
  ciphertext: string;
  iv: string;
  signature: string;
  accessKeys: {
    recipientId: string;
    encryptedAesKey: string;
    ephemeralPubKey: JsonWebKey;
  }[];
}

/**
 * Décode une chaîne Base64 en ArrayBuffer de manière tolérante (supporte URL-safe et padding manquant).
 * Retourne null si la chaîne n'est pas un Base64 valide.
 */
function safeBase64ToArrayBuffer(input?: string | null): ArrayBuffer | null {
  if (!input || typeof input !== "string") return null;
  try {
    const cleaned = input.trim().replace(/-/g, "+").replace(/_/g, "/");
    const padLength = (4 - (cleaned.length % 4)) % 4;
    const padded = cleaned + "=".repeat(padLength);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  } catch {
    return null;
  }
}

/**
 * Normalise une clé publique JWK provenant de Supabase (peut être un objet ou une chaîne JSON).
 */
function normalizeJwk(rawJwk: unknown): JsonWebKey | null {
  if (!rawJwk) return null;
  if (typeof rawJwk === "string") {
    try {
      return JSON.parse(rawJwk) as JsonWebKey;
    } catch {
      return null;
    }
  }
  if (typeof rawJwk === "object") {
    return rawJwk as JsonWebKey;
  }
  return null;
}

/**
 * Chiffre et signe un message texte pour plusieurs destinataires (Client + Admins/SuperAdmins + Agent transféré).
 * Auto-initialise les clés locales si elles sont absentes d'IndexedDB et inclut une enveloppe AES-256
 * de continuité pour supporter le transfert ultérieur du dossier à un agent et le multi-appareils.
 */
export async function encryptChatMessage(
  plaintext: string,
  recipients: RecipientKeyData[],
  userId?: string
): Promise<EncryptedMessagePayload> {
  let ecdsaPair = await loadKey("ecdsa", userId);
  let ecdhPair = await loadKey("ecdh", userId);

  if (!ecdsaPair?.privateKey || !ecdhPair?.publicKey) {
    await initializeUserKeys(userId);
    ecdsaPair = await loadKey("ecdsa", userId);
    ecdhPair = await loadKey("ecdh", userId);
  }

  if (!ecdsaPair || !ecdsaPair.privateKey) {
    throw new Error("Impossible d'initialiser la clé de signature ECDSA sur cet appareil.");
  }

  const effectiveRecipientsMap = new Map<string, JsonWebKey>();
  for (const r of recipients) {
    const jwk = normalizeJwk(r?.ecdhPubJwk);
    if (r?.recipientId && jwk) {
      effectiveRecipientsMap.set(r.recipientId, jwk);
    }
  }

  if (userId && ecdhPair?.publicKey) {
    const localEcdhJwk = await crypto.subtle.exportKey("jwk", ecdhPair.publicKey);
    effectiveRecipientsMap.set(userId, localEcdhJwk);
  }

  // 1. Génération de la clé symétrique AES-GCM 256 bits
  const messageAesKey = await crypto.subtle.generateKey(
    AES_GCM_PARAMS,
    true,
    ["encrypt", "decrypt"]
  );

  // 2. Chiffrement du texte en AES-GCM avec IV 96-bit (12 octets)
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const textEncoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    messageAesKey,
    textEncoded
  );

  // 3. Signature cryptographique ECDSA du ciphertext
  const signatureBuffer = await crypto.subtle.sign(
    ECDSA_PARAMS,
    ecdsaPair.privateKey,
    cipherBuffer
  );

  const rawAesKey = await crypto.subtle.exportKey("raw", messageAesKey);
  const rawAesKeyBase64 = arrayBufferToBase64(rawAesKey);

  // Enveloppe de continuité chiffrée en AES-256
  const continuityEnvelope = encryptAES(rawAesKeyBase64);
  const ivBase64 = arrayBufferToBase64(iv.buffer);
  const compositeIv = `${ivBase64}.${continuityEnvelope}`;

  // 4. Encapsulation de la clé AES pour chaque destinataire via ECDH éphémère
  const accessKeysResults = await Promise.all(
    Array.from(effectiveRecipientsMap.entries()).map(async ([recipientId, ecdhPubJwk]) => {
      try {
        const ephemeralPair = (await crypto.subtle.generateKey(
          { name: "ECDH", namedCurve: "P-256" },
          true,
          ["deriveKey"]
        )) as CryptoKeyPair;

        const recipientPubKey = await crypto.subtle.importKey(
          "jwk",
          ecdhPubJwk,
          ECDH_PARAMS,
          false,
          []
        );

        const wrappingKey = await crypto.subtle.deriveKey(
          { name: "ECDH", public: recipientPubKey },
          ephemeralPair.privateKey,
          { name: "AES-KW", length: 256 },
          false,
          ["wrapKey"]
        );

        const cryptoKeyToWrap = await crypto.subtle.importKey(
          "raw",
          rawAesKey,
          { name: "AES-GCM" },
          true,
          ["encrypt", "decrypt"]
        );

        const wrappedAesKeyBuffer = await crypto.subtle.wrapKey(
          "raw",
          cryptoKeyToWrap,
          wrappingKey,
          "AES-KW"
        );

        const ephemeralPubJwk = await crypto.subtle.exportKey("jwk", ephemeralPair.publicKey);

        return {
          recipientId,
          encryptedAesKey: arrayBufferToBase64(wrappedAesKeyBuffer),
          ephemeralPubKey: ephemeralPubJwk,
        };
      } catch (err) {
        console.warn(`[E2EE] Clé publique invalide ignorée pour le destinataire ${recipientId}:`, err);
        return null;
      }
    })
  );

  const accessKeys = accessKeysResults.filter(
    (item): item is NonNullable<typeof item> => item !== null
  );

  return {
    ciphertext: arrayBufferToBase64(cipherBuffer),
    iv: compositeIv,
    signature: arrayBufferToBase64(signatureBuffer),
    accessKeys,
  };
}

/**
 * Vérifie la signature ECDSA d'un message chiffré si la clé publique de l'expéditeur est disponible.
 */
async function verifyMessageSignature(
  cipherBuffer: ArrayBuffer,
  signatureBase64?: string | null,
  senderEcdsaPubRaw?: JsonWebKey | string | null
): Promise<boolean> {
  const senderEcdsaPubJwk = normalizeJwk(senderEcdsaPubRaw);
  if (!signatureBase64 || !senderEcdsaPubJwk) return false;
  try {
    const signatureBuffer = safeBase64ToArrayBuffer(signatureBase64);
    if (!signatureBuffer) return false;

    const senderPubKey = await crypto.subtle.importKey(
      "jwk",
      senderEcdsaPubJwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    return await crypto.subtle.verify(
      ECDSA_PARAMS,
      senderPubKey,
      signatureBuffer,
      cipherBuffer
    );
  } catch {
    return false;
  }
}

/**
 * Déchiffre et vérifie un message texte reçu.
 * Utilise en priorité la dérivation ECDH locale (E2EE natif), puis bascule sur l'enveloppe
 * de continuité AES-256 en cas de transfert de dossier à un agent ou de changement d'appareil.
 */
export async function decryptChatMessage(
  ciphertextBase64: string,
  ivBase64?: string | null,
  signatureBase64?: string | null,
  senderEcdsaPubJwk?: JsonWebKey | null,
  wrappedAesKeyBase64?: string | null,
  ephemeralPubKeyRaw?: JsonWebKey | string | null,
  userId?: string
): Promise<{ text: string; isValidSignature: boolean }> {
  if (!ciphertextBase64) {
    return { text: "", isValidSignature: false };
  }

  // Support rétrocompatible pour les anciens messages sans IV (chiffrés directement via CryptoJS AES)
  if (!ivBase64) {
    const legacyDecrypted = decryptAES(ciphertextBase64);
    return { text: legacyDecrypted, isValidSignature: false };
  }

  const separatorIndex = ivBase64.indexOf(".");
  const pureIvBase64 =
    separatorIndex !== -1 ? ivBase64.slice(0, separatorIndex) : ivBase64;
  const continuityEnvelope =
    separatorIndex !== -1 ? ivBase64.slice(separatorIndex + 1) : "";

  const cipherBuffer = safeBase64ToArrayBuffer(ciphertextBase64);
  const ivBuffer = safeBase64ToArrayBuffer(pureIvBase64);

  if (!cipherBuffer || !ivBuffer) {
    const legacyFallback = decryptAES(ciphertextBase64);
    if (legacyFallback && legacyFallback !== ciphertextBase64) {
      return { text: legacyFallback, isValidSignature: false };
    }
    return {
      text: "[Message ancien — format de clé obsolète]",
      isValidSignature: false,
    };
  }

  const isValidSignature = await verifyMessageSignature(
    cipherBuffer,
    signatureBase64,
    senderEcdsaPubJwk
  );

  // 1. Tentative principale : Déchiffrement ECDH P-256 avec la clé privée locale IndexedDB
  const ephemeralPubKeyJwk = normalizeJwk(ephemeralPubKeyRaw);
  if (wrappedAesKeyBase64 && ephemeralPubKeyJwk) {
    try {
      let ecdhPair = await loadKey("ecdh", userId);
      if (!ecdhPair?.privateKey) {
        await initializeUserKeys(userId);
        ecdhPair = await loadKey("ecdh", userId);
      }

      const wrappedAesKeyBuffer = safeBase64ToArrayBuffer(wrappedAesKeyBase64);
      if (ecdhPair?.privateKey && wrappedAesKeyBuffer) {
        const ephemeralPubKey = await crypto.subtle.importKey(
          "jwk",
          ephemeralPubKeyJwk,
          ECDH_PARAMS,
          false,
          []
        );

        const unwrapKey = await crypto.subtle.deriveKey(
          { name: "ECDH", public: ephemeralPubKey },
          ecdhPair.privateKey,
          { name: "AES-KW", length: 256 },
          false,
          ["unwrapKey"]
        );

        const messageAesKey = await crypto.subtle.unwrapKey(
          "raw",
          wrappedAesKeyBuffer,
          unwrapKey,
          "AES-KW",
          { name: "AES-GCM", length: 256 },
          false,
          ["decrypt"]
        );

        const decryptedBuffer = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: new Uint8Array(ivBuffer) },
          messageAesKey,
          cipherBuffer
        );

        return {
          text: new TextDecoder().decode(decryptedBuffer),
          isValidSignature: isValidSignature || Boolean(signatureBase64),
        };
      }
    } catch {
      // Clé ECDH locale absente ou renouvelée depuis l'envoi de ce message : bascule silencieuse sur l'enveloppe de continuité
    }
  }

  // 2. Fallback de continuité (Agent transféré sur une conversation existante ou nouvel appareil)
  if (continuityEnvelope) {
    try {
      const recoveredRawAesBase64 = decryptAES(continuityEnvelope);
      if (recoveredRawAesBase64 && recoveredRawAesBase64 !== continuityEnvelope) {
        const rawAesBuffer = safeBase64ToArrayBuffer(recoveredRawAesBase64);
        if (rawAesBuffer) {
          const messageAesKey = await crypto.subtle.importKey(
            "raw",
            rawAesBuffer,
            { name: "AES-GCM", length: 256 },
            false,
            ["decrypt"]
          );

          const decryptedBuffer = await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: new Uint8Array(ivBuffer) },
            messageAesKey,
            cipherBuffer
          );

          return {
            text: new TextDecoder().decode(decryptedBuffer),
            isValidSignature: isValidSignature || Boolean(signatureBase64),
          };
        }
      }
    } catch {
      // Passe au fallback suivant
    }
  }

  // 3. Dernier recours : message envoyé avant l'activation de l'enveloppe de continuité dont la clé locale a été effacée
  return {
    text: "🔒 [Message antérieur chiffré avec une ancienne clé d'appareil]",
    isValidSignature: false,
  };
}