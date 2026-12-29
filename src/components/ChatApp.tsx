import { useChat } from "@ai-sdk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  Download,
  FileText,
  Image as ImageIcon,
  Images,
  LogOut,
  MessageSquarePlus,
  PanelLeft,
  Paperclip,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { getProfile, getUsage, updateProfile } from "@/lib/account-db";
import {
  createConversation,
  deleteConversation,
  listConversations,
  listMessages,
  renameConversation,
  saveMessage,
} from "@/lib/chat-db";
import { downloadImage } from "@/lib/download-image";
import {
  DEFAULT_IMAGE_GENERATOR,
  IMAGE_GENERATORS,
  IMAGE_GENERATOR_ORDER,
  type ImageGenerator,
} from "@/lib/image-models";
import { generateImage } from "@/lib/images.functions";
import { CHAT_MODELS, DEFAULT_CHAT_MODEL, canUseChatModel, findChatModel, remainingCredits, type ChatModelId } from "@/lib/chat-models";
import { formatQuota, PLANS } from "@/lib/plans";
import { uploadForAi } from "@/lib/uploads.functions";
import { cn } from "@/lib/utils";


const transport = new DefaultChatTransport({
  api: "/api/chat",
  headers: async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  },
});

function textOf(message: UIMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();
}

const IMAGE_MARKDOWN = /^!\[([^\]]*)\]\((\S+)\)$/;

function parseImageMarkdown(text: string): { alt: string; url: string } | null {
  const match = IMAGE_MARKDOWN.exec(text.trim());
  if (!match) return null;
  return { alt: (match[1] || "Image générée").trim(), url: match[2] as string };
}

type FileAttachment = { filename: string; url: string; size?: number | undefined };

const FILE_MARKDOWN = /^\[file:([^\]]+)\]\((\S+)\)$/;

/** Extracts persisted `[file:name](url)` lines, returning the remaining text. */
function splitAttachments(text: string): { text: string; files: FileAttachment[] } {
  const files: FileAttachment[] = [];
  const kept = text
    .split("\n")
    .filter((line) => {
      const match = FILE_MARKDOWN.exec(line.trim());
      if (!match) return true;
      files.push({ filename: match[1]!.trim(), url: match[2]! });
      return false;
    })
    .join("\n")
    .trim();
  return { text: kept, files };
}

/** Files created by the AI tool during this live stream. */
function toolAttachments(message: UIMessage): FileAttachment[] {
  return message.parts.flatMap((part) => {
    const candidate = part as {
      type: string;
      state?: string;
      output?: { ok?: boolean; url?: string; filename?: string; size?: number };
    };
    if (candidate.type !== "tool-create_file") return [];
    const output = candidate.output;
    if (!output?.ok || !output.url || !output.filename) return [];
    return [{ filename: output.filename, url: output.url, size: output.size }];
  });
}

function formatSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

/** A file the user attached, already checked and read by the server. */
type PendingUpload = { id: string; filename: string } & (
  | { kind: "text"; text: string; truncated: boolean }
  | { kind: "file"; mediaType: string; dataUrl: string }
);

/** Reads a browser file as raw base64 (without the data URL prefix). */
function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.readAsDataURL(file);
  });
}



