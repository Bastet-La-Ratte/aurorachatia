import { streamResponse, streamMessage, streamChatCompletion, GatewayError } from "@lovable.dev/ai-gateway";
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

function responsesInput(messages: IncomingMessage[]) {
  return messages.map(message => message.role === "assistant" ? {
    role: "assistant" as const, content: [{ type: "output_text" as const, text: message.parts.filter(p => p.type === "text").map(p => p.text).join("\n"), annotations: [] }],
  } : { role: "user" as const, content: message.parts.map(p => p.type === "text" ? { type: "input_text" as const, text: p.text } : p.mediaType === "application/pdf" ? { type: "input_file" as const, file_data: p.url, filename: p.filename ?? "document.pdf" } : { type: "input_image" as const, image_url: p.url, detail: "auto" as const }) });
}
function claudeInput(messages: IncomingMessage[]) {
  return messages.map(message => ({ role: message.role, content: message.parts.map(p => {
    if (p.type === "text") return { type: "text" as const, text: p.text || " " };
    const data = p.url.slice(p.url.indexOf(",") + 1);
    if (p.mediaType === "application/pdf") return { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data } };
    return { type: "image" as const, source: { type: "base64" as const, media_type: p.mediaType, data } };
  }) }));
}
function googleInput(messages: IncomingMessage[], system: string) {
  return [{ role: "system" as const, content: system }, ...messages.map(message => message.role === "assistant" ? { role: "assistant" as const, content: message.parts.filter(p => p.type === "text").map(p => p.text).join("\n") } : ({ role: "user" as const, content: message.parts.map(p => p.type === "text" ? { type: "text" as const, text: p.text } : p.mediaType === "application/pdf" ? { type: "file" as const, file: { filename: p.filename ?? "document.pdf", file_data: p.url } } : { type: "image_url" as const, image_url: { url: p.url } }) }))];
}

