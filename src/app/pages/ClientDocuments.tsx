// src/app/pages/ClientDocuments.tsx
import { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import {
  Upload,
  FileArchive,
  Filter,
  Loader2,
  IdCard,
  Coins,
  Landmark,
  FolderOpen,
  Download,
  ShieldCheck,
  CheckCircle2,
  FileCheck2,
  Scale,
  MapPinned,
  ExternalLink,
} from "lucide-react";
import { useSupabaseAuth, supabase } from "../../hooks/useSupabaseAuth";
import { EmptyState } from "../components/EmptyState";
import Breadcrumb from "../components/Breadcrumb";
import { toast } from "sonner";
import type { Document, DocCategory } from "../../types/database.types";
import {
  processDocumentForUpload,
  decryptDocument,
  type RecipientKeyData,
} from "../../utils/crypto/documentCrypto";
import { ensureUserE2EEKeysReady } from "../../utils/crypto/e2ee";

const BUCKET = "msf-private-docs";
const MAX_SIZE_MB = 25;

const safeFilename = (raw: string) => raw.replace(/[^a-zA-Z0-9._\-]/g, "_");
const formatSize = (bytes: number) => {
  if (!bytes) return "0 B";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1_048_576) return (bytes / 1024).toFixed(1) + " Ko";
  return (bytes / 1_048_576).toFixed(1) + " Mo";
};

const ACCEPTED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const CATEGORIES: Record<
  DocCategory,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  identity: { label: "Pièce d'Identité", icon: IdCard },
  finance: { label: "Justificatifs Financiers", icon: Coins },
  land_title: { label: "Documents Fonciers", icon: Landmark },
  other: { label: "Autres Documents", icon: FolderOpen },
};

const OFFICIAL_GUARANTEES = [
  {
    id: "tf-mere",
    title: "Titre Foncier Mère & Certificat de Propriété (Kounda)",
    subtitle: "Garantie d'inattaquabilité et absence de double vente",
    badge: "Vérifié par Notaire",
    icon: Landmark,
    details: [
      "Propriété pleine et entière détenue par Maisons Sans Frontières Congo (MSF)",
      "Purge intégrale des droits coutumiers homologuée",
      "Morcellement individuel enregistré au Domaine et Conservation Foncière",
    ],
  },
  {
    id: "arrete-lotissement",
    title: "Arrêté d'Approbation du Lotissement « Résidences Caraïbes »",
    subtitle: "Conformité au Plan Directeur d'Urbanisme de Pointe-Noire",
    badge: "600 Hectares Autorisés",
    icon: MapPinned,
    details: [
      "Plan cadastral officiel avec numérotation individuelle des lots",
      "Servitudes de voirie, d'eau (SNDE) et d'électricité (E2C) validées",
      "Procès-verbal de bornage contradictoire par géomètre-expert agréé",
    ],
  },
  {
    id: "protocole-notaire",
    title: "Protocole de Sécurisation Notariale Spécial Diaspora",
    subtitle: "Procédure d'acquisition à distance 100% traçable",
    badge: "Protection Acheteur",
    icon: Scale,
    details: [
      "Étape 1 : Sélection du lot & vérification physique sur site par votre proche mandaté",
      "Étape 2 : Signature du contrat de réservation et ouverture du dossier notarial",
      "Étape 3 : Acte authentique de vente et remise du certificat d'enregistrement",
    ],
  },
];

