import { useChat } from "@ai-sdk/react";
import { Link } from "@tanstack/react-router";
import { DefaultChatTransport, type UIMessage } from "ai";
import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import logo from "@/assets/logo.png";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";

/** Guest transport: no Authorization header, so the server answers in guest mode. */
const guestTransport = new DefaultChatTransport({ api: "/api/chat" });

function textOf(message: UIMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();
}

/**
 * Account-free chat. Nothing is saved: the conversation lives only in memory and
 * disappears as soon as the page is left or reloaded. No images, no file uploads.
 */
export function GuestChat() {
  const [input, setInput] = useState("");

  const { messages, sendMessage, status } = useChat({
    id: "guest",
    transport: guestTransport,
    onError: () => toast.error("L'IA n'a pas pu répondre. Réessaie."),
  });

  const busy = status === "submitted" || status === "streaming";

  const submit = (message: PromptInputMessage, event: React.FormEvent) => {
    event.preventDefault();
    const text = (message.text || input).trim();
    if (!text || busy) return;
    setInput("");
    sendMessage({ text });
  };

  return (
    <div className="app-viewport flex flex-col overflow-hidden bg-background text-foreground">
      <header className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-3 py-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <img src={logo} alt="Aurora Chat" width={512} height={512} className="h-7 w-7 shrink-0" />
          <span className="truncate font-display text-base font-semibold tracking-tight">
            Aurora Chat
          </span>
          <span className="hidden rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground sm:inline">
            Mode invité
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/auth">Se connecter</Link>
          </Button>
          <Button size="sm" asChild>
            <Link to="/auth">S'inscrire</Link>
          </Button>
        </div>
      </header>

      <Conversation className="mx-auto min-h-0 w-full max-w-3xl flex-1">
        <ConversationContent>
          {messages.length === 0 ? (
            <ConversationEmptyState
              icon={<MessageCircle className="size-8" />}
              title="Discute sans compte"
              description="Rien n'est sauvegardé : la discussion disparaît si tu quittes la page. Crée un compte gratuit pour l'historique, les images et les fichiers."
            />
          ) : (
            messages.map((message) => (
              <Message key={message.id} from={message.role}>
                <MessageContent>
                  <MessageResponse>{textOf(message)}</MessageResponse>
                </MessageContent>
              </Message>
            ))
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="mx-auto w-full max-w-3xl shrink-0 px-4 pb-4">
        <PromptInput onSubmit={submit}>
          <PromptInputTextarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Écris ton message…"
          />
          <PromptInputFooter className="justify-end">
            <PromptInputSubmit status={status} disabled={!input.trim() && !busy} />
          </PromptInputFooter>
        </PromptInput>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Mode invité : mémoire courte, pas d'images ni de fichiers, aucune sauvegarde.{" "}
          <Link to="/auth" className="text-primary hover:underline">
            Créer un compte gratuit
          </Link>
        </p>
      </div>
    </div>
  );
}
