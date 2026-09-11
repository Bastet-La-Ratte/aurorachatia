import { consumeQuota } from "@/lib/quota.server";

export type PreparedUpload =
  | {
      ok: true;
      kind: "text";
      filename: string;
      /** Extracted text content, truncated when very long. */
      text: string;
      truncated: boolean;
    }
  | {
      ok: true;
      kind: "file";
      filename: string;
      mediaType: string;
      /** `data:<mime>;base64,...` handed to the model as a file part. */
      dataUrl: string;
    }
  | { ok: false; reason: "quota" | "type" | "size" | "error"; message: string };

const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "jsonl",
  "log",
  "xml",
  "yml",
  "yaml",
  "toml",
  "ini",
  "env",
  "sql",
  "html",
  "htm",
  "css",
  "scss",
  "js",
  "jsx",
  "ts",
  "tsx",
  "py",
  "rb",
  "go",
  "rs",
  "java",
  "kt",
  "c",
  "h",
  "cpp",
  "cs",
  "php",
  "sh",
  "svg",
]);

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_TEXT_CHARS = 120_000;

function extensionOf(filename: string): string {
  const parts = filename.toLowerCase().split(".");
  return parts.length > 1 ? (parts.pop() as string) : "";
}

/**
 * Validates an uploaded file, consumes one daily upload credit, and returns
 * either extracted text or an inline data URL the model can read.
 */
export async function prepareUpload(
  userId: string,
  filename: string,
  mediaType: string,
  base64: string,
): Promise<PreparedUpload> {
  const safeName = filename.replace(/[\r\n]/g, "").slice(0, 120) || "fichier";
  const extension = extensionOf(safeName);
  const isText = TEXT_EXTENSIONS.has(extension) || mediaType.startsWith("text/");
  const isImage = IMAGE_TYPES.has(mediaType);
  const isPdf = mediaType === "application/pdf" || extension === "pdf";

  if (!isText && !isImage && !isPdf) {
    return {
      ok: false,
      reason: "type",
      message:
        "Format non pris en charge. Envoie un fichier texte (txt, md, csv, json, code…), un PDF ou une image.",
    };
  }

  let bytes: Uint8Array;
  try {
    const binary = atob(base64);
    bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return { ok: false, reason: "error", message: "Fichier illisible." };
  }

  if (bytes.byteLength === 0) {
    return { ok: false, reason: "size", message: "Ce fichier est vide." };
  }
  if (bytes.byteLength > MAX_BYTES) {
    return { ok: false, reason: "size", message: "Fichier trop lourd (8 Mo maximum)." };
  }

  const quota = await consumeQuota(userId, "upload");
  if (!quota.allowed) {
    return {
      ok: false,
      reason: "quota",
      message: `Tu as atteint ta limite de ${quota.limit} fichiers envoyés pour aujourd'hui.`,
    };
  }

  if (isText) {
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    const truncated = decoded.length > MAX_TEXT_CHARS;
    return {
      ok: true,
      kind: "text",
      filename: safeName,
      text: truncated ? decoded.slice(0, MAX_TEXT_CHARS) : decoded,
      truncated,
    };
  }

  const type = isPdf ? "application/pdf" : mediaType;
  return {
    ok: true,
    kind: "file",
    filename: safeName,
    mediaType: type,
    dataUrl: `data:${type};base64,${base64}`,
  };
}