export default function ClientDocuments() {
  const { user: authUser } = useSupabaseAuth();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [docCategory, setDocCategory] = useState<DocCategory>("land_title");
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [isDataLoading, setIsDataLoading] = useState<boolean>(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchDocuments = async (isMounted = true) => {
    if (!authUser || !supabase) return;
    try {
      const { data, error } = await supabase
        .from("documents")
        .select("*")
        .eq("user_id", authUser.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (isMounted) {
        setDocuments(data || []);
      }
    } catch (err) {
      console.error("Erreur de chargement des archives:", err);
    } finally {
      if (isMounted) setIsDataLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    fetchDocuments(isMounted);
    return () => {
      isMounted = false;
    };
  }, [authUser]);

  const handleDownloadLegalSummary = (itemTitle: string) => {
    const content = [
      "====================================================================",
      "          MAISONS SANS FRONTIÈRES CONGO (MSF CONGO)                 ",
      "       DOSSIER DE SÉCURISATION FONCIÈRE — RÉSIDENCES CARAÏBES       ",
      "====================================================================",
      "",
      `Document demandé : ${itemTitle}`,
      `Date d'émission  : ${new Date().toLocaleDateString("fr-FR")}`,
      `Titulaire        : ${authUser?.email || "Investisseur Diaspora"}`,
      "",
      "GARANTIES OFFICIELLES DU PROGRAMME KOUNDA (POINTE-NOIRE) :",
      "1. Foncier titré et immatriculé au nom du promoteur MSF Congo.",
      "2. Bornage physique vérifiable sur place à Kounda (Route CORAF).",
      "3. Délégation de visite autorisée pour tout membre de votre famille",
      "   résidant à Pointe-Noire ou Brazzaville avant engagement financier.",
      "4. Passation des actes de cession par-devant étude notariale.",
      "",
      "Pour recevoir la copie certifiée conforme affectée à votre numéro",
      "de lot précis, cliquez sur « Demander la liasse certifiée WhatsApp »",
      "depuis votre espace client.",
      "====================================================================",
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MSF_Garantie_Fonciere_${safeFilename(itemTitle)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast.success("Fiche de garantie foncière téléchargée.");
  };

  const handleFileUpload = async (file: File) => {
    if (!authUser || !supabase) return;

    if (file.size > MAX_SIZE_MB * 1_048_576) {
      toast.error(`Ce document est trop volumineux (Maximum ${MAX_SIZE_MB} Mo).`);
      return;
    }

    setIsUploading(true);
    setUploadProgress(10);

    try {
      const localKeys = await ensureUserE2EEKeysReady(supabase, authUser.id);

      const { data: clientKey } = await supabase
        .from("user_public_keys")
        .select("ecdh_pub_key")
        .eq("user_id", authUser.id)
        .maybeSingle();

      setUploadProgress(20);

      const { data: adminRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .in("role", ["admin", "superadmin"]);

      // Si le client a déjà été transféré à un agent pour finaliser sa commande,
      // inclure uniquement cet agent en plus des admins et superadmins
      const { data: assignedConvs } = await supabase
        .from("conversations")
        .select("agent_id")
        .eq("client_id", authUser.id)
        .not("agent_id", "is", null);

      const staffIds = new Set<string>();
      (adminRoles || []).forEach((r) => staffIds.add(r.user_id));
      (assignedConvs || []).forEach((c) => {
        if (c.agent_id) staffIds.add(c.agent_id);
      });

      let adminKeys: {
        user_id: string;
        ecdh_pub_key?: JsonWebKey;
        ecdh_pub?: JsonWebKey;
      }[] = [];

      if (staffIds.size > 0) {
        const { data: keys } = await supabase
          .from("user_public_keys")
          .select("user_id, ecdh_pub_key")
          .in("user_id", Array.from(staffIds));
        if (keys) adminKeys = keys;
      }

      const clientPubKey =
        (clientKey as { ecdh_pub_key?: JsonWebKey; ecdh_pub?: JsonWebKey } | null)
          ?.ecdh_pub_key ||
        (clientKey as { ecdh_pub_key?: JsonWebKey; ecdh_pub?: JsonWebKey } | null)
          ?.ecdh_pub ||
        localKeys?.ecdhPubJwk;

      if (!clientPubKey) {
        throw new Error("Impossible d'initialiser votre clé publique de sécurité.");
      }

      const recipients: RecipientKeyData[] = [
        { recipientId: authUser.id, ecdhPubJwk: clientPubKey },
      ];

      adminKeys.forEach((k) => {
        if (k.user_id !== authUser.id) {
          const pubKey = k.ecdh_pub_key || k.ecdh_pub;
          if (pubKey) {
            recipients.push({ recipientId: k.user_id, ecdhPubJwk: pubKey });
          }
        }
      });

      setUploadProgress(30);

      const encrypted = await processDocumentForUpload(file, recipients, authUser.id);
      setUploadProgress(60);

      const fname = safeFilename(file.name);
      const storagePath = `${authUser.id}/${docCategory}/${Date.now()}_${fname}`;

      const { data: stored, error: storeErr } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, encrypted.ciphertextBlob, {
          upsert: false,
          contentType: "application/octet-stream",
        });

      if (storeErr) throw storeErr;
      setUploadProgress(75);

      const { data: newDoc, error: dbErr } = await supabase
        .from("documents")
        .insert({
          user_id: authUser.id,
          name: file.name,
          type: file.type,
          size: String(file.size),
          url: "",
          storage_path: stored.path,
          category: docCategory,
          status: "en_attente",
          iv: encrypted.iv,
          signature: encrypted.signature,
        })
        .select("id")
        .single();

      if (dbErr) throw dbErr;
      setUploadProgress(90);

      const accessKeysRows = encrypted.accessKeys.map((ak) => ({
        document_id: newDoc.id,
        recipient_id: ak.recipientId,
        encrypted_aes_key: ak.encryptedAesKey,
        ephemeral_pub_key: ak.ephemeralPubKey,
      }));

      const { error: keysErr } = await supabase
        .from("document_access_keys")
        .insert(accessKeysRows);
      if (keysErr) throw keysErr;

      setUploadProgress(100);
      toast.success(
        `"${file.name}" a été chiffré, archivé et sécurisé avec succès.`,
      );
      await fetchDocuments(true);

      setTimeout(() => {
        setIsUploading(false);
        setUploadProgress(0);
      }, 1000);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Échec du chiffrement ou du téléversement du document.";
      console.error(err);
      toast.error(message);
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDownload = async (doc: Document) => {
    if (!authUser || !supabase) return;

    if (!doc.iv || !doc.signature || !doc.storage_path) {
      toast.error(
        "Ce document n'a pas été chiffré par le protocole E2EE ou est corrompu.",
      );
      return;
    }

    const toastId = toast.loading("Déchiffrement cryptographique en cours...");

    try {
      const { data: accessKey, error: accessErr } = await supabase
        .from("document_access_keys")
        .select("*")
        .eq("document_id", doc.id)
        .eq("recipient_id", authUser.id)
        .single();

      if (accessErr || !accessKey)
        throw new Error(
          "Clé d'accès introuvable. Vous n'avez pas l'autorisation.",
        );

      const { data: senderKeys, error: senderErr } = await supabase
        .from("user_public_keys")
        .select("ecdsa_pub_key")
        .eq("user_id", doc.user_id)
        .single();

      if (senderErr || !senderKeys)
        throw new Error("Clé publique de l'expéditeur introuvable.");

      const { data: blob, error: downloadErr } = await supabase.storage
        .from(BUCKET)
        .download(doc.storage_path);

      if (downloadErr || !blob)
        throw new Error(
          "Erreur de téléchargement depuis le stockage privé.",
        );

      const senderEcdsa =
        (senderKeys as { ecdsa_pub_key?: JsonWebKey; ecdsa_pub?: JsonWebKey })
          .ecdsa_pub_key ||
        (senderKeys as { ecdsa_pub_key?: JsonWebKey; ecdsa_pub?: JsonWebKey })
          .ecdsa_pub;
      const ephemeralKey =
        (
          accessKey as {
            ephemeral_pub_key?: JsonWebKey;
            ephemeral_pub?: JsonWebKey;
          }
        ).ephemeral_pub_key ||
        (
          accessKey as {
            ephemeral_pub_key?: JsonWebKey;
            ephemeral_pub?: JsonWebKey;
          }
        ).ephemeral_pub;

      if (!senderEcdsa || !ephemeralKey) {
        throw new Error("Paramètres cryptographiques incomplets.");
      }

      const { fileBlob, isValidSignature } = await decryptDocument(
        blob,
        doc.iv,
        doc.signature,
        senderEcdsa,
        accessKey.encrypted_aes_key,
        ephemeralKey,
        authUser.id,
      );

      if (!isValidSignature) {
        toast.error(
          "ALERTE DE SÉCURITÉ : La signature du document est invalide ! Le fichier a été altéré.",
          { id: toastId },
        );
        return;
      }

      const url = URL.createObjectURL(fileBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success("Document vérifié et déchiffré avec succès.", {
        id: toastId,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Échec de l'accès au document.";
      console.error("Échec de déchiffrement:", err);
      toast.error(message, { id: toastId });
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileUpload(file);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileUpload(file);
      e.target.value = "";
    }
  };

  const whatsappLegalUrl = `https://wa.me/33759281752?text=${encodeURIComponent(
    "Bonjour l'équipe MSF Congo, je souhaite recevoir le Dossier de Sécurisation Foncière certifié (Titre Foncier mère Kounda, plan de bornage et coordonnées de l'étude notariale).",
  )}`;

  return (
    <div className="space-y-6 sm:space-y-8 text-[#0a0f1e] w-full max-w-full overflow-hidden">
      <div className="mb-4 sm:mb-6">
        <Breadcrumb
          items={[
            { label: "Dashboard", path: "/client/dashboard" },
            { label: "Sécurisation Foncière & Documents", path: "/client/documents" },
          ]}
        />
        <h1 className="text-2xl sm:text-3xl mt-2 mb-1.5 font-bold tracking-tight">
          Hub de Sécurisation Foncière & <span className="text-[#d4af37]">Coffre-Fort E2EE</span>
        </h1>
        <p className="text-gray-500 text-xs sm:text-sm">
          Vérifiez d'abord les garanties juridiques et notariales de MSF Congo, puis archivez vos actes en toute confidentialité.
        </p>
      </div>

      {/* ══════════════════ HUB DE RÉASSURANCE FONCIÈRE & NOTARIALE (MANQUE N°2) ══════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-br from-[#0a0f1e] via-[#121c36] to-[#1a2942] rounded-2xl p-5 sm:p-7 text-white border border-[#d4af37]/30 shadow-xl"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#d4af37]/20 border border-[#d4af37]/40 text-[#f4e3b2] text-xs font-bold">
              <ShieldCheck className="w-4 h-4 text-[#d4af37]" />
              Garantie Anti-Litige Foncier • Spécial Diaspora
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">
              Dossier de Transparence Juridique — Programme Kounda
            </h2>
            <p className="text-xs sm:text-sm text-gray-300 max-w-2xl">
              Parce que la sécurité du titre foncier est la condition n°1 avant tout investissement au Congo, MSF Congo met à votre disposition les preuves légales de propriété et d'aménagement avant tout versement.
            </p>
          </div>

          <a
            href={whatsappLegalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#d4af37] hover:bg-[#c49f2c] text-[#0a0f1e] font-bold text-xs sm:text-sm rounded-xl transition-all shrink-0 shadow-lg shadow-[#d4af37]/20"
          >
            <FileCheck2 className="w-4 h-4" />
            Demander la liasse certifiée (WhatsApp)
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          {OFFICIAL_GUARANTEES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className="bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl p-4 flex flex-col justify-between transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/30 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-[#d4af37]" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      {item.badge}
                    </span>
                  </div>
                  <h3 className="font-bold text-sm sm:text-base text-white mb-1">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#f4e3b2] mb-3">{item.subtitle}</p>
                  <ul className="space-y-1.5 mb-4">
                    {item.details.map((detail, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs text-gray-300"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownloadLegalSummary(item.title)}
                  className="w-full py-2.5 px-3 bg-white/10 hover:bg-[#d4af37] hover:text-[#0a0f1e] text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors border border-white/15"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger la notice de garantie
                </button>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* ══════════════════ COFFRE-FORT PERSONNEL CHIFFRÉ E2EE ══════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-8">
        {/* Colonne d'ajout */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-1 space-y-6"
        >
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 sm:p-6">
            <h2 className="text-base sm:text-lg font-bold mb-1">
              Déposer un acte ou justificatif
            </h2>
            <p className="text-xs text-gray-500 mb-4">
              Chiffrement militaire AES-GCM 256 bits avant envoi.
            </p>
            <div className="mb-5">
              <label className="text-xs sm:text-sm text-gray-700 font-medium mb-3 flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#d4af37]" />
                Catégorie du document
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
                {(
                  Object.entries(CATEGORIES) as [
                    DocCategory,
                    { label: string; icon: React.ComponentType<{ className?: string }> },
                  ][]
                ).map(([key, cfg]) => {
                  const Icon = cfg.icon;
                  const active = docCategory === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDocCategory(key)}
                      className={`flex flex-col items-center justify-center gap-1.5 p-2.5 sm:p-3 rounded-xl border-2 transition-all text-center h-full min-h-[72px] ${
                        active
                          ? "border-[#d4af37] bg-[#d4af37]/5"
                          : "border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0 ${
                          active ? "text-[#d4af37]" : "text-gray-400"
                        }`}
                      />
                      <span
                        className={`text-[11px] sm:text-xs font-semibold leading-tight ${
                          active ? "text-[#0a0f1e]" : "text-gray-500"
                        }`}
                      >
                        {cfg.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              onClick={() => !isUploading && fileInputRef.current?.click()}
              className={`relative border-2 border-dashed rounded-2xl p-5 sm:p-8 flex flex-col items-center justify-center gap-3 cursor-pointer transition-all ${
                isDragOver
                  ? "border-[#d4af37] bg-[#d4af37]/5"
                  : "border-gray-200 hover:bg-gray-50"
              }`}
            >
              {isUploading ? (
                <div className="flex flex-col items-center py-4 w-full">
                  <Loader2 className="w-8 h-8 text-[#d4af37] animate-spin mb-3" />
                  <p className="text-xs font-bold text-[#d4af37] mb-2">
                    Chiffrement & Transfert... {uploadProgress}%
                  </p>
                  <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-[#d4af37] h-full transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gray-50 rounded-full flex items-center justify-center border border-gray-100 flex-shrink-0">
                    <Upload className="w-5 h-5 text-gray-400" />
                  </div>
                  <div className="text-center">
                    <p className="text-xs sm:text-sm font-bold">
                      Cliquez ou glissez un fichier ici
                    </p>
                    <p className="text-[11px] sm:text-xs text-gray-400 font-medium mt-1">
                      Formats PDF, JPG, PNG (Max {MAX_SIZE_MB}Mo)
                    </p>
                  </div>
                </>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_TYPES.join(",")}
                onChange={handleFileInput}
                className="hidden"
              />
            </div>
          </div>
        </motion.div>

        {/* Archives */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="lg:col-span-2"
        >
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 sm:p-6">
            <h2 className="text-base sm:text-lg font-bold mb-4 sm:mb-6">
              Mes Actes & Archives Personnelles Chiffrées
            </h2>
            {isDataLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-gray-400">
                <Loader2 className="w-6 h-6 animate-spin text-[#d4af37]" />
                <p className="text-xs font-medium">
                  Lecture des archives chiffrées...
                </p>
              </div>
            ) : documents.length === 0 ? (
              <EmptyState
                icon={FileArchive}
                title="Aucun acte personnel archivé"
                description="Vos réservations signées, attestations de bornage et reçus notariés apparaîtront ici."
              />
            ) : (
              <div className="space-y-3">
                {documents.map((doc) => {
                  const catKey = (doc.category as DocCategory) || "other";
                  return (
                    <div
                      key={doc.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-[#d4af37]/40 transition-colors"
                    >
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                        <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white shadow-sm border border-gray-200 rounded-lg flex items-center justify-center flex-shrink-0">
                          <FileArchive className="w-4 h-4 sm:w-5 sm:h-5 text-[#d4af37]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-xs sm:text-sm truncate pr-2">
                            {doc.name}
                          </p>
                          <p className="text-[11px] sm:text-xs text-gray-400 mt-0.5 capitalize font-medium">
                            {CATEGORIES[catKey]?.label || doc.category} •{" "}
                            {formatSize(Number(doc.size) || 0)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-2 border-t sm:border-t-0 pt-2 sm:pt-0 border-gray-200/60">
                        <span
                          className={`px-2.5 py-1 text-[10px] sm:text-[11px] rounded-full font-bold uppercase border flex-shrink-0 ${
                            doc.status === "approuve"
                              ? "bg-green-100 text-green-700 border-green-200"
                              : doc.status === "rejete"
                                ? "bg-red-100 text-red-700 border-red-200"
                                : "bg-blue-100 text-blue-700 border-blue-200"
                          }`}
                        >
                          {doc.status === "approuve"
                            ? "Validé"
                            : doc.status === "rejete"
                              ? "Rejeté"
                              : "En attente"}
                        </span>
                        <button
                          onClick={() => handleDownload(doc)}
                          className="p-1.5 text-gray-400 hover:text-[#d4af37] hover:bg-[#d4af37]/10 rounded-lg transition-colors flex-shrink-0"
                          title="Déchiffrer et télécharger"
                        >
                          <Download className="w-4 h-4 sm:w-5 sm:h-5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}