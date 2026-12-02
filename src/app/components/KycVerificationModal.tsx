// src/app/components/KycVerificationModal.tsx
import { useState, useEffect } from "react";
import SumsubWebSdk from "@sumsub/websdk-react";
import { X, ShieldAlert, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useKycVerification } from "../../hooks/useKycVerification";

interface KycVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerificationComplete?: () => void;
}

export function KycVerificationModal({
  isOpen,
  onClose,
  onVerificationComplete,
}: KycVerificationModalProps) {
  const { generateAccessToken, refetchStatus } = useKycVerification();
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadToken() {
      if (!isOpen) {
        setAccessToken(null);
        setFetchError(null);
        return;
      }

      setIsLoading(true);
      setFetchError(null);

      try {
        const token = await generateAccessToken();
        if (isMounted) {
          setAccessToken(token);
        }
      } catch (err: unknown) {
        if (isMounted) {
          const message = err instanceof Error ? err.message : "Erreur de chargement Sumsub";
          setFetchError(message);
          toast.error("Impossible d'initialiser le module de certification.");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadToken();

    return () => {
      isMounted = false;
    };
  }, [isOpen, generateAccessToken]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl bg-[#0e1626] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0a0f1e]">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-[#d4af37]" />
            <div>
              <h3 className="text-base font-bold text-white">Certification d'Identité & Téléphone</h3>
              <p className="text-xs text-gray-400">Étape obligatoire avant toute transaction financière</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corps de la modale */}
        <div className="p-4 flex-1 overflow-y-auto">
          {isLoading && (
            <div className="py-20 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-8 h-8 text-[#d4af37] animate-spin" />
              <p className="text-sm text-gray-300">Génération sécurisée de la session de vérification...</p>
            </div>
          )}

          {fetchError && !isLoading && (
            <div className="p-6 text-center space-y-4">
              <div className="inline-flex p-3 rounded-full bg-red-500/10 text-red-400 mb-2">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <p className="text-sm text-red-300">{fetchError}</p>
              <button
                onClick={async () => {
                  setFetchError(null);
                  setIsLoading(true);
                  try {
                    const token = await generateAccessToken();
                    setAccessToken(token);
                  } catch (e: any) {
                    setFetchError(e.message || "Erreur de reconnexion");
                  } finally {
                    setIsLoading(false);
                  }
                }}
                className="px-6 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-sm font-semibold transition-all"
              >
                Réessayer
              </button>
            </div>
          )}

          {accessToken && !isLoading && (
            <div className="rounded-xl overflow-hidden bg-white">
              <SumsubWebSdk
                accessToken={accessToken}
                expirationHandler={generateAccessToken}
                config={{
                  lang: "fr",
                }}
                options={{
                  adaptIframeHeight: true,
                }}
                onMessage={(type: string, payload: unknown) => {
                  // Filtre strict pour désamorcer la pollution de console (resize constant)
                  const ignoredEvents = [
                    "idCheck.onResize",
                    "idCheck.onReady",
                    "idCheck.onInitialized",
                    "idCheck.onStepInitiated",
                    "idCheck.onApplicantLoaded",
                  ];
                  
                  if (!ignoredEvents.includes(type)) {
                    console.log("[Sumsub SDK Event]", type, payload);
                  }
                  
                  if (type === "idCheck.onApplicantSubmitted") {
                    toast.info("Dossier soumis avec succès. Analyse en cours...");
                    refetchStatus();
                  }
                  if (type === "idCheck.onApplicantLoaded") {
                    refetchStatus();
                  }
                }}
                onError={(error: unknown) => {
                  console.error("[Sumsub SDK Error]", error);
                  toast.error("Une anomalie est survenue pendant la vérification.");
                }}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-white/10 bg-[#0a0f1e] flex justify-between items-center text-xs text-gray-400">
          <span>Chiffrement SSL 256 bits conforme norme bancaire</span>
          <button
            onClick={async () => {
              await refetchStatus();
              if (onVerificationComplete) onVerificationComplete();
              onClose();
            }}
            className="px-4 py-2 bg-[#d4af37] text-[#0a0f1e] rounded-lg font-bold hover:bg-[#f4e3b2] transition-colors"
          >
            J'ai terminé
          </button>
        </div>
      </div>
    </div>
  );
}