import { supabase } from "@/integrations/supabase/client";

export type GalleryImage = {
  id: string;
  url: string;
  prompt: string;
  createdAt: string;
  conversationId: string;
};

const IMAGE_MARKDOWN = /!\[([^\]]*)\]\(([^)\s]+)\)/;

export async function listGalleryImages(): Promise<GalleryImage[]> {
  const { data, error } = await supabase
    .from("messages")
    .select("id, content, created_at, conversation_id")
    .eq("role", "assistant")
    .like("content", "!\\[%")
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;

  return (data ?? []).flatMap((row) => {
    const match = IMAGE_MARKDOWN.exec(row.content ?? "");
    if (!match) return [];
    return [
      {
        id: row.id,
        url: match[2] as string,
        prompt: (match[1] || "Image générée").trim(),
        createdAt: row.created_at as string,
        conversationId: row.conversation_id as string,
      },
    ];
  });
}
