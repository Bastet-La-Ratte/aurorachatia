import { generateImage as gatewayGenerateImage, GatewayError } from "@lovable.dev/ai-gateway";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { consumeImageQuota } from "@/lib/quota.server";
import type { GenerateImageResult } from "@/lib/images.functions";

import { IMAGE_GENERATORS, type ImageGenerator } from "@/lib/image-models";

const BUCKET = "ai-images";
const TEN_YEARS = 60 * 60 * 24 * 365 * 10;

export async function requestImage(generator: ImageGenerator, prompt: string) {
  switch (generator) {
    case "gpt-image": return gatewayGenerateImage({ model: "openai/gpt-image-2", prompt, size: "1024x1024", quality: "medium", n: 1 });
    case "gpt-flare": return gatewayGenerateImage({ model: "openai/gpt-image-2.5-flare", prompt, size: "1024x1024", quality: "medium", n: 1 });
    case "gpt-sunburst": return gatewayGenerateImage({ model: "openai/gpt-image-2.5-sunburst", prompt, size: "1024x1024", quality: "high", n: 1 });
    case "gpt-flare-26": return gatewayGenerateImage({ model: "openai/gpt-image-2.6-flare", prompt, size: "1024x1024", quality: "medium", n: 1 });
    case "gpt-sunburst-26": return gatewayGenerateImage({ model: "openai/gpt-image-2.6-sunburst", prompt, size: "1024x1024", quality: "high", n: 1 });
    case "gemini-25": return gatewayGenerateImage({ model: "google/gemini-2.5-flash-image", prompt });
    case "gemini": return gatewayGenerateImage({ model: "google/gemini-3.1-flash-image", prompt });
    case "gemini-pro": return gatewayGenerateImage({ model: "google/gemini-3-pro-image", prompt });
    case "gemini-lite": return gatewayGenerateImage({ model: "google/gemini-3.1-flash-lite-image", prompt });
    case "nano-banana": return gatewayGenerateImage({ model: "google/gemini-nano-banana-3", prompt });
  }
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
  generator: ImageGenerator = "gpt-image",
): Promise<GenerateImageResult> {
  const quota = await consumeImageQuota(userId, IMAGE_GENERATORS[generator].tier);
  if (!quota.allowed) {
    return {
      ok: false,
      reason: "quota",
      message: `Quota d'images atteint pour aujourd'hui (${quota.limit} / jour). Passe à une formule supérieure pour en générer plus.`,
    };
  }

  let payload;
  try {
    payload = await requestImage(generator, prompt);
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("[image]", error.code, error.httpStatus, error.ids);
      if (error.code === "rate_limited") return { ok: false, reason: "rate", message: "Trop de demandes. Réessaie plus tard." };
      if (error.code === "payment_required") return { ok: false, reason: "credits", message: "Le crédit IA de l’application est épuisé." };
      if (error.code === "permission_denied") return { ok: false, reason: "error", message: "Ce générateur n’est pas accessible actuellement. Choisis un autre générateur." };
      if (error.remote?.code === "content_filter") return { ok: false, reason: "error", message: "Cette demande a été refusée par la modération." };
    }
    return { ok: false, reason: "error", message: "La génération d’image a échoué. Aucun nouvel essai automatique n’a été lancé." };
  }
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
