export const IMAGE_GENERATORS = {
  "gpt-image": {
    id: "openai/gpt-image-2",
    label: "GPT-Image",
    hint: "Style DALL·E / Bing — qualité maximale",
  },
  "gpt-image-mini": {
    id: "openai/gpt-image-1-mini",
    label: "GPT-Image Mini",
    hint: "Plus rapide et économique",
  },
  gemini: {
    id: "google/gemini-3.1-flash-image",
    label: "Gemini Image",
    hint: "Nano Banana 2 — très rapide",
  },
} as const;

export type ImageGenerator = keyof typeof IMAGE_GENERATORS;

export const IMAGE_GENERATOR_ORDER = [
  "gpt-image",
  "gpt-image-mini",
  "gemini",
] as const satisfies readonly ImageGenerator[];

export const DEFAULT_IMAGE_GENERATOR: ImageGenerator = "gpt-image";
