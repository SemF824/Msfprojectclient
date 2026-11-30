// src/app/components/KycPaymentGuard.tsx
import React, { useState } from "react";
import { ShieldAlert, CheckCircle2, Lock } from "lucide-react";
import { useKycVerification } from "../../hooks/useKycVerification";
import { KycVerificationModal } from "./KycVerificationModal";

interface KycPaymentGuardProps {
  children: (props: { canPay: boolean; openVerification: () => void }) => React.ReactNode;
  onPaymentAttemptBlocked?: () => void;
}

export function KycPaymentGuard({ children, onPaymentAttemptBlocked }: KycPaymentGuardProps) {
  const { isReadyForPayment, kycStatus, phoneVerified, isLoading } = useKycVerification();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleOpenVerification = () => {
    if (onPaymentAttemptBlocked && !isReadyForPayment) {
      onPaymentAttemptBlocked();
    }
    setIsModalOpen(true);
  };

  return (
    <div className="w-full">
      {/* Affichage d'un bandeau informatif si non conforme */}
      {!isLoading && !isReadyForPayment && (
        <div className="mb-4 p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>
              Paiement sous séquestre : conformité requise (Identité :{" "}
              <strong>{kycStatus === "approved" ? "Validée" : "À certifier"}</strong> | Téléphone :{" "}
              <strong>{phoneVerified ? "Vérifié" : "Non certifié"}</strong>).
            </span>
          </div>
          <button
            type="button"
            onClick={handleOpenVerification}
            className="px-3 py-1.5 bg-amber-400 text-black font-bold rounded-lg hover:bg-amber-300 transition-colors flex-shrink-0"
          >
            Certifier
          </button>
        </div>
      )}

      {children({
        canPay: isReadyForPayment,
        openVerification: handleOpenVerification,
      })}

      <KycVerificationModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  );
}