export function ChatApp({ conversationId }: { conversationId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [input, setInput] = useState("");
  const [imageMode, setImageMode] = useState(false);
  const [imagePending, setImagePending] = useState(false);
  const [imageProgress, setImageProgress] = useState(0);
  const progressTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [chatModel, setChatModel] = useState<ChatModelId>(DEFAULT_CHAT_MODEL);
  const [generator, setGenerator] = useState<ImageGenerator>(DEFAULT_IMAGE_GENERATOR);
  const createImage = useServerFn(generateImage);
  const sendUpload = useServerFn(uploadForAi);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [uploading, setUploading] = useState(false);

  const attachFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(list).slice(0, 5)) {
        try {
          const base64 = await readAsBase64(file);
          const result = await sendUpload({
            data: {
              filename: file.name,
              mediaType: file.type || "application/octet-stream",
              data: base64,
            },
          });
          if (!result.ok) {
            toast.error(result.message);
            continue;
          }
          const id = crypto.randomUUID();
          setPending((previous) => [
            ...previous,
            result.kind === "text"
              ? {
                  id,
                  filename: result.filename,
                  kind: "text",
                  text: result.text,
                  truncated: result.truncated,
                }
              : {
                  id,
                  filename: result.filename,
                  kind: "file",
                  mediaType: result.mediaType,
                  dataUrl: result.dataUrl,
                },
          ]);
        } catch {
          toast.error(`Impossible de lire ${file.name}.`);
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["usage"] });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const stopProgress = () => {
    if (progressTimer.current) clearInterval(progressTimer.current);
    progressTimer.current = null;
  };

  const startProgress = () => {
    stopProgress();
    setImageProgress(2);
    progressTimer.current = setInterval(() => {
      setImageProgress((value) => (value >= 95 ? 95 : value + Math.max(0.4, (96 - value) / 22)));
    }, 220);
  };

  useEffect(() => stopProgress, []);


  const conversations = useQuery({ queryKey: ["conversations"], queryFn: listConversations });
  const profile = useQuery({ queryKey: ["profile"], queryFn: getProfile });
  const usage = useQuery({ queryKey: ["usage"], queryFn: getUsage });
  const modelSave = useMutation({
    mutationFn: (model: ChatModelId) => updateProfile({ chat_model: model }),
    onSuccess: (_data, model) => {
      queryClient.setQueryData(["profile"], (previous: Awaited<ReturnType<typeof getProfile>> | undefined) => previous ? { ...previous, chat_model: model } : previous);
    },
    onError: () => toast.error("Le modèle choisi n’a pas pu être mémorisé."),
  });
  useEffect(() => {
    if (!profile.data || modelSave.isPending) return;
    const selected = findChatModel(profile.data.chat_model);
    setChatModel(selected && canUseChatModel(profile.data.plan, selected) ? selected.id : DEFAULT_CHAT_MODEL);
  }, [profile.data, modelSave.isPending]);
  const history = useQuery({
    queryKey: ["messages", conversationId],
    queryFn: () => listMessages(conversationId),
  });


  const initialMessages = useMemo<UIMessage[]>(
    () =>
      (history.data ?? []).map((row) => ({
        id: row.id,
        role: row.role,
        metadata: { modelId: row.model_id },
        parts: [{ type: "text" as const, text: row.content }],
      })),
    [history.data],
  );

  const { messages, sendMessage, setMessages, status, stop } = useChat({
    id: conversationId,
    messages: initialMessages,
    transport,
    onError: (error) => {
      const message = error.message || "L'IA n'a pas pu répondre.";
      void queryClient.invalidateQueries({ queryKey: ["usage"] });
      toast.error(message);
    },
    onFinish: async ({ message }) => {
      const attachments = toolAttachments(message);
      const content = [
        textOf(message),
        ...attachments.map((file) => `[file:${file.filename}](${file.url})`),
      ]
        .filter(Boolean)
        .join("\n\n");
      if (!content) return;
      try {
        const metadata = message.metadata as { modelId?: string } | undefined;
        await saveMessage(conversationId, "assistant", content, metadata?.modelId);
        await queryClient.invalidateQueries({ queryKey: ["conversations"] });
        await queryClient.invalidateQueries({ queryKey: ["usage"] });
      } catch {
        toast.error("Réponse non sauvegardée.");
      }
    },
  });


  const newChat = useMutation({
    mutationFn: createConversation,
    onSuccess: async (conversation) => {
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      setSidebarOpen(false);
      navigate({ to: "/c/$id", params: { id: conversation.id } });
    },
    onError: () => toast.error("Impossible de créer la discussion."),
  });

  const removeChat = useMutation({
    mutationFn: deleteConversation,
    onSuccess: async (_data, id) => {
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      if (id === conversationId) navigate({ to: "/", replace: true });
    },
  });

  const busy = status === "submitted" || status === "streaming";

  const submit = async (message: PromptInputMessage, event: React.FormEvent) => {
    event.preventDefault();
    const text = (message.text || input).trim();
    if ((!text && pending.length === 0) || busy || imagePending || uploading) return;
    setInput("");

    const isFirst = messages.length === 0;

    const persist = async (role: "user" | "assistant", content: string) => {
      try {
        await saveMessage(conversationId, role, content);
      } catch {
        toast.error("Message non sauvegardé dans l'historique.");
      }
    };

    const titleIfFirst = async () => {
      if (!isFirst) return;
      await renameConversation(conversationId, text || "Fichier joint").catch(() => undefined);
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    };

    if (imageMode) {
      if (text.length > 4000) {
        toast.error("Description trop longue pour une image (4000 caractères max).");
        setInput(text);
        return;
      }
      setMessages([
        ...messages,
        {
          id: crypto.randomUUID(),
          role: "user",
          parts: [{ type: "text" as const, text }],
        },
      ]);
      setImagePending(true);
      startProgress();
      try {
        const result = await createImage({ data: { prompt: text, generator } });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        stopProgress();
        setImageProgress(100);
        const markdown = `![${text.replace(/[[\]]/g, "").replace(/\s+/g, " ").trim()}](${result.url})`;
        await persist("user", text);
        await persist("assistant", markdown);
        setMessages((previous) => [
          ...previous,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            parts: [{ type: "text" as const, text: markdown }],
          },
        ]);
        await titleIfFirst();
        await queryClient.invalidateQueries({ queryKey: ["usage"] });
        await queryClient.invalidateQueries({ queryKey: ["gallery"] });
      } catch {
        toast.error("La génération d'image a échoué.");
      } finally {
        stopProgress();
        setImagePending(false);
        setImageProgress(0);
      }

      return;
    }

    const attached = pending;
    setPending([]);

    const documents = attached
      .filter((item) => item.kind === "text")
      .map((item) =>
        item.kind === "text"
          ? `Fichier joint « ${item.filename} »${item.truncated ? " (contenu tronqué)" : ""} :\n\`\`\`\n${item.text}\n\`\`\``
          : "",
      )
      .join("\n\n");

    const mediaFiles = attached.flatMap((item) =>
      item.kind === "file"
        ? [
            {
              type: "file" as const,
              mediaType: item.mediaType,
              filename: item.filename,
              url: item.dataUrl,
            },
          ]
        : [],
    );

    const prompt = [text || "Analyse le ou les fichiers joints.", documents]
      .filter(Boolean)
      .join("\n\n");

    sendMessage(mediaFiles.length > 0 ? { text: prompt, files: mediaFiles } : { text: prompt }, { body: { model: chatModel } });

    const noted = [
      text,
      ...attached.map((item) => `[joint : ${item.filename}]`),
    ]
      .filter(Boolean)
      .join("\n");
    await persist("user", noted);
    await titleIfFirst();
  };


  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };

  return (
    <div className="app-viewport flex overflow-hidden bg-background text-foreground">
      <aside
        className={cn(
          "mobile-menu-safe fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar transition-transform md:static md:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center gap-2 px-4 py-4">
          <img src={logo} alt="Aurora Chat" width={512} height={512} className="h-7 w-7" />
          <span className="font-display text-base font-semibold tracking-tight">Aurora Chat</span>
        </div>

        <div className="px-3">
          <Button
            className="w-full justify-start gap-2"
            onClick={() => newChat.mutate()}
            disabled={newChat.isPending}
          >
            <MessageSquarePlus />
            Nouvelle discussion
          </Button>
        </div>

        <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-2 pb-4">
          {(conversations.data ?? []).map((conversation) => (
            <div
              key={conversation.id}
              className={cn(
                "group flex items-center rounded-lg text-sm",
                conversation.id === conversationId
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "hover:bg-sidebar-accent/60",
              )}
            >
              <Link
                to="/c/$id"
                params={{ id: conversation.id }}
                onClick={() => setSidebarOpen(false)}
                className="flex-1 truncate px-3 py-2"
              >
                {conversation.title}
              </Link>
              <Button
                variant="ghost"
                size="icon-sm"
                className="mr-1 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:hover)]:opacity-0"
                aria-label="Supprimer la discussion"
                onClick={() => removeChat.mutate(conversation.id)}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </nav>

        <div className="space-y-1 border-t border-sidebar-border p-3">
          {profile.data && (
            <Link
              to="/plans"
              onClick={() => setSidebarOpen(false)}
              className="mb-2 block rounded-lg bg-sidebar-accent/50 px-3 py-2 text-xs"
            >
              <span className="font-semibold">Formule {PLANS[profile.data.plan].name}</span>
              <span className="mt-1 block text-muted-foreground">
                {formatQuota(remainingCredits(PLANS[profile.data.plan].creditsPerDay, usage.data?.chat_credits ?? 0))} crédits restants ·{" "}
                {(usage.data?.images ?? 0).toLocaleString("fr-FR")}/
                {formatQuota(PLANS[profile.data.plan].imagesPerDay)} images ·{" "}
                {(usage.data?.uploads ?? 0).toLocaleString("fr-FR")}/
                {formatQuota(PLANS[profile.data.plan].uploadsPerDay)} fichiers
              </span>
            </Link>
          )}
          <Button variant="ghost" className="w-full justify-start gap-2" asChild>
            <Link to="/images" onClick={() => setSidebarOpen(false)}>
              <Images />
              Galerie d'images
            </Link>
          </Button>
          <Button variant="ghost" className="w-full justify-start gap-2" asChild>
            <Link to="/settings" onClick={() => setSidebarOpen(false)}>
              <Settings />
              Paramètres du compte
            </Link>
          </Button>
          <Button variant="ghost" className="w-full justify-start gap-2" onClick={signOut}>
            <LogOut />
            Se déconnecter
          </Button>
        </div>

      </aside>

      {sidebarOpen && (
        <button
          type="button"
          aria-label="Fermer le menu"
          className="fixed inset-0 z-30 bg-background/70 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-3 md:hidden">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Ouvrir le menu"
            onClick={() => setSidebarOpen(true)}
          >
            <PanelLeft />
          </Button>
          <span className="font-display text-sm font-semibold">Aurora Chat</span>
        </header>

        <Conversation className="min-h-0 flex-1">
          <ConversationContent className="mx-auto w-full max-w-3xl px-4 py-6">
            {messages.length === 0 ? (
              <ConversationEmptyState
                icon={
                  <img
                    src={logo}
                    alt="Aurora Chat"
                    width={512}
                    height={512}
                    className="h-12 w-12"
                  />
                }
                title="Pose ta première question"
                description="Code, rédaction, idées, explications — choisis ton modèle ci-dessous."
              />
            ) : (
              messages.map((message) => {
                const split = splitAttachments(textOf(message));
                const text = split.text;
                const image = parseImageMarkdown(text);
                const files = [...split.files, ...toolAttachments(message)];
                return (
                  <Message from={message.role} key={message.id}>
                    <MessageContent
                      className={cn(
                        "[&_img]:w-full [&_img]:max-w-md [&_img]:rounded-xl [&_img]:border [&_img]:border-border",
                        message.role === "assistant" && "bg-transparent px-0 text-foreground",
                      )}
                    >
                      {message.role === "assistant" && !image && (() => {
                        const id = (message.metadata as { modelId?: string } | undefined)?.modelId;
                        const usedModel = id ? findChatModel(id) : undefined;
                        return usedModel ? <p className="mb-2 text-xs text-muted-foreground">Modèle utilisé : {usedModel.label}</p> : null;
                      })()}
                      {image ? (
                        <figure className="space-y-2">
                          <img
                            src={image.url}
                            alt={image.alt}
                            loading="lazy"
                            className="w-full max-w-md rounded-xl border border-border"
                          />
                          <figcaption className="flex max-w-md items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span className="line-clamp-2">{image.alt}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Télécharger l'image"
                              onClick={() =>
                                downloadImage(image.url, `aurora-${image.alt.slice(0, 40).replace(/\s+/g, "-")}.png`).catch(() =>
                                  toast.error("Téléchargement impossible.")
                                )
                              }
                            >
                              <Download className="size-4" />
                            </Button>
                          </figcaption>
                        </figure>
                      ) : (
                        text && <MessageResponse>{text}</MessageResponse>
                      )}
                      {files.length > 0 && (
                        <div className={cn("space-y-2", text && "mt-3")}>
                          {files.map((file) => (
                            <div
                              key={file.url}
                              className="flex max-w-md items-center gap-3 rounded-xl border border-border bg-card p-3"
                            >
                              <FileText className="size-5 shrink-0 text-primary" />
                              <span className="min-w-0 flex-1 truncate text-sm">
                                {file.filename}
                                {file.size ? (
                                  <span className="ml-2 text-xs text-muted-foreground">
                                    {formatSize(file.size)}
                                  </span>
                                ) : null}
                              </span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Télécharger ${file.filename}`}
                                onClick={() =>
                                  downloadImage(file.url, file.filename).catch(() =>
                                    toast.error("Téléchargement impossible."),
                                  )
                                }
                              >
                                <Download className="size-4" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </MessageContent>
                  </Message>
                );
              })
            )}
            {status === "submitted" && <Shimmer className="text-sm">Réflexion…</Shimmer>}
            {imagePending && (
              <div className="w-full max-w-md space-y-2 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between text-sm">
                  <Shimmer className="text-sm">Création de l'image…</Shimmer>
                  <span
                    className="font-display text-sm font-semibold tabular-nums text-primary"
                    aria-live="polite"
                  >
                    {Math.round(imageProgress)} %
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-valuenow={Math.round(imageProgress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Progression de la génération d'image"
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-200"
                    style={{ width: `${imageProgress}%` }}
                  />
                </div>
              </div>
            )}


          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        <div className="shrink-0 border-t border-border bg-background px-3 py-3 sm:px-4 sm:py-4">
          <div className="mx-auto w-full max-w-3xl">
            <PromptInput onSubmit={submit}>
              {(pending.length > 0 || uploading) && (
                <div className="flex flex-wrap gap-2 px-3 pt-3">
                  {pending.map((item) => (
                    <span
                      key={item.id}
                      className="flex max-w-[220px] items-center gap-2 rounded-lg border border-border bg-muted/60 px-2 py-1 text-xs"
                    >
                      <FileText className="size-3.5 shrink-0 text-primary" />
                      <span className="truncate">{item.filename}</span>
                      <button
                        type="button"
                        aria-label={`Retirer ${item.filename}`}
                        className="text-muted-foreground hover:text-foreground"
                        onClick={() =>
                          setPending((previous) => previous.filter((entry) => entry.id !== item.id))
                        }
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  ))}
                  {uploading && <Shimmer className="text-xs">Lecture du fichier…</Shimmer>}
                </div>
              )}
              <PromptInputTextarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={imageMode ? "Décris l'image à générer…" : "Écris ton message…"}
              />
              <PromptInputFooter className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    aria-hidden="true"
                    tabIndex={-1}
                    onChange={(event) => void attachFiles(event.target.files)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-2"
                    disabled={imageMode || uploading}
                    aria-label="Joindre un fichier"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip />
                    Fichier
                  </Button>
                  <Button
                    type="button"
                    variant={imageMode ? "default" : "ghost"}
                    size="sm"
                    className="gap-2"
                    aria-pressed={imageMode}
                    onClick={() => setImageMode((value) => !value)}
                  >
                    <ImageIcon />
                    Image
                  </Button>
                  {!imageMode && (
                    <Select value={chatModel} onValueChange={(value) => { const model = findChatModel(value); if (model) { setChatModel(model.id); modelSave.mutate(model.id); } }} disabled={busy || !profile.data || modelSave.isPending}>
                      <SelectTrigger className="h-8 w-[220px] max-w-full text-xs" aria-label="Modèle de chat">
                        <SelectValue>{findChatModel(chatModel)?.label} · {findChatModel(chatModel)?.cost} cr.</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {CHAT_MODELS.map(model => (
                          <SelectItem key={model.id} value={model.id} disabled={!canUseChatModel(profile.data?.plan ?? "free", model)}>
                            {model.label} · {model.cost} crédit{model.cost > 1 ? "s" : ""}{model.legacy ? " · Ancien" : ""}{!canUseChatModel(profile.data?.plan ?? "free", model) ? " · Dès Plus" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {imageMode && (
                    <Select
                      value={generator}
                      onValueChange={(value) => { const key = IMAGE_GENERATOR_ORDER.find(key => key === value); if (key) setGenerator(key); }}
                      disabled={imagePending}
                    >
                      <SelectTrigger className="h-8 w-[170px] max-w-full text-xs" aria-label="Générateur d'images">
                        <SelectValue>{IMAGE_GENERATORS[generator].label}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {IMAGE_GENERATOR_ORDER.map((key) => (
                          <SelectItem key={key} value={key}>
                            <span className="flex flex-col">
                              <span>{IMAGE_GENERATORS[key].label}</span>
                              <span className="text-xs text-muted-foreground">
                                {IMAGE_GENERATORS[key].hint}
                              </span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <PromptInputSubmit
                  status={imagePending ? "submitted" : status}
                  disabled={
                    (!input.trim() && pending.length === 0 && !busy) || imagePending || uploading
                  }
                  onClick={busy ? () => stop() : undefined}
                />
              </PromptInputFooter>
            </PromptInput>


            <p className="mt-2 text-center text-xs text-muted-foreground">
              Aurora peut se tromper — vérifie les informations importantes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
