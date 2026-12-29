import { supabase } from "@/integrations/supabase/client";

export type Conversation = {
  id: string;
  title: string;
  updated_at: string;
};

export type StoredMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  model_id: string | null;
};

export async function listConversations(): Promise<Conversation[]> {
  const { data, error } = await supabase
    .from("conversations")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createConversation(): Promise<Conversation> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Non connecté");
  const { data, error } = await supabase
    .from("conversations")
    .insert({ user_id: auth.user.id })
    .select("id, title, updated_at")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteConversation(id: string): Promise<void> {
  const { error } = await supabase.from("conversations").delete().eq("id", id);
  if (error) throw error;
}

export async function renameConversation(id: string, title: string): Promise<void> {
  const { error } = await supabase
    .from("conversations")
    .update({ title: title.slice(0, 80) })
    .eq("id", id);
  if (error) throw error;
}

export async function listMessages(conversationId: string): Promise<StoredMessage[]> {
  const { data, error } = await supabase
    .from("messages")
    .select("id, role, content, created_at, model_id")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as StoredMessage[];
}

export async function saveMessage(
  conversationId: string,
  role: "user" | "assistant",
  content: string,
  modelId?: string,
): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Non connecté");
  const { error } = await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, user_id: auth.user.id, role, content, ...(modelId ? { model_id: modelId } : {}) });
  if (error) throw error;
  await supabase
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conversationId);
}
