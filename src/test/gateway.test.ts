import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ responses: vi.fn(), messages: vi.fn(), google: vi.fn(), image: vi.fn(), quota: vi.fn(), upload: vi.fn(), signed: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", () => ({ streamResponse: mocks.responses, streamMessage: mocks.messages, streamChatCompletion: mocks.google, generateImage: mocks.image, GatewayError: class extends Error {} }));
vi.mock("../integrations/supabase/client.server", () => ({ supabaseAdmin: { storage: { from: () => ({ upload: mocks.upload, createSignedUrl: mocks.signed }) } } }));
vi.mock("../lib/quota.server", () => ({ consumeImageQuota: mocks.quota }));
import { CHAT_MODELS } from "../lib/chat-models";
import { chatStreamResponse } from "../lib/chat-gateway.server";
import { IMAGE_GENERATORS, IMAGE_GENERATOR_ORDER } from "../lib/image-models";
import { requestImage, runImageGeneration } from "../lib/images.server";
async function* events(values: unknown[]) { for (const value of values) yield value; }
beforeEach(() => {
  vi.clearAllMocks();
  mocks.responses.mockImplementation(() => events([{ type: "response.output_text.delta", delta: "Bonjour" }, { type: "response.completed" }]));
  mocks.messages.mockImplementation(() => events([{ type: "content_block_delta", delta: { type: "text_delta", text: "Bonjour" } }, { type: "message_delta", delta: { stop_reason: "end_turn" } }, { type: "message_stop" }]));
  mocks.google.mockImplementation(() => events([{ choices: [{ delta: { content: "Bonjour" }, finish_reason: "stop" }] }]));
  mocks.image.mockResolvedValue({ data: [{ b64_json: btoa("image") }] });
  mocks.quota.mockResolvedValue({ allowed: true, used: 1, limit: 30, plan: "plus" });
  mocks.upload.mockResolvedValue({ error: null });
  mocks.signed.mockResolvedValue({ data: { signedUrl: "https://example.com/private-image" }, error: null });
});
for (const model of CHAT_MODELS) it(`conserve ${model.label} dans l’appel et la réponse`, async () => {
  const response = chatStreamResponse(model, [{ id: "user", role: "user", parts: [{ type: "text", text: "Bonjour" }] }], "test", null, new AbortController().signal);
  const output = await response.text();
  const fn = model.surface === "responses" ? mocks.responses : model.surface === "messages" ? mocks.messages : mocks.google;
  expect(fn).toHaveBeenCalledTimes(1);
  expect(fn.mock.calls[0]?.[0].model).toBe(model.id);
  expect(output).toContain(model.id);
  expect(output).toContain("Bonjour");
  expect(output).not.toContain('"type":"error"');
});
for (const generator of IMAGE_GENERATOR_ORDER) it(`appelle le générateur ${generator}`, async () => {
  await requestImage(generator, "Une aurore");
  expect(mocks.image.mock.calls[0]?.[0].model).toBe(IMAGE_GENERATORS[generator].id);
});
it("consomme le quota de la catégorie sans débiter les crédits de chat", async () => {
  const result = await runImageGeneration("owner", "Une aurore", "gemini-lite");
  expect(mocks.quota).toHaveBeenCalledWith("owner", "fast");
  expect(result).toEqual({ ok: true, url: "https://example.com/private-image", used: 1, limit: 30 });
});
it("n’appelle pas l’IA lorsque le quota d’images est atteint", async () => {
  mocks.quota.mockResolvedValue({ allowed: false, used: 500, limit: 500, plan: "ultra" });
  expect(await runImageGeneration("owner", "Une aurore", "gpt-sunburst-26")).toMatchObject({ ok: false, reason: "quota" });
  expect(mocks.quota).toHaveBeenCalledWith("owner", "hd");
  expect(mocks.image).not.toHaveBeenCalled();
});
