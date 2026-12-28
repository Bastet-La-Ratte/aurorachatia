import type { PlanTier } from "./plans";

export const DEFAULT_CHAT_MODEL = "openai/gpt-6-luna";

export const CHAT_MODELS = [
  {"id": "openai/gpt-6-luna", "label": "GPT-6 Luna", "cost": 1, "surface": "responses", "legacy": false, "free": true, "titanCap": null},
  {"id": "anthropic/claude-haiku-5-5", "label": "Claude Haiku 5.5", "cost": 1, "surface": "messages", "legacy": false, "free": true, "titanCap": null},
  {"id": "openai/gpt-5.6-luna", "label": "GPT-5.6 Luna", "cost": 1, "surface": "responses", "legacy": false, "free": true, "titanCap": null},
  {"id": "openai/gpt-5.4-nano", "label": "GPT-5.4 Nano", "cost": 1, "surface": "responses", "legacy": true, "free": true, "titanCap": null},
  {"id": "google/gemini-3.1-flash-lite", "label": "Gemini 3.1 Flash Lite", "cost": 1, "surface": "chat-completions", "legacy": false, "free": true, "titanCap": null},
  {"id": "google/gemini-3.8-flash", "label": "Gemini 3.8 Flash", "cost": 2, "surface": "chat-completions", "legacy": false, "free": true, "titanCap": null},
  {"id": "google/gemini-3-flash-preview", "label": "Gemini 3 Flash Preview", "cost": 2, "surface": "chat-completions", "legacy": false, "free": true, "titanCap": null},
  {"id": "google/gemini-3.7-flash", "label": "Gemini 3.7 Flash", "cost": 2, "surface": "chat-completions", "legacy": true, "free": true, "titanCap": null},
  {"id": "openai/gpt-5.4-mini", "label": "GPT-5.4 Mini", "cost": 2, "surface": "responses", "legacy": false, "free": true, "titanCap": null},
  {"id": "openai/gpt-6.1-terra", "label": "GPT-6.1 Terra", "cost": 3, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "google/gemini-4-hydrogen", "label": "Gemini 4 Hydrogen", "cost": 4, "surface": "chat-completions", "legacy": false, "free": false, "titanCap": null},
  {"id": "google/gemini-helium", "label": "Gemini Helium", "cost": 4, "surface": "chat-completions", "legacy": false, "free": false, "titanCap": null},
  {"id": "google/gemini-3.5-flash", "label": "Gemini 3.5 Flash", "cost": 4, "surface": "chat-completions", "legacy": true, "free": false, "titanCap": null},
  {"id": "anthropic/claude-sonnet-5", "label": "Claude Sonnet 5", "cost": 5, "surface": "messages", "legacy": false, "free": false, "titanCap": null},
  {"id": "anthropic/claude-sonnet-5-5", "label": "Claude Sonnet 5.5", "cost": 5, "surface": "messages", "legacy": false, "free": false, "titanCap": null},
  {"id": "anthropic/claude-sonnet-5-6", "label": "Claude Sonnet 5.6", "cost": 5, "surface": "messages", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/gpt-6-sol", "label": "GPT-6 Sol", "cost": 5, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/gpt-6.1-sol", "label": "GPT-6.1 Sol", "cost": 5, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/gpt-6.2-sol", "label": "GPT-6.2 Sol", "cost": 5, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "google/gemini-3.1-pro-preview", "label": "Gemini 3.1 Pro Preview", "cost": 5, "surface": "chat-completions", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/gpt-5.6-terra", "label": "GPT-5.6 Terra", "cost": 5, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/gpt-5.2", "label": "GPT-5.2", "cost": 5, "surface": "responses", "legacy": true, "free": false, "titanCap": null},
  {"id": "openai/gpt-5.4", "label": "GPT-5.4", "cost": 8, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "google/gemini-4-neon", "label": "Gemini 4 Neon", "cost": 8, "surface": "chat-completions", "legacy": false, "free": false, "titanCap": null},
  {"id": "anthropic/claude-opus-5-5", "label": "Claude Opus 5.5", "cost": 10, "surface": "messages", "legacy": false, "free": false, "titanCap": null},
  {"id": "anthropic/claude-opus-5-6", "label": "Claude Opus 5.6", "cost": 10, "surface": "messages", "legacy": false, "free": false, "titanCap": null},
  {"id": "google/gemini-4-argon", "label": "Gemini 4 Argon", "cost": 10, "surface": "chat-completions", "legacy": false, "free": false, "titanCap": null},
  {"id": "google/gemini-4-carbon", "label": "Gemini 4 Carbon", "cost": 10, "surface": "chat-completions", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/gpt-5.6-sol", "label": "GPT-5.6 Sol", "cost": 10, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "anthropic/claude-opus-5", "label": "Claude Opus 5", "cost": 13, "surface": "messages", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/chat-latest", "label": "ChatGPT Latest", "cost": 15, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/gpt-5.5", "label": "GPT-5.5", "cost": 15, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/gpt-6.3-astra", "label": "GPT-6.3 Astra", "cost": 20, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/gpt-6.2-astra", "label": "GPT-6.2 Astra", "cost": 20, "surface": "responses", "legacy": false, "free": false, "titanCap": null},
  {"id": "anthropic/claude-fable-5-2", "label": "Claude Fable 5.2", "cost": 20, "surface": "messages", "legacy": false, "free": false, "titanCap": null},
  {"id": "openai/gpt-6-astra", "label": "GPT-6 Astra", "cost": 25, "surface": "responses", "legacy": false, "free": false, "titanCap": 1000},
  {"id": "anthropic/claude-fable-5-1", "label": "Claude Fable 5.1", "cost": 25, "surface": "messages", "legacy": false, "free": false, "titanCap": 1000},
 ] as const;
export type ChatModel = (typeof CHAT_MODELS)[number];
export type ChatModelId = ChatModel["id"];
export function findChatModel(id: string): ChatModel | undefined { return CHAT_MODELS.find(model => model.id === id); }
export function canUseChatModel(plan: PlanTier, model: ChatModel): boolean { return plan !== "free" || model.free; }
export function remainingCredits(limit: number | null, used: number): number | null { return limit === null ? null : Math.max(0, limit - used); }
