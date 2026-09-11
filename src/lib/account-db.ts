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
};

export type Usage = { messages: number; images: number; uploads: number };

export async function getProfile(): Promise<Profile> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Non connecté");

  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, plan, ai_name, ai_tone, ai_length, custom_instructions")
    .eq("id", auth.user.id)
    .maybeSingle();
  if (error) throw error;

  if (data) return data as Profile;

  const { data: created, error: insertError } = await supabase
    .from("profiles")
    .insert({ id: auth.user.id })
    .select("id, display_name, plan, ai_name, ai_tone, ai_length, custom_instructions")
    .single();
  if (insertError) throw insertError;
  return created as Profile;
}

export async function updateProfile(patch: Partial<Omit<Profile, "id">>): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Non connecté");
  const { error } = await supabase.from("profiles").update(patch).eq("id", auth.user.id);
  if (error) throw error;
}

export async function getUsage(): Promise<Usage> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Non connecté");
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("daily_usage")
    .select("messages, images, uploads")
    .eq("user_id", auth.user.id)
    .eq("day", today)
    .maybeSingle();
  if (error) throw error;
  return data ?? { messages: 0, images: 0, uploads: 0 };
}
