// supabase/functions/sumsub-webhook/index.ts
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-payload-digest, x-payload-digest-alg",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface SumsubWebhookPayload {
  applicantId: string;
  inspectionId?: string;
  applicantType?: string;
  correlationId?: string;
  externalUserId: string; // ID utilisateur Supabase (auth.uid)
  levelName?: string;
  type: "applicantCreated" | "applicantPending" | "applicantReviewed";
  sandboxMode?: boolean;
  reviewResult?: {
    reviewAnswer: "GREEN" | "RED";
    rejectLabels?: string[];
    reviewRejectType?: string;
  };
  reviewStatus: "init" | "pending" | "completed";
  createdAtMs?: string;
  clientId?: string;
}

// Cache en mémoire pour le secret du Webhook
let cachedWebhookSecret: { value: string; expiresAt: number } | null = null;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

async function getWebhookSecret(supabaseAdmin: any): Promise<string> {
  const now = Date.now();
  if (cachedWebhookSecret && cachedWebhookSecret.expiresAt > now) {
    return cachedWebhookSecret.value;
  }

  // 1. Lecture prioritaire depuis le Vault Supabase
  try {
    const { data, error } = await supabaseAdmin.rpc("get_vault_secret", {
      secret_name: "SUMSUB_WEBHOOK_SECRET",
    });
    if (!error && typeof data === "string" && data.trim().length > 0) {
      cachedWebhookSecret = { value: data.trim(), expiresAt: now + CACHE_TTL_MS };
      return data.trim();
    }
  } catch (_e) {
    // Fallback si RPC indisponible
  }

  // 2. Fallback sur l'environnement
  const envVal = Deno.env.get("SUMSUB_WEBHOOK_SECRET");
  if (envVal) {
    cachedWebhookSecret = { value: envVal, expiresAt: now + CACHE_TTL_MS };
    return envVal;
  }

  return "";
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Client Supabase avec le rôle Service Role pour bypasser les restrictions RLS et lire le Vault
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const webhookSecret = await getWebhookSecret(supabaseAdmin);
    if (!webhookSecret) {
      return new Response(JSON.stringify({ error: "Clé secrète Webhook non trouvée dans le Vault Supabase" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const rawBody = await req.text();
    const digestHeader = req.headers.get("x-payload-digest");

    if (!digestHeader) {
      return new Response(JSON.stringify({ error: "Signature de webhook absente" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validation cryptographique HMAC-SHA256 du webhook
    const encoder = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(webhookSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const signatureBuffer = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(rawBody));
    const calculatedDigest = Array.from(new Uint8Array(signatureBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    if (calculatedDigest.toLowerCase() !== digestHeader.toLowerCase()) {
      return new Response(JSON.stringify({ error: "Signature de webhook invalide" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload: SumsubWebhookPayload = JSON.parse(rawBody);
    const userId = payload.externalUserId;

    if (!userId) {
      return new Response(JSON.stringify({ ok: true, message: "Événement ignoré (pas d'externalUserId)" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let kycStatus: "not_started" | "pending" | "approved" | "rejected" = "not_started";
    let isPhoneVerified = false;

    if (payload.type === "applicantCreated") {
      kycStatus = "pending";
    } else if (payload.type === "applicantPending") {
      kycStatus = "pending";
    } else if (payload.type === "applicantReviewed") {
      if (payload.reviewResult?.reviewAnswer === "GREEN") {
        kycStatus = "approved";
        isPhoneVerified = true; // Le niveau configuré exige identité + OTP SMS
      } else {
        kycStatus = "rejected";
        isPhoneVerified = false;
      }
    }

    const updateData: Record<string, any> = {
      kyc_status: kycStatus,
      sumsub_applicant_id: payload.applicantId,
      updated_at: new Date().toISOString(),
    };

    if (kycStatus === "approved") {
      updateData.phone_verified = isPhoneVerified;
      updateData.kyc_verified_at = new Date().toISOString();
      updateData.kyc_rejection_reason = null;
    } else if (kycStatus === "rejected") {
      updateData.kyc_rejection_reason = payload.reviewResult?.rejectLabels?.join(", ") || "Vérification non concluante";
    }

    const { error: dbError } = await supabaseAdmin
      .from("profiles")
      .update(updateData)
      .eq("id", userId);

    if (dbError) {
      throw new Error(`Erreur Supabase: ${dbError.message}`);
    }

    return new Response(JSON.stringify({ success: true, status: kycStatus }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur interne";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});