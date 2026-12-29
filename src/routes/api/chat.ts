import { createFileRoute } from "@tanstack/react-router";
import { ChatInputSchema, boundedHistory } from "@/lib/chat-input";
import { DEFAULT_CHAT_MODEL, findChatModel, canUseChatModel } from "@/lib/chat-models";
import { getUserIdFromRequest } from "@/lib/request-auth.server";

export const Route = createFileRoute("/api/chat")({
  server: { handlers: { POST: async ({ request }) => {
    const { buildSystemPrompt, consumeChatCredits, getAiProfile } = await import("@/lib/quota.server");
    const { chatStreamResponse, gatewayErrorMessage } = await import("@/lib/chat-gateway.server");
    try {
      const userId = await getUserIdFromRequest(request);
      if (request.headers.has("authorization") && !userId) return new Response("Session expirée. Reconnecte-toi.", { status: 401 });
      const parsed = ChatInputSchema.safeParse(await request.json());
      if (!parsed.success) return new Response("Message ou pièce jointe invalide ou trop volumineux.", { status: 400 });
      const body = parsed.data;
      if (body.messages.at(-1)?.role !== "user") return new Response("Un message utilisateur est requis.", { status: 400 });
      const model = findChatModel(body.model ?? DEFAULT_CHAT_MODEL);
      if (!model) return new Response("Modèle interdit ou inconnu.", { status: 400 });
      if (!userId && model.id !== DEFAULT_CHAT_MODEL) return new Response("Ce modèle nécessite un compte.", { status: 403 });
      const messages = boundedHistory(body.messages, !userId);
      if (!messages.length) return new Response("Message trop volumineux. Réduis le texte ou les pièces jointes.", { status: 400 });
      if (!userId && messages.some(m => m.parts.some(p => p.type === "file"))) return new Response("Les fichiers nécessitent un compte.", { status: 403 });
      const profile = userId ? await getAiProfile(userId) : null;
      if (userId) {
        if (!canUseChatModel(profile?.plan ?? "free", model)) return new Response("Ce modèle est inclus dès la formule Plus.", { status: 403 });
        const quota = await consumeChatCredits(userId, model.id, model.cost);
        if (!quota.allowed) {
          const message = quota.reason === "rate" ? "Limite de 20 messages par minute atteinte. Réessaie à la prochaine minute." : quota.reason === "model_cap" ? "Plafond de 1 000 messages atteint aujourd'hui pour ce modèle. Choisis un autre modèle." : `Crédits du jour insuffisants : ${Math.max(0, (quota.limit ?? 0) - quota.used)} restants, ${model.cost} nécessaires.`;
          return new Response(message, { status: quota.reason === "rate" ? 429 : 402 });
        }
      }
      const system = buildSystemPrompt(profile) + `
Le modèle réellement utilisé pour cette réponse est ${model.label} (${model.id}). Si on te le demande, donne ce nom exact.` + (userId ? "\nQuand un fichier est demandé, utilise create_file et annonce le résultat sans recopier l'URL." : "\nVisiteur non connecté : mémoire courte, aucune sauvegarde, aucun fichier ni image. Invite à créer un compte si nécessaire.");
      return chatStreamResponse(model, messages, system, userId, request.signal);
    } catch (error) { return new Response(gatewayErrorMessage(error), { status: 500 }); }
  } } },
});
