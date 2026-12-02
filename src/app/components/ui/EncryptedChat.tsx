// src/app/components/ui/EncryptedChat.tsx
import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "../../../hooks/useSupabaseAuth";
import { Conversation, EncryptedMessage } from "../../../types/database.types";
import { encryptChatMessage, decryptChatMessage } from "../../../utils/crypto/messageCrypto";
import { ensureUserE2EEKeysReady } from "../../../utils/crypto/e2ee";
import { RecipientKeyData } from "../../../utils/crypto/documentCrypto";
import { useKycVerification } from "../../../hooks/useKycVerification";
import { KycVerificationModal } from "../KycVerificationModal";
import {
  Send,
  ShieldCheck,
  ShieldAlert,
  Clock,
  CheckCheck,
  Check,
  User,
  RefreshCw,
  Lock,
  ArrowRight,
  BadgeCheck,
} from "lucide-react";

type UIMessage = EncryptedMessage & { is_pending?: boolean };

interface EncryptedChatProps {
  conversation: Conversation;
  currentUserId: string;
  currentUserRole: "client" | "agent" | "admin" | "superadmin";
  partnerName?: string;
  onStatusChange?: (
    newStatus: "open" | "closed" | "archived",
  ) => Promise<void> | void;
}

export default function EncryptedChat({
  conversation,
  currentUserId,
  currentUserRole,
  partnerName = "Conseiller MSF",
  onStatusChange,
}: EncryptedChatProps) {
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isKycModalOpen, setIsKycModalOpen] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isStaff = currentUserRole !== "client";

  // On vérifie toujours le statut KYC du client rattaché à cette conversation
  const {
    isReadyForPayment: isClientCertified,
    kycStatus: clientKycStatus,
    rejectionReason: clientRejectionReason,
    isLoading: isKycLoading,
    refetchStatus: refetchClientKyc,
  } = useKycVerification(conversation.client_id);

  const scrollToBottom = useCallback((smooth = true) => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
  }, []);

  const markMessagesAsRead = useCallback(async () => {
    if (!supabase || !conversation.id || !currentUserId) return;
    try {
      await supabase
        .from("messages")
        .update({ is_read: true })
        .eq("conversation_id", conversation.id)
        .neq("sender_id", currentUserId)
        .eq("is_read", false);
    } catch (err) {
      console.error("Erreur lors de la mise à jour des accusés de lecture :", err);
    }
  }, [conversation.id, currentUserId]);

  const decryptMessageRow = async (
    msg: any,
    accessKeyMap: Record<string, any>,
    publicKeysMap: Record<string, any>
  ): Promise<UIMessage> => {
    const accessKey = accessKeyMap[msg.id];
    const senderPubKey = publicKeysMap[msg.sender_id];

    try {
      const senderEcdsaPub =
        senderPubKey?.ecdsa_pub_key || senderPubKey?.ecdsa_pub || null;
      const { text, isValidSignature } = await decryptChatMessage(
        msg.content_encrypted,
        msg.iv,
        msg.signature,
        senderEcdsaPub,
        accessKey?.encrypted_aes_key || null,
        accessKey?.ephemeral_pub || accessKey?.ephemeral_pub_key || null,
        currentUserId
      );
      return {
        ...msg,
        decrypted_content: text,
        is_verified: isValidSignature,
      };
    } catch {
      return {
        ...msg,
        decrypted_content: "🔒 [Message antérieur chiffré avec une ancienne clé d'appareil]",
        is_verified: false,
      };
    }
  };

  const fetchMessages = useCallback(async () => {
    if (!supabase || !conversation.id) return;
    setLoading(true);
    setError(null);
    try {
      if (currentUserId) {
        await ensureUserE2EEKeysReady(supabase, currentUserId);
      }

      // 1. Récupération des messages
      const { data: rawMessages, error: fetchErr } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversation.id)
        .order("created_at", { ascending: true });

      if (fetchErr) throw fetchErr;

      const messageList = rawMessages || [];
      if (messageList.length === 0) {
        setMessages([]);
        setLoading(false);
        return;
      }

      const messageIds = messageList.map((m) => m.id);
      const senderIds = Array.from(new Set(messageList.map((m) => m.sender_id)));

      // 2. Clés d'accès de l'utilisateur connecté
      const { data: accessKeys } = await supabase
        .from("message_access_keys")
        .select("*")
        .in("message_id", messageIds)
        .eq("recipient_id", currentUserId);

      const accessKeyMap: Record<string, any> = {};
      (accessKeys || []).forEach((ak) => {
        accessKeyMap[ak.message_id] = ak;
      });

      // 3. Clés publiques des expéditeurs
      const { data: publicKeys } = await supabase
        .from("user_public_keys")
        .select("user_id, ecdsa_pub_key")
        .in("user_id", senderIds);

      const publicKeysMap: Record<string, any> = {};
      (publicKeys || []).forEach((pk) => {
        publicKeysMap[pk.user_id] = pk;
      });

      // 4. Déchiffrement local
      const decryptedList = await Promise.all(
        messageList.map((m) => decryptMessageRow(m, accessKeyMap, publicKeysMap))
      );

      setMessages(decryptedList);
      setTimeout(() => scrollToBottom(false), 50);
      await markMessagesAsRead();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Erreur de chargement des messages.";
      console.error("Erreur chargement messages :", err);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [conversation.id, currentUserId, markMessagesAsRead, scrollToBottom]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  // Écoute des nouveaux messages Realtime
  useEffect(() => {
    if (!supabase || !conversation.id) return;
    const client = supabase;

    const channel = client
      .channel(`chat-conversation-${conversation.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversation.id}`,
        },
        async (payload) => {
          const newMsg = payload.new as any;
          if (newMsg.sender_id === currentUserId) return;

          // Récupérer la clé publique de l'expéditeur et la clé d'accès avec retry anti-concurrence
          let accessKey = null;
          for (let attempt = 0; attempt < 4; attempt++) {
            const { data } = await client
              .from("message_access_keys")
              .select("*")
              .eq("message_id", newMsg.id)
              .eq("recipient_id", currentUserId)
              .maybeSingle();
            if (data) {
              accessKey = data;
              break;
            }
            if (attempt < 3) {
              await new Promise((r) => setTimeout(r, 250));
            }
          }

          const { data: pk } = await client
            .from("user_public_keys")
            .select("user_id, ecdsa_pub_key")
            .eq("user_id", newMsg.sender_id)
            .maybeSingle();

          const decrypted = await decryptMessageRow(
            newMsg,
            accessKey ? { [newMsg.id]: accessKey } : {},
            pk ? { [pk.user_id]: pk } : {}
          );

          setMessages((prev) => {
            if (prev.some((m) => m.id === decrypted.id)) return prev;
            return [...prev, decrypted];
          });

          markMessagesAsRead();
          setTimeout(() => scrollToBottom(true), 50);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversation.id}`,
        },
        (payload) => {
          const updatedMsg = payload.new as EncryptedMessage;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === updatedMsg.id
                ? { ...msg, is_read: updatedMsg.is_read }
                : msg
            )
          );
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [conversation.id, currentUserId, markMessagesAsRead, scrollToBottom]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanText = inputText.trim();
    if (!cleanText || !supabase) return;

    if (conversation.status === "closed" || conversation.status === "archived") {
      setError("Cette conversation est clôturée ou archivée.");
      return;
    }

    setError(null);
    setInputText(""); // Vidage immédiat pour libérer l'utilisateur

    // 0. Création du message temporaire pour une interface réactive
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const tempMsg: UIMessage = {
      id: tempId,
      conversation_id: conversation.id,
      sender_id: currentUserId,
      sender_role: currentUserRole,
      content_encrypted: "",
      iv: "",
      signature: "",
      created_at: new Date().toISOString(),
      is_read: false,
      decrypted_content: cleanText,
      is_verified: true,
      is_pending: true, // Statut d'attente d'envoi activé
    };

    setMessages((prev) => [...prev, tempMsg]);
    setTimeout(() => scrollToBottom(true), 50);

    // Encapsulation de la logique réseau pure
    const sendLogic = async () => {
      const localKeys = await ensureUserE2EEKeysReady(supabase, currentUserId);
      const recipientIds = new Set<string>([currentUserId, conversation.client_id]);
      if (conversation.agent_id) {
        recipientIds.add(conversation.agent_id);
      }

      const { data: adminRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .in("role", ["admin", "superadmin"]);

      (adminRoles || []).forEach((r) => recipientIds.add(r.user_id));

      const { data: keysData } = await supabase
        .from("user_public_keys")
        .select("user_id, ecdh_pub_key")
        .in("user_id", Array.from(recipientIds));

      const recipients: RecipientKeyData[] = (keysData || [])
        .map((k: any) => ({
          recipientId: k.user_id,
          ecdhPubJwk: k.ecdh_pub_key || k.ecdh_pub,
        }))
        .filter((r) => Boolean(r.recipientId && r.ecdhPubJwk));

      if (
        localKeys?.ecdhPubJwk &&
        !recipients.some((r) => r.recipientId === currentUserId)
      ) {
        recipients.push({
          recipientId: currentUserId,
          ecdhPubJwk: localKeys.ecdhPubJwk,
        });
      }

      const encrypted = await encryptChatMessage(cleanText, recipients, currentUserId);

      const { data: insertedMsg, error: insertErr } = await supabase
        .from("messages")
        .insert({
          conversation_id: conversation.id,
          sender_id: currentUserId,
          sender_role: currentUserRole,
          content_encrypted: encrypted.ciphertext,
          iv: encrypted.iv,
          signature: encrypted.signature,
          is_read: false,
        })
        .select()
        .single();

      if (insertErr) throw insertErr;

      if (encrypted.accessKeys.length > 0) {
        const accessKeyRows = encrypted.accessKeys.map((ak) => ({
          message_id: insertedMsg.id,
          recipient_id: ak.recipientId,
          encrypted_aes_key: ak.encryptedAesKey,
          ephemeral_pub: ak.ephemeralPubKey,
        }));

        const { error: accessKeysInsertErr } = await supabase
          .from("message_access_keys")
          .insert(accessKeyRows);

        if (accessKeysInsertErr) {
          console.warn(
            "[EncryptedChat] Avertissement insertion message_access_keys :",
            accessKeysInsertErr.message
          );
        }
      }

      await supabase
        .from("conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", conversation.id);

      return insertedMsg;
    };

    // Tâche de fond asynchrone persistante (Style WhatsApp)
    (async () => {
      let success = false;
      let attempts = 0;
      
      while (!success) {
        try {
          // Timeout limitant l'appel pour ne pas bloquer infiniment sur des sockets gelés
          const timeoutLogic = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("Timeout d'envoi réseau")), 15000)
          );

          const insertedMsg = await Promise.race([sendLogic(), timeoutLogic]);

          // Si on arrive ici, l'envoi est validé. On remplace le message provisoire et retire le flag 'pending'.
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === tempId
                ? { ...insertedMsg, decrypted_content: cleanText, is_verified: true, is_pending: false }
                : msg
            )
          );
          success = true;
        } catch (err: unknown) {
          attempts++;
          console.warn(`[EncryptedChat] Échec réseau (tentative ${attempts}). Retentative automatique dans 3s...`, err);
          // On attend 3 secondes avant de relancer l'envoi discrètement en arrière-plan
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    })();
  };

  const formatMessageTime = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  };

  return (
    <div className="flex flex-col h-full min-h-[540px] bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
      {/* En-tête */}
      <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-gray-100 flex items-center justify-between bg-white shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#d4af37]/10 flex items-center justify-center text-[#d4af37] font-bold">
            <User className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="font-bold text-sm sm:text-base text-gray-900 leading-tight">
                {partnerName}
              </h3>
              <span title="Chiffrement E2EE & Signature ECC actifs" className="inline-flex items-center">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </span>

              {/* Badge Certifié dans l'en-tête */}
              {!isKycLoading && isClientCertified && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold">
                  <BadgeCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Identité & Tél. Certifiés
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 font-medium truncate max-w-[200px] sm:max-w-xs">
              {conversation.subject}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onStatusChange && isStaff && (
            <button
              onClick={() => onStatusChange(conversation.status === "closed" ? "open" : "closed")}
              className="text-xs px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-50 font-medium text-gray-600"
            >
              {conversation.status === "closed" ? "Rouvrir" : "Clôturer"}
            </button>
          )}
        </div>
      </div>

      {/* BANNIÈRE KYC & CERTIFICATION PRÉ-RÉSERVATION */}
      {!isKycLoading && (
        <div className="shrink-0">
          {isClientCertified ? (
            <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-2 text-emerald-900 text-xs">
              <div className="flex items-center gap-2 font-medium">
                <BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {isStaff
                    ? "Client certifié conforme (Identité & Téléphone validés). Vous pouvez procéder à la réservation et transmettre le RIB MSF."
                    : "Identité et numéro de téléphone certifiés. Vous êtes habilité à recevoir les coordonnées de réservation MSF."}
                </span>
              </div>
              <span className="px-2 py-0.5 bg-emerald-600 text-white font-bold rounded-full text-[10px] uppercase tracking-wider shrink-0">
                Badge Certifié
              </span>
            </div>
          ) : isStaff ? (
            <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2 text-amber-900 text-xs">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Statut KYC Client ({clientKycStatus === "pending" ? "En cours d'examen" : "Non certifié"}) :</strong>{" "}
                  Attendez l'apparition du badge vert avant d'envoyer les informations bancaires MSF ou de valider le premier versement.
                </span>
              </div>
            </div>
          ) : clientKycStatus === "pending" ? (
            <div className="px-4 py-3 bg-blue-50 border-b border-blue-200 flex items-center justify-between gap-3 text-blue-900 text-xs">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600 shrink-0 animate-pulse" />
                <span>
                  <strong>Vérification en cours :</strong> Vos documents et votre numéro de téléphone sont en cours de certification. Votre badge apparaîtra automatiquement ici.
                </span>
              </div>
              <button
                type="button"
                onClick={() => refetchClientKyc()}
                className="px-2.5 py-1 bg-blue-100 hover:bg-blue-200 text-blue-800 font-semibold rounded-lg transition-colors shrink-0"
              >
                Actualiser
              </button>
            </div>
          ) : (
            <div className="px-4 py-3 bg-amber-50/90 border-b border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-amber-950 text-xs">
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <p className="font-bold">
                    Avant de réserver votre bien, merci de nous confirmer votre identité
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    {clientKycStatus === "rejected" && clientRejectionReason
                      ? `Vérification refusée (${clientRejectionReason}). Cliquez sur le bouton pour soumettre à nouveau vos pièces.`
                      : "Certification rapide de votre pièce d'identité et de votre numéro de téléphone requise avant tout échange de coordonnées bancaires avec le comptable."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsKycModalOpen(true)}
                className="whitespace-nowrap px-3.5 py-2 bg-[#0a0f1e] hover:bg-[#16203a] text-[#d4af37] text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer self-end sm:self-auto shrink-0"
              >
                <span>Confirmer mon identité</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="p-2.5 bg-red-50 text-red-700 text-xs border-b border-red-100 text-center font-medium shrink-0">
          {error}
        </div>
      )}

      {/* Zone des messages */}
      <div
        ref={messagesContainerRef}
        className="flex-1 min-h-[300px] overflow-y-auto p-4 sm:p-6 space-y-4 bg-gray-50/50"
      >
        {loading ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-gray-400 gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-[#d4af37]" />
            <span className="text-xs">Déchiffrement des échanges...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-gray-400 gap-2">
            <Lock className="w-8 h-8 text-[#d4af37]" />
            <p className="text-xs text-center font-medium">
              Début de la conversation chiffrée de bout en bout.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.sender_id === currentUserId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 shadow-sm text-sm ${
                    isMe
                      ? "bg-[#0a0f1e] text-white rounded-br-none"
                      : "bg-white text-gray-900 border border-gray-200 rounded-bl-none"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">
                    {msg.decrypted_content}
                  </p>
                  <div
                    className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${
                      isMe ? "text-gray-400" : "text-gray-400"
                    }`}
                  >
                    {msg.is_verified && !msg.is_pending && (
                      <span className="flex items-center text-emerald-500 font-medium mr-1" title="Signature vérifiée">
                        <ShieldCheck className="w-3 h-3 mr-0.5" /> Signé
                      </span>
                    )}
                    <span>{formatMessageTime(msg.created_at)}</span>
                    {isMe && (
                      msg.is_pending ? (
                        <Clock className="w-3.5 h-3.5 text-gray-400" title="En attente d'envoi réseau..." />
                      ) : msg.is_read ? (
                        <CheckCheck className="w-3.5 h-3.5 text-[#d4af37]" title="Lu par le destinataire" />
                      ) : (
                        <Check className="w-3.5 h-3.5 text-gray-400" title="Envoyé" />
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Saisie */}
      <form
        onSubmit={handleSendMessage}
        className="p-3 sm:p-4 bg-white border-t border-gray-100 flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={
            conversation.status === "closed"
              ? "Cette conversation est clôturée."
              : "Écrivez votre message chiffré..."
          }
          disabled={conversation.status === "closed"}
          className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:border-[#d4af37] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!inputText.trim() || conversation.status === "closed"}
          className="bg-[#d4af37] hover:bg-[#c29f30] text-[#0a0f1e] font-bold p-2.5 rounded-xl disabled:opacity-40 transition-colors flex items-center justify-center"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>

      {/* Modale Sumsub WebSDK pour le client */}
      {!isStaff && (
        <KycVerificationModal
          isOpen={isKycModalOpen}
          onClose={() => setIsKycModalOpen(false)}
          onVerificationComplete={() => {
            setIsKycModalOpen(false);
            refetchClientKyc();
          }}
        />
      )}
    </div>
  );
}