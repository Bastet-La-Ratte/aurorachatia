import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { PlanTier } from "@/lib/plans";

export type QuotaResult = {
  allowed: boolean;
  used: number;
  limit: number | null;
  plan: PlanTier;
};

/** Atomically checks and increments the daily quota for a user. */
export async function consumeQuota(
  userId: string,
  kind: "message" | "image" | "upload",
): Promise<QuotaResult> {
  const { data, error } = await supabaseAdmin.rpc("consume_quota", {
    _user_id: userId,
    _kind: kind,
  });
  if (error) throw error;
  return data as unknown as QuotaResult;
}

export type AiProfile = {
  ai_name: string;
  ai_tone: string;
  ai_length: string;
  custom_instructions: string;
  display_name: string;
  plan: PlanTier;
};

export async function getAiProfile(userId: string): Promise<AiProfile | null> {
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("ai_name, ai_tone, ai_length, custom_instructions, display_name, plan:plan_tier")
    .eq("id", userId)
    .maybeSingle();
  return (data as AiProfile | null) ?? null;
}

const TONES: Record<string, string> = {
  equilibre: "Adopte un ton naturel, clair et équilibré.",
  amical: "Adopte un ton amical, chaleureux et encourageant.",
  direct: "Va droit au but, sans préambule ni formule de politesse inutile.",
  expert: "Adopte un ton expert et technique, avec le vocabulaire précis du domaine.",
  pedagogue: "Explique comme un professeur : étape par étape, avec des analogies simples.",
  humour: "Garde un ton léger et glisse un peu d'humour, sans nuire à la clarté.",
};

const LENGTHS: Record<string, string> = {
  court: "Réponds de façon très concise (quelques phrases maximum quand c'est possible).",
  moyen: "Réponds avec une longueur équilibrée.",
  detaille: "Développe tes réponses avec des détails, des exemples et du contexte.",
};

export function buildSystemPrompt(profile: AiProfile | null): string {
  const name = profile?.ai_name?.trim() || "Aurora";
  const lines = [
    `Tu es ${name}, un assistant IA généraliste.`,
    TONES[profile?.ai_tone ?? "equilibre"] ?? TONES["equilibre"]!,
    LENGTHS[profile?.ai_length ?? "moyen"] ?? LENGTHS["moyen"]!,
    "Réponds dans la langue de l'utilisateur (français par défaut).",
    "Structure les réponses longues avec du markdown (titres courts, listes, blocs de code).",
    "Si tu ne sais pas, dis-le franchement.",
  ];
  if (profile?.display_name?.trim()) {
    lines.push(`L'utilisateur s'appelle ${profile.display_name.trim()}.`);
  }
  if (profile?.custom_instructions?.trim()) {
    lines.push(
      `Instructions personnalisées de l'utilisateur, à respecter en priorité :\n${profile.custom_instructions.trim()}`,
    );
  }
  return lines.join("\n");
}

export type ChatQuotaResult = QuotaResult & { reason: "ok" | "credits" | "rate" | "model_cap" };
export async function consumeChatCredits(userId: string, model: string, cost: number): Promise<ChatQuotaResult> {
  const { data, error } = await supabaseAdmin.rpc("consume_chat_credits", { _user_id: userId, _model: model, _cost: cost });
  if (error) throw error;
  return data as unknown as ChatQuotaResult;
}
export async function consumeImageQuota(userId: string, tier: "fast" | "standard" | "hd"): Promise<QuotaResult> {
  const { data, error } = await supabaseAdmin.rpc("consume_image_quota", { _user_id: userId, _tier: tier });
  if (error) throw error;
  return data as unknown as QuotaResult;
}
