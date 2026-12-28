import { streamResponse, streamMessage, streamChatCompletion, GatewayError, type ResponsesInputItem, type MessagesRequest, type GeminiChatMessage } from "@lovable.dev/ai-gateway";
import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { z } from "zod";
import type { ChatModel } from "./chat-models";
import type { IncomingMessage } from "./chat-input";

const fileInput = z.object({ filename: z.string().min(1).max(200), files: z.array(z.object({ path: z.string().min(1).max(200), content: z.string().max(1_000_000) })).min(1).max(20) });
const parameters = { type: "object", properties: { filename: { type: "string" }, files: { type: "array", items: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"], additionalProperties: false } } }, required: ["filename", "files"], additionalProperties: false };
const description = "Crée un fichier complet téléchargeable (txt, md, csv, json, code ou zip). Utilise cet outil lorsqu'un fichier est demandé.";
type Call = { id: string; name: string; arguments: string };

export function gatewayErrorMessage(error: unknown): string {
  if (error instanceof GatewayError) {
    console.error("[gateway]", error.code, error.httpStatus, error.ids, error.remote?.code);
    if (error.remote?.code === "content_filter") return "Cette demande a été refusée par la modération.";
    if (error.code === "payment_required") return "Le crédit IA de l'application est épuisé. Réessaie après sa recharge.";
    if (error.code === "permission_denied") return "Ce modèle n'est pas accessible actuellement. Choisis un autre modèle.";
    if (error.code === "rate_limited") return "Le service IA reçoit trop de demandes. Réessaie plus tard.";
    if (error.outcome === "unknown") return "La réponse n'a pas pu être reçue. La demande a peut-être déjà été traitée.";
  } else console.error("[chat]", error instanceof Error ? error.message : "Erreur interne");
  return "L'IA n'a pas pu terminer la réponse. Ton message reste dans la discussion.";
}

function responsesInput(messages: IncomingMessage[]): ResponsesInputItem[] {
  return messages.map(message => message.role === "assistant" ? {
    role: "assistant", content: [{ type: "output_text", text: message.parts.filter(p => p.type === "text").map(p => p.text).join("\n"), annotations: [] }],
  } : { role: "user", content: message.parts.map(p => p.type === "text" ? { type: "input_text" as const, text: p.text } : p.mediaType === "application/pdf" ? { type: "input_file" as const, file_data: p.url, filename: p.filename ?? "document.pdf" } : { type: "input_image" as const, image_url: p.url, detail: "auto" as const }) });
}
function claudeInput(messages: IncomingMessage[]): MessagesRequest["messages"] {
  return messages.map(message => ({ role: message.role, content: message.parts.map(p => {
    if (p.type === "text") return { type: "text" as const, text: p.text || " " };
    const data = p.url.slice(p.url.indexOf(",") + 1);
    if (p.mediaType === "application/pdf") return { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data } };
    return { type: "image" as const, source: { type: "base64" as const, media_type: p.mediaType, data } };
  }) }));
}
function googleInput(messages: IncomingMessage[], system: string): GeminiChatMessage[] {
  return [{ role: "system", content: system }, ...messages.map(message => ({ role: message.role, content: message.parts.map(p => p.type === "text" ? { type: "text" as const, text: p.text } : p.mediaType === "application/pdf" ? { type: "file" as const, file: { filename: p.filename ?? "document.pdf", file_data: p.url } } : { type: "image_url" as const, image_url: { url: p.url } }) }))];
}

// Read each native stream to completion before executing tools or exposing potentially filtered text.
async function nativeRound(model: ChatModel, messages: IncomingMessage[], system: string, tools: boolean) {
  let text = "";
  let completed = false;
  const calls: Call[] = [];
  if (model.surface === "responses") {
    const stream = await streamResponse({ model: model.id, input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", description, parameters, strict: true }] } : {}) });
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
      if (event.type === "response.output_item.done" && event.item.type === "function_call") calls.push({ id: event.item.call_id, name: event.item.name, arguments: event.item.arguments });
      if (event.type === "response.completed") completed = true;
      if (event.type === "response.incomplete" || event.type === "response.failed" || event.type === "error") throw new Error("Réponse incomplète");
    }
  } else if (model.surface === "messages") {
    const stream = await streamMessage({ model: model.id, system, max_tokens: 8192, messages: claudeInput(messages), ...(tools ? { tools: [{ name: "create_file", description, input_schema: { ...parameters, type: "object" as const } }] } : {}) });
    const indices = new Map<number, Call>();
    let finish = "";
    for await (const event of stream) {
      if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
        const block = event.content_block;
        indices.set(event.index, { id: block.id, name: block.name, arguments: "" });
      }
      if (event.type === "content_block_delta") {
        if (event.delta.type === "text_delta") text += event.delta.text;
        if (event.delta.type === "input_json_delta") { const call = indices.get(event.index); if (call) call.arguments += event.delta.partial_json; }
      }
      if (event.type === "message_delta") finish = event.delta.stop_reason ?? "";
      if (event.type === "message_stop") completed = finish === "end_turn" || finish === "tool_use" || finish === "stop_sequence";
    }
    calls.push(...indices.values());
  } else {
    const stream = await streamChatCompletion({ model: model.id, messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) });
    const indices = new Map<number, Call>();
    for await (const event of stream) {
      for (const choice of event.choices) {
        text += choice.delta.content ?? "";
        for (const delta of choice.delta.tool_calls ?? []) {
          const call = indices.get(delta.index) ?? { id: delta.id ?? crypto.randomUUID(), name: "", arguments: "" };
          call.name += delta.function?.name ?? "";
          call.arguments += delta.function?.arguments ?? "";
          indices.set(delta.index, call);
        }
        if (choice.finish_reason === "stop" || choice.finish_reason === "tool_calls") completed = true;
        if (choice.finish_reason === "content_filter") throw new Error("Réponse filtrée");
      }
    }
    calls.push(...indices.values());
  }
  if (!completed) throw new Error("La réponse IA est incomplète");
  return { text, calls };
}

export function chatStreamResponse(model: ChatModel, messages: IncomingMessage[], system: string, userId: string | null, signal: AbortSignal): Response {
  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({ type: "start" });
      const history = [...messages];
      for (let step = 0; step < 4; step += 1) {
        if (signal.aborted) break;
        const result = await nativeRound(model, history, system, !!userId && step < 3);
        if (result.text) {
          const id = crypto.randomUUID();
          writer.write({ type: "text-start", id });
          writer.write({ type: "text-delta", id, delta: result.text });
          writer.write({ type: "text-end", id });
          history.push({ id, role: "assistant", parts: [{ type: "text", text: result.text }] });
        }
        if (!result.calls.length || !userId) break;
        for (const call of result.calls) {
          if (signal.aborted) break;
          if (call.name !== "create_file") throw new Error("Outil inconnu");
          const input = fileInput.parse(JSON.parse(call.arguments));
          writer.write({ type: "tool-input-available", toolCallId: call.id, toolName: "create_file", input });
          const { buildAndStoreFile } = await import("./ai-files.server");
          const output = await buildAndStoreFile(userId, input.filename, input.files);
          writer.write({ type: "tool-output-available", toolCallId: call.id, output });
          history.push({ id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: `Résultat de create_file (ne le recrée pas) : ${JSON.stringify(output)}. Annonce le résultat brièvement sans recopier l'URL.` }] });
        }
      }
      writer.write({ type: "finish", finishReason: "stop" });
    },
    onError: gatewayErrorMessage,
  });
  return createUIMessageStreamResponse({ stream, headers: { "Cache-Control": "no-store" } });
}
