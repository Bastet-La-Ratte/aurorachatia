import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";

import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { getUserIdFromRequest } from "@/lib/request-auth.server";

const SYSTEM_PROMPT = `Tu es Aurora, un assistant IA généraliste, chaleureux et direct.
- Réponds dans la langue de l'utilisateur (français par défaut).
- Structure les réponses longues avec du markdown (titres courts, listes, blocs de code).
- Sois concret : donne des exemples, du code exécutable, des étapes claires.
- Si tu ne sais pas, dis-le franchement.`;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const userId = await getUserIdFromRequest(request);
        if (!userId) return new Response("Unauthorized", { status: 401 });

        const body = (await request.json()) as { messages?: unknown };
        if (!Array.isArray(body.messages)) {
          return new Response("Messages are required", { status: 400 });
        }

        const key = process.env["LOVABLE_API_KEY"];
        if (!key) return new Response("Missing LOVABLE_API_KEY", { status: 500 });

        const gateway = createLovableAiGatewayProvider(key);
        const messages = body.messages as UIMessage[];

        try {
          const result = streamText({
            model: gateway("google/gemini-3.6-flash"),
            system: SYSTEM_PROMPT,
            messages: await convertToModelMessages(messages),
          });

          return result.toUIMessageStreamResponse({ originalMessages: messages });
        } catch (error) {
          console.error("[chat]", error);
          return new Response("AI request failed", { status: 500 });
        }
      },
    },
  },
});
