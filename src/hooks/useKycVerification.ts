// src/hooks/useKycVerification.ts
import { useState, useCallback, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase, useSupabaseAuth } from "./useSupabaseAuth";
import type { KycStatusType } from "../types/database.types";

export interface KycCheckResult {
  isReadyForPayment: boolean;
  kycStatus: KycStatusType;
  phoneVerified: boolean;
  verifiedAt?: string | null;
  rejectionReason?: string | null;
  isLoading: boolean;
  refetchStatus: () => Promise<void>;
  generateAccessToken: () => Promise<string>;
}

interface EdgeFunctionErrorPayload {
  error?: string;
  details?: string;
}

export function useKycVerification(targetUserId?: string): KycCheckResult {
  const { user } = useSupabaseAuth();
  const queryClient = useQueryClient();
  const [isGeneratingToken, setIsGeneratingToken] = useState(false);
  const instanceIdRef = useRef<string>(
    Math.random().toString(36).substring(2, 10)
  );

  const effectiveUserId = targetUserId || user?.id;

  const { data: profileKyc, isLoading, refetch } = useQuery({
    queryKey: ["user_kyc_status", effectiveUserId],
    queryFn: async () => {
      if (!effectiveUserId || !supabase) {
        return {
          kyc_status: "not_started" as KycStatusType,
          phone_verified: false,
          kyc_verified_at: null,
          kyc_rejection_reason: null,
        };
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("kyc_status, phone_verified, kyc_verified_at, kyc_rejection_reason")
        .eq("id", effectiveUserId)
        .maybeSingle();

      if (error) {
        console.error("Erreur lecture statut KYC:", error);
        return {
          kyc_status: "not_started" as KycStatusType,
          phone_verified: false,
          kyc_verified_at: null,
          kyc_rejection_reason: null,
        };
      }

      return {
        kyc_status: (data?.kyc_status || "not_started") as KycStatusType,
        phone_verified: Boolean(data?.phone_verified),
        kyc_verified_at: data?.kyc_verified_at || null,
        kyc_rejection_reason: data?.kyc_rejection_reason || null,
      };
    },
    enabled: Boolean(effectiveUserId),
    staleTime: 1000 * 15,
  });

  const refetchRef = useRef(refetch);
  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  // Synchronisation Realtime dès que le webhook Sumsub met à jour la ligne dans `profiles`
  useEffect(() => {
    if (!supabase || !effectiveUserId) return;
    const client = supabase;
    const channelName = `kyc-profile-watch-${effectiveUserId}-${instanceIdRef.current}`;

    const channel = client
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${effectiveUserId}`,
        },
        () => {
          refetchRef.current();
          queryClient.invalidateQueries({
            queryKey: ["user_kyc_status", effectiveUserId],
          });
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [effectiveUserId, queryClient]);

  const generateAccessToken = useCallback(async (): Promise<string> => {
    if (!supabase || !user) {
      throw new Error("Utilisateur non authentifié.");
    }

    setIsGeneratingToken(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      if (!token) {
        throw new Error("Session invalide ou expirée.");
      }

      const { data, error } = await supabase.functions.invoke("generate-sumsub-token", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (error) {
        let detailedMessage = error.message || "Impossible de générer le jeton Sumsub.";
        if ("context" in error && error.context instanceof Response) {
          try {
            const payload = (await error.context.clone().json()) as EdgeFunctionErrorPayload;
            if (payload.error && payload.details) {
              detailedMessage = `${payload.error} : ${payload.details}`;
            } else if (payload.error) {
              detailedMessage = payload.error;
            }
          } catch {
            try {
              const rawText = await error.context.clone().text();
              if (rawText.trim().length > 0) {
                detailedMessage = `Erreur serveur (${error.context.status}) : ${rawText.slice(0, 200)}`;
              }
            } catch {
              // Conserver le message par défaut
            }
          }
        }
        console.error("[KYC Token Error]", detailedMessage);
        throw new Error(detailedMessage);
      }

      if (!data?.token) {
        throw new Error("Jeton de vérification manquant dans la réponse.");
      }

      return data.token as string;
    } finally {
      setIsGeneratingToken(false);
    }
  }, [user]);

  const refetchStatus = useCallback(async () => {
    await refetch();
    await queryClient.invalidateQueries({ queryKey: ["user_kyc_status", effectiveUserId] });
  }, [refetch, queryClient, effectiveUserId]);

  const kycStatus = profileKyc?.kyc_status ?? "not_started";
  const phoneVerified = profileKyc?.phone_verified ?? false;
  const isReadyForPayment = kycStatus === "approved" && phoneVerified === true;

  return {
    isReadyForPayment,
    kycStatus,
    phoneVerified,
    verifiedAt: profileKyc?.kyc_verified_at,
    rejectionReason: profileKyc?.kyc_rejection_reason,
    isLoading: isLoading || isGeneratingToken,
    refetchStatus,
    generateAccessToken,
  };
}