import { z } from "zod";
const PartSchema = z.union([
  z.object({ type: z.literal("text"), text: z.string().max(120_000) }),
  z.object({ type: z.literal("file"), mediaType: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"]), url: z.string().max(12_000_000).regex(/^data:/), filename: z.string().max(200).optional() }),
  z.object({ type: z.string() }).transform(() => ({ type: "text" as const, text: "" })),
]);
export const ChatInputSchema = z.object({
  model: z.string().optional(),
  messages: z.array(z.object({ id: z.string(), role: z.enum(["user", "assistant"]), parts: z.array(PartSchema).max(30) })).min(1).max(500),
});
export type IncomingMessage = z.infer<typeof ChatInputSchema>["messages"][number];
export function boundedHistory(messages: IncomingMessage[], guest = false): IncomingMessage[] {
  const selected: IncomingMessage[] = [];
  let chars = 0;
  let files = 0;
  for (const message of messages.slice(guest ? -6 : -24).reverse()) {
    const size = message.parts.reduce((sum, part) => sum + (part.type === "text" ? part.text.length : 0), 0);
    const count = message.parts.filter(part => part.type === "file").length;
    if (chars + size > 120_000 || files + count > 5) break;
    chars += size; files += count;
    selected.unshift(message);
  }
  return selected;
}