// Read each native stream to completion before executing tools or exposing potentially filtered text.
async function nativeRound(model: ChatModel, messages: IncomingMessage[], system: string, tools: boolean, signal: AbortSignal) {
  let text = "";
  let completed = false;
  const calls: Call[] = [];
  if (model.surface === "responses") {
    const stream = await (async () => {
      switch (model.id) {
        case "openai/gpt-6-luna": return streamResponse({ model: "openai/gpt-6-luna", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-5.6-luna": return streamResponse({ model: "openai/gpt-5.6-luna", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-5.4-nano": return streamResponse({ model: "openai/gpt-5.4-nano", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-5.4-mini": return streamResponse({ model: "openai/gpt-5.4-mini", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-6.1-terra": return streamResponse({ model: "openai/gpt-6.1-terra", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-6-sol": return streamResponse({ model: "openai/gpt-6-sol", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-6.1-sol": return streamResponse({ model: "openai/gpt-6.1-sol", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-6.2-sol": return streamResponse({ model: "openai/gpt-6.2-sol", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-5.6-terra": return streamResponse({ model: "openai/gpt-5.6-terra", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-5.2": return streamResponse({ model: "openai/gpt-5.2", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-5.4": return streamResponse({ model: "openai/gpt-5.4", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-5.6-sol": return streamResponse({ model: "openai/gpt-5.6-sol", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/chat-latest": return streamResponse({ model: "openai/chat-latest", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-5.5": return streamResponse({ model: "openai/gpt-5.5", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-6.3-astra": return streamResponse({ model: "openai/gpt-6.3-astra", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-6.2-astra": return streamResponse({ model: "openai/gpt-6.2-astra", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
        case "openai/gpt-6-astra": return streamResponse({ model: "openai/gpt-6-astra", input: responsesInput(messages), instructions: system, ...(tools ? { tools: [{ type: "function" as const, name: "create_file", parameters, strict: true }] } : {}) }, { signal });
      }
    })();
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
      if (event.type === "response.output_item.done" && event.item.type === "function_call") calls.push({ id: event.item.call_id, name: event.item.name, arguments: event.item.arguments });
      if (event.type === "response.completed") completed = true;
      if (event.type === "response.incomplete") throw new Error("Réponse incomplète");
    }
  } else if (model.surface === "messages") {
    const stream = await (async () => {
      switch (model.id) {
        case "anthropic/claude-haiku-5-5": return streamMessage({ model: "anthropic/claude-haiku-5-5", system, max_tokens: 8192, messages: claudeInput(messages), ...(tools ? { tools: [{ name: "create_file", description, input_schema: { ...parameters, type: "object" as const } }] } : {}) }, { signal });
        case "anthropic/claude-sonnet-5": return streamMessage({ model: "anthropic/claude-sonnet-5", system, max_tokens: 8192, messages: claudeInput(messages), ...(tools ? { tools: [{ name: "create_file", description, input_schema: { ...parameters, type: "object" as const } }] } : {}) }, { signal });
        case "anthropic/claude-sonnet-5-5": return streamMessage({ model: "anthropic/claude-sonnet-5-5", system, max_tokens: 8192, messages: claudeInput(messages), ...(tools ? { tools: [{ name: "create_file", description, input_schema: { ...parameters, type: "object" as const } }] } : {}) }, { signal });
        case "anthropic/claude-sonnet-5-6": return streamMessage({ model: "anthropic/claude-sonnet-5-6", system, max_tokens: 8192, messages: claudeInput(messages), ...(tools ? { tools: [{ name: "create_file", description, input_schema: { ...parameters, type: "object" as const } }] } : {}) }, { signal });
        case "anthropic/claude-opus-5-5": return streamMessage({ model: "anthropic/claude-opus-5-5", system, max_tokens: 8192, messages: claudeInput(messages), ...(tools ? { tools: [{ name: "create_file", description, input_schema: { ...parameters, type: "object" as const } }] } : {}) }, { signal });
        case "anthropic/claude-opus-5-6": return streamMessage({ model: "anthropic/claude-opus-5-6", system, max_tokens: 8192, messages: claudeInput(messages), ...(tools ? { tools: [{ name: "create_file", description, input_schema: { ...parameters, type: "object" as const } }] } : {}) }, { signal });
        case "anthropic/claude-opus-5": return streamMessage({ model: "anthropic/claude-opus-5", system, max_tokens: 8192, messages: claudeInput(messages), ...(tools ? { tools: [{ name: "create_file", description, input_schema: { ...parameters, type: "object" as const } }] } : {}) }, { signal });
        case "anthropic/claude-fable-5-2": return streamMessage({ model: "anthropic/claude-fable-5-2", system, max_tokens: 8192, messages: claudeInput(messages), ...(tools ? { tools: [{ name: "create_file", description, input_schema: { ...parameters, type: "object" as const } }] } : {}) }, { signal });
        case "anthropic/claude-fable-5-1": return streamMessage({ model: "anthropic/claude-fable-5-1", system, max_tokens: 8192, messages: claudeInput(messages), ...(tools ? { tools: [{ name: "create_file", description, input_schema: { ...parameters, type: "object" as const } }] } : {}) }, { signal });
      }
    })();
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
    const stream = await (async () => {
      switch (model.id) {
        case "google/gemini-3.1-flash-lite": return streamChatCompletion({ model: "google/gemini-3.1-flash-lite", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
        case "google/gemini-3.8-flash": return streamChatCompletion({ model: "google/gemini-3.8-flash", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
        case "google/gemini-3-flash-preview": return streamChatCompletion({ model: "google/gemini-3-flash-preview", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
        case "google/gemini-3.7-flash": return streamChatCompletion({ model: "google/gemini-3.7-flash", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
        case "google/gemini-4-hydrogen": return streamChatCompletion({ model: "google/gemini-4-hydrogen", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
        case "google/gemini-helium": return streamChatCompletion({ model: "google/gemini-helium", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
        case "google/gemini-3.5-flash": return streamChatCompletion({ model: "google/gemini-3.5-flash", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
        case "google/gemini-3.1-pro-preview": return streamChatCompletion({ model: "google/gemini-3.1-pro-preview", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
        case "google/gemini-4-neon": return streamChatCompletion({ model: "google/gemini-4-neon", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
        case "google/gemini-4-argon": return streamChatCompletion({ model: "google/gemini-4-argon", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
        case "google/gemini-4-carbon": return streamChatCompletion({ model: "google/gemini-4-carbon", messages: googleInput(messages, system), ...(tools ? { tools: [{ type: "function" as const, function: { name: "create_file", description, parameters } }] } : {}) }, { signal });
      }
    })();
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
      writer.write({ type: "start", messageMetadata: { modelId: model.id } });
      const history = [...messages];
      for (let step = 0; step < 4; step += 1) {
        if (signal.aborted) break;
        const result = await nativeRound(model, history, system, !!userId && step < 3, signal);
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
