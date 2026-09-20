import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { Shimmer } from "@/components/ai-elements/shimmer";
import { GuestChat } from "@/components/GuestChat";

import { useAuth } from "@/hooks/useAuth";
import { createConversation, listConversations, listMessages } from "@/lib/chat-db";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Aurora Chat — l'IA sans limite, sans vérification d'e-mail" },
      {
        name: "description",
        content:
          "Aurora Chat : un assistant IA façon ChatGPT. Compte instantané sans vérification d'e-mail, messages illimités, historique de discussions sauvegardé.",
      },
      { property: "og:title", content: "Aurora Chat — l'IA sans limite" },
      {
        property: "og:description",
        content: "Compte instantané, messages illimités, historique sauvegardé.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);

  useEffect(() => {
    if (loading || !session || started.current) return;
    started.current = true;

    (async () => {
      const conversations = await listConversations();
      const latest = conversations[0];
      if (latest) {
        const messages = await listMessages(latest.id);
        if (messages.length === 0) {
          navigate({ to: "/c/$id", params: { id: latest.id }, replace: true });
          return;
        }
      }
      const created = await createConversation();
      navigate({ to: "/c/$id", params: { id: created.id }, replace: true });
    })().catch(() => {
      started.current = false;
    });
  }, [loading, session, navigate]);

  if (!loading && !session) return <GuestChat />;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background">
      <h1 className="sr-only">Aurora Chat</h1>
      <Shimmer className="text-sm">Préparation de ta discussion…</Shimmer>
    </main>
  );
}

