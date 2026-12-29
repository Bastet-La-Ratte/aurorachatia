import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { IMAGE_GENERATOR_ORDER, DEFAULT_IMAGE_GENERATOR } from "./image-models";

const InputSchema = z.object({
  // Trim then hard-cap so an over-long prompt is truncated instead of throwing.
  prompt: z
    .string()
    .min(3)
    .transform((value) => value.trim().slice(0, 4000)),
  generator: z.enum(IMAGE_GENERATOR_ORDER).default(DEFAULT_IMAGE_GENERATOR),
});

export type GenerateImageResult =
  | { ok: true; url: string; used: number; limit: number | null }
  | { ok: false; reason: "quota" | "credits" | "rate" | "error"; message: string };

export const generateImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => InputSchema.parse(input))
  .handler(async ({ data, context }): Promise<GenerateImageResult> => {
    const { runImageGeneration } = await import("@/lib/images.server");
    return runImageGeneration(context.userId, data.prompt, data.generator);
  });
