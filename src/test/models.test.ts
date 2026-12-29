import { describe, expect, it } from "vitest";
import { CHAT_MODELS, DEFAULT_CHAT_MODEL, findChatModel, canUseChatModel, remainingCredits } from "../lib/chat-models";
import { PLANS, PLAN_ORDER } from "../lib/plans";
import { boundedHistory, type IncomingMessage } from "../lib/chat-input";
import { IMAGE_GENERATORS, IMAGE_GENERATOR_ORDER } from "../lib/image-models";

describe("règles validées de l’étape 1", () => {
  it("applique les cinq budgets quotidiens", () => {
    expect(PLAN_ORDER.map(id => PLANS[id].creditsPerDay)).toEqual([100, 800, 2500, 5000, null]);
    expect(PLAN_ORDER.map(id => PLANS[id].imagesPerDay)).toEqual([1, 30, 200, 500, null]);
    expect(PLAN_ORDER.map(id => PLANS[id].uploadsPerDay)).toEqual([10, 150, 1000, null, null]);
  });
  it("utilise Luna par défaut et bloque les GPT Pro", () => {
    expect(DEFAULT_CHAT_MODEL).toBe("openai/gpt-6-luna");
    expect(findChatModel(DEFAULT_CHAT_MODEL)?.cost).toBe(1);
    expect(findChatModel("openai/gpt-5.4-pro")).toBeUndefined();
    expect(findChatModel("openai/gpt-5.5-pro")).toBeUndefined();
    expect(CHAT_MODELS).toHaveLength(37);
  });
  it("ouvre tous les modèles dès Plus mais seulement les légers en Gratuit", () => {
    for (const model of CHAT_MODELS) {
      expect(canUseChatModel("free", model)).toBe(model.cost <= 2);
      for (const plan of ["plus", "pro", "ultra", "titan"] as const) expect(canUseChatModel(plan, model)).toBe(true);
    }
  });
  it("facture Terra 3, Astra 6.3 20, Astra 6 et Fable 5.1 25", () => {
    expect(findChatModel("openai/gpt-6.1-terra")?.cost).toBe(3);
    expect(findChatModel("openai/gpt-6.3-astra")?.cost).toBe(20);
    for (const id of ["openai/gpt-6-astra", "anthropic/claude-fable-5-1"]) {
      expect(findChatModel(id)?.cost).toBe(25);
      expect(findChatModel(id)?.titanCap).toBe(1000);
    }
    expect(remainingCredits(800, 20)).toBe(780);
    expect(remainingCredits(100, 101)).toBe(0);
    expect(remainingCredits(null, 5000)).toBeNull();
  });
  it("borne l’historique à 24 messages et 6 en invité", () => {
    const messages: IncomingMessage[] = Array.from({ length: 30 }, (_, i) => ({ id: String(i), role: "user", parts: [{ type: "text", text: "test" }] }));
    expect(boundedHistory(messages)).toHaveLength(24);
    expect(boundedHistory(messages, true)).toHaveLength(6);
    expect(boundedHistory([{ id: "long", role: "user", parts: [{ type: "text", text: "x".repeat(120001) }] }])).toEqual([]);
  });
  it("propose dix générateurs avec leurs catégories de quota", () => {
    expect(IMAGE_GENERATOR_ORDER).toHaveLength(10);
    expect(new Set(IMAGE_GENERATOR_ORDER.map(id => IMAGE_GENERATORS[id].id)).size).toBe(10);
    expect(IMAGE_GENERATORS["gpt-sunburst-26"].tier).toBe("hd");
    expect(IMAGE_GENERATORS["gemini-lite"].tier).toBe("fast");
  });
});
