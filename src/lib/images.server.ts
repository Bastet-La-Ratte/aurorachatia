import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { consumeQuota } from "@/lib/quota.server";
import type { GenerateImageResult } from "@/lib/images.functions";

import { IMAGE_GENERATORS, type ImageGenerator } from "@/lib/image-models";

const BUCKET = "ai-images";
const TEN_YEARS = 60 * 60 * 24 * 365 * 10;

function requestBody(generator: ImageGenerator, prompt: string) {
  const model = IMAGE_GENERATORS[generator].id;
  if (generator === "gemini") {
    return {
      model,
      messages: [{ role: "user", content: prompt }],
      modalities: ["image", "text"],
    };
  }
  return { model, prompt, size: "1024x1024", quality: "medium", n: 1 };
}


function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function runImageGeneration(
  userId: string,
  prompt: string,
): Promise<GenerateImageResult> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) return { ok: false, reason: "error", message: "Configuration IA manquante." };

  const quota = await consumeQuota(userId, "image");
  if (!quota.allowed) {
    return {
      ok: false,
      reason: "quota",
      message: `Quota d'images atteint pour aujourd'hui (${quota.limit} / jour). Passe à une formule supérieure pour en générer plus.`,
    };
  }

  const response = await fetch("https://ai.gateway.lovable.dev/v1/images/generations", {
    method: "POST",
    headers: { "content-type": "application/json", "Lovable-API-Key": key },
    body: JSON.stringify({
      model: MODEL,
      prompt,
      size: "1024x1024",
      quality: "medium",
      n: 1,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    console.error("[image]", response.status, text.slice(0, 500));
    if (response.status === 429) {
      return { ok: false, reason: "rate", message: "Trop de demandes, réessaie dans un instant." };
    }
    if (response.status === 402 || response.status === 403) {
      return {
        ok: false,
        reason: "credits",
        message: "Le crédit IA de l'application est épuisé pour la génération d'images.",
      };
    }
    if (text.includes("content_policy_violation") || text.includes("moderation_blocked")) {
      return {
        ok: false,
        reason: "error",
        message:
          "Cette demande a été refusée par la modération (personnages ou personnes protégés). Reformule avec une description générique.",
      };
    }
    return { ok: false, reason: "error", message: "La génération d'image a échoué." };
  }

  const payload = (await response.json()) as {
    data?: { b64_json?: string; url?: string }[];
  };
  const first = payload.data?.[0];
  if (!first?.b64_json) {
    if (first?.url) return { ok: true, url: first.url, used: quota.used, limit: quota.limit };
    return { ok: false, reason: "error", message: "Aucune image renvoyée par l'IA." };
  }

  const path = `${userId}/${crypto.randomUUID()}.png`;
  const { error: uploadError } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, decodeBase64(first.b64_json), { contentType: "image/png" });
  if (uploadError) {
    console.error("[image upload]", uploadError);
    return { ok: false, reason: "error", message: "Impossible d'enregistrer l'image." };
  }

  const { data: signed, error: signError } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUrl(path, TEN_YEARS);
  if (signError || !signed?.signedUrl) {
    return { ok: false, reason: "error", message: "Impossible de partager l'image." };
  }

  return { ok: true, url: signed.signedUrl, used: quota.used, limit: quota.limit };
}
