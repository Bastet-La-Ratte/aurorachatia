import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { ChatApp } from "@/components/ChatApp";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/c/$id")({
  head: () => ({
    meta: [
      { title: "Discussion — Aurora Chat" },
      {
        name: "description",
        content:
          "Reprends ta discussion avec Aurora : historique sauvegardé et messages illimités.",
      },
      { property: "og:title", content: "Discussion — Aurora Chat" },
      {
        property: "og:description",
        content: "Historique de conversation sauvegardé, réponses IA en streaming.",
      },
    ],
  }),
  component: ChatRoute,
});

function ChatRoute() {
  const { id } = Route.useParams();
  const { session, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/auth", replace: true });
  }, [loading, session, navigate]);

  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Shimmer className="text-sm">Chargement…</Shimmer>
      </div>
    );
  }

  return <ChatApp conversationId={id} />;
}
