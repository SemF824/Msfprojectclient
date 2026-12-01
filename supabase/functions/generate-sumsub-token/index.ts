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

function sanitizeSecret(raw: string): string {
  return raw.trim().replace(/^["']|["']$/g, "");
}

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
      const cleaned = sanitizeSecret(data);
      secretsCache[secretName] = { value: cleaned, expiresAt: now + CACHE_TTL_MS };
      return cleaned;
    }
  } catch (_e) {
    // Si la fonction RPC n'est pas trouvée ou échoue, fallback sur l'environnement
  }

  // 2. Fallback sur variable d'environnement si disponible
  const envVal = Deno.env.get(secretName);
  if (envVal && envVal.trim().length > 0) {
    const cleaned = sanitizeSecret(envVal);
    secretsCache[secretName] = { value: cleaned, expiresAt: now + CACHE_TTL_MS };
    return cleaned;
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

async function requestSumsubSdkToken(
  appToken: string,
  secretKey: string,
  userId: string,
  userEmail: string | undefined,
  levelName: string
): Promise<{ ok: boolean; status: number; token?: string; errorText?: string }> {
  const ts = Math.floor(Date.now() / 1000);
  const method = "POST";
  const path = "/resources/accessTokens/sdk";
  const bodyObj: Record<string, unknown> = {
    userId,
    levelName,
    ttlInSecs: 1200,
  };
  if (userEmail) {
    bodyObj.applicantIdentifiers = { email: userEmail };
  }
  const bodyStr = JSON.stringify(bodyObj);

  const signature = await createSumsubSignature(secretKey, ts, method, path, bodyStr);

  const response = await fetch(`https://api.sumsub.com${path}`, {
    method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-App-Token": appToken,
      "X-App-Access-Sig": signature,
      "X-App-Access-Ts": ts.toString(),
    },
    body: bodyStr,
  });

  if (!response.ok) {
    const errText = await response.text();
    return { ok: false, status: response.status, errorText: errText };
  }

  const payload = await response.json();
  return { ok: true, status: response.status, token: payload.token };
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
    const configuredLevel = await getSecretFromVaultOrEnv(supabaseAdmin, "SUMSUB_LEVEL_NAME");

    if (!appToken || !secretKey) {
      return new Response(
        JSON.stringify({
          error: "Clés API Sumsub non configurées dans le Vault Supabase",
          details: "Vérifiez SUMSUB_APP_TOKEN et SUMSUB_SECRET_KEY dans vault.secrets.",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Liste ordonnée des niveaux KYC à tenter (le niveau configuré, puis les standards Sumsub)
    const candidateLevels = Array.from(
      new Set(
        [configuredLevel, "kyc-identity-and-phone", "basic-kyc-level"].filter(
          (lvl): lvl is string => Boolean(lvl && lvl.trim().length > 0)
        )
      )
    );

    let lastErrorText = "";
    let lastStatus = 502;

    for (const levelName of candidateLevels) {
      const attempt = await requestSumsubSdkToken(
        appToken,
        secretKey,
        user.id,
        user.email,
        levelName
      );

      if (attempt.ok && attempt.token) {
        return new Response(
          JSON.stringify({
            token: attempt.token,
            userId: user.id,
            levelName,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      lastStatus = attempt.status;
      lastErrorText = attempt.errorText || "Erreur inconnue Sumsub";
      console.error(`[Sumsub Token Error] Level="${levelName}" Status=${attempt.status}:`, lastErrorText);

      // Si l'erreur est 401/403 (App Token ou signature invalide), inutile de tester un autre levelName
      if (attempt.status === 401 || attempt.status === 403) {
        break;
      }
    }

    return new Response(
      JSON.stringify({
        error: `Échec Sumsub (HTTP ${lastStatus})`,
        details: lastErrorText,
      }),
      {
        status: 502,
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