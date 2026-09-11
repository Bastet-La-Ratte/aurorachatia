import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { PreparedUpload } from "@/lib/uploads.server";

const InputSchema = z.object({
  filename: z.string().min(1).max(200),
  mediaType: z.string().max(120).default("application/octet-stream"),
  /** Raw base64 payload, without the `data:` prefix. */
  data: z.string().min(1),
});

export const uploadForAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => InputSchema.parse(input))
  .handler(async ({ data, context }): Promise<PreparedUpload> => {
    const { prepareUpload } = await import("@/lib/uploads.server");
    return prepareUpload(context.userId, data.filename, data.mediaType, data.data);
  });
