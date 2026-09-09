import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, stepCountIs, streamText, tool, type UIMessage } from "ai";
import { z } from "zod";

import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { buildSystemPrompt, consumeQuota, getAiProfile } from "@/lib/quota.server";
import { getUserIdFromRequest } from "@/lib/request-auth.server";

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

        const quota = await consumeQuota(userId, "message");
        if (!quota.allowed) {
          return new Response(
            JSON.stringify({
              error: "quota",
              message: `Tu as atteint ta limite de ${quota.limit} messages pour aujourd'hui.`,
            }),
            { status: 402, headers: { "content-type": "application/json" } },
          );
        }

        const profile = await getAiProfile(userId);
        const gateway = createLovableAiGatewayProvider(key);
        const messages = body.messages as UIMessage[];

        try {
          const result = streamText({
            model: gateway(quota.plan === "free" ? "google/gemini-3.6-flash" : "google/gemini-3.7-flash"),
            system: buildSystemPrompt(profile),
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
