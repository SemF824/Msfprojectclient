// supabase/functions/generate-sumsub-token/index.ts
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Cache en mémoire pour éviter d'interroger le Vault Postgres à chaque requête
const secretsCache: Record<string, { value: string; expiresAt: number }> = {};
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

async function getSecretFromVaultOrEnv(supabaseAdmin: any, secretName: string): Promise<string> {
  const now = Date.now();
  if (secretsCache[secretName] && secretsCache[secretName].expiresAt > now) {
    return secretsCache[secretName].value;
  }

  // 1. Tenter la lecture depuis le Vault Supabase (via la fonction get_vault_secret)
  try {
    const { data, error } = await supabaseAdmin.rpc("get_vault_secret", {
      secret_name: secretName,
    });
    if (!error && typeof data === "string" && data.trim().length > 0) {
      secretsCache[secretName] = { value: data.trim(), expiresAt: now + CACHE_TTL_MS };
      return data.trim();
    }
  } catch (_e) {
    // Si la fonction RPC n'est pas trouvée ou échoue, fallback sur l'environnement
  }

  // 2. Fallback sur variable d'environnement si disponible
  const envVal = Deno.env.get(secretName);
  if (envVal) {
    secretsCache[secretName] = { value: envVal, expiresAt: now + CACHE_TTL_MS };
    return envVal;
  }

  return "";
}

async function createSumsubSignature(
  secretKey: string,
  ts: number,
  method: string,
  pathWithQuery: string,
  body = ""
): Promise<string> {
  const encoder = new TextEncoder();
  const dataToSign = `${ts}${method.toUpperCase()}${pathWithQuery}${body}`;

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secretKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    encoder.encode(dataToSign)
  );

  return Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "En-tête Authorization manquant" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    const supabaseClient = createClient(
      supabaseUrl,
      supabaseAnonKey,
      { global: { headers: { Authorization: authHeader } } }
    );

    const {
      data: { user },
      error: authError,
    } = await supabaseClient.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Session utilisateur invalide" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Client admin pour interroger le Vault en toute sécurité
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey);

    const appToken = await getSecretFromVaultOrEnv(supabaseAdmin, "SUMSUB_APP_TOKEN");
    const secretKey = await getSecretFromVaultOrEnv(supabaseAdmin, "SUMSUB_SECRET_KEY");
    const levelName = (await getSecretFromVaultOrEnv(supabaseAdmin, "SUMSUB_LEVEL_NAME")) || "kyc-identity-and-phone";

    if (!appToken || !secretKey) {
      return new Response(
        JSON.stringify({ error: "Clés API Sumsub non configurées dans le Vault Supabase" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const ts = Math.floor(Date.now() / 1000);
    const method = "POST";
    const queryParams = new URLSearchParams({
      userId: user.id,
      levelName,
      ttlInSecs: "1200",
    });
    const pathWithQuery = `/resources/accessTokens?${queryParams.toString()}`;

    const signature = await createSumsubSignature(secretKey, ts, method, pathWithQuery);

    const sumsubResponse = await fetch(`https://api.sumsub.com${pathWithQuery}`, {
      method,
      headers: {
        Accept: "application/json",
        "X-App-Token": appToken,
        "X-App-Access-Sig": signature,
        "X-App-Access-Ts": ts.toString(),
      },
    });

    if (!sumsubResponse.ok) {
      const errText = await sumsubResponse.text();
      console.error("[Sumsub Token Error]", sumsubResponse.status, errText);
      return new Response(
        JSON.stringify({
          error: "Échec de génération du jeton auprès de Sumsub",
          details: errText,
        }),
        {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const tokenPayload = await sumsubResponse.json();

    return new Response(
      JSON.stringify({
        token: tokenPayload.token,
        userId: user.id,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur interne";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
