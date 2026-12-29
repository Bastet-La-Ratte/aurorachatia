export const IMAGE_GENERATORS = {
  "gpt-image": { id: "openai/gpt-image-2", label: "GPT Image 2", hint: "HD", tier: "hd", legacy: false },
  "gpt-flare": { id: "openai/gpt-image-2.5-flare", label: "GPT Image 2.5 Flare", hint: "Standard", tier: "standard", legacy: false },
  "gpt-sunburst": { id: "openai/gpt-image-2.5-sunburst", label: "GPT Image 2.5 Sunburst", hint: "HD", tier: "hd", legacy: false },
  "gpt-flare-26": { id: "openai/gpt-image-2.6-flare", label: "GPT Image 2.6 Flare", hint: "Standard", tier: "standard", legacy: false },
  "gpt-sunburst-26": { id: "openai/gpt-image-2.6-sunburst", label: "GPT Image 2.6 Sunburst", hint: "HD", tier: "hd", legacy: false },
  "gemini-25": { id: "google/gemini-2.5-flash-image", label: "Gemini 2.5 Flash Image", hint: "Rapide · Ancien", tier: "fast", legacy: true },
  gemini: { id: "google/gemini-3.1-flash-image", label: "Gemini 3.1 Flash Image", hint: "Rapide · Ancien", tier: "fast", legacy: true },
  "gemini-pro": { id: "google/gemini-3-pro-image", label: "Gemini 3 Pro Image", hint: "HD", tier: "hd", legacy: false },
  "gemini-lite": { id: "google/gemini-3.1-flash-lite-image", label: "Gemini 3.1 Flash Lite Image", hint: "Rapide", tier: "fast", legacy: false },
  "nano-banana": { id: "google/gemini-nano-banana-3", label: "Nano Banana 3", hint: "Standard", tier: "standard", legacy: false },
} as const;
export type ImageGenerator = keyof typeof IMAGE_GENERATORS;
export const IMAGE_GENERATOR_ORDER = ["gpt-image", "gpt-flare", "gpt-sunburst", "gpt-flare-26", "gpt-sunburst-26", "gemini-25", "gemini", "gemini-pro", "gemini-lite", "nano-banana"] as const satisfies readonly ImageGenerator[];
export const DEFAULT_IMAGE_GENERATOR: ImageGenerator = "gpt-image";
