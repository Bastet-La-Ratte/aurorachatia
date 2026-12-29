import { supabase } from "@/integrations/supabase/client";
import type { PlanTier } from "@/lib/plans";

export type Profile = {
  id: string;
  display_name: string;
  plan: PlanTier;
  ai_name: string;
  ai_tone: string;
  ai_length: string;
  custom_instructions: string;
  chat_model: string;
};

export type Usage = { messages: number; chat_credits: number; images: number; uploads: number };

export async function getProfile(): Promise<Profile> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Non connecté");

  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, plan:plan_tier, ai_name, ai_tone, ai_length, custom_instructions, chat_model")
    .eq("id", auth.user.id)
    .maybeSingle();
  if (error) throw error;

  if (data) return data as Profile;

  const { data: created, error: insertError } = await supabase
    .from("profiles")
    .insert({ id: auth.user.id })
    .select("id, display_name, plan:plan_tier, ai_name, ai_tone, ai_length, custom_instructions, chat_model")
    .single();
  if (insertError) throw insertError;
  return created as Profile;
}

export async function updateProfile(patch: Partial<Omit<Profile, "id">>): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Non connecté");
  const { plan, ...fields } = patch;
  const { error } = await supabase.from("profiles").update({ ...fields, ...(plan ? { plan_tier: plan } : {}) }).eq("id", auth.user.id);
  if (error) throw error;
}

export async function getUsage(): Promise<Usage> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Non connecté");
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("daily_usage")
    .select("messages, chat_credits, images, uploads")
    .eq("user_id", auth.user.id)
    .eq("day", today)
    .maybeSingle();
  if (error) throw error;
  return data ?? { messages: 0, chat_credits: 0, images: 0, uploads: 0 };
}
