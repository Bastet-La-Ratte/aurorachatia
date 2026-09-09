import { zipSync, strToU8 } from "fflate";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BUCKET = "ai-files";
const TEN_YEARS = 60 * 60 * 24 * 365 * 10;
const MAX_BYTES = 5 * 1024 * 1024;

export type GeneratedFile = { path: string; content: string };

export type BuildFileResult =
  | { ok: true; url: string; filename: string; size: number }
  | { ok: false; message: string };

const MIME: Record<string, string> = {
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  json: "application/json; charset=utf-8",
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  ts: "text/plain; charset=utf-8",
  py: "text/plain; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  yml: "text/plain; charset=utf-8",
  yaml: "text/plain; charset=utf-8",
  sql: "text/plain; charset=utf-8",
  zip: "application/zip",
};

function safeName(name: string): string {
  const cleaned = name
    .replace(/[^\w.\-() ]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+/, "")
    .slice(0, 80);
  return cleaned || "fichier.txt";
}

export async function buildAndStoreFile(
  userId: string,
  filename: string,
  files: GeneratedFile[],
): Promise<BuildFileResult> {
  const entries = files.filter((file) => file.path?.trim());
  if (entries.length === 0) return { ok: false, message: "Aucun contenu de fichier fourni." };

  let name = safeName(filename);
  const asZip = entries.length > 1 || name.toLowerCase().endsWith(".zip");
  if (asZip && !name.toLowerCase().endsWith(".zip")) name = `${name.replace(/\.[^.]+$/, "")}.zip`;
  if (!asZip && !name.includes(".")) name = `${name}.txt`;

  let bytes: Uint8Array;
  if (asZip) {
    const zipInput: Record<string, Uint8Array> = {};
    for (const entry of entries) {
      zipInput[safeName(entry.path.split("/").pop() ?? "fichier.txt")] = strToU8(
        entry.content ?? "",
      );
    }
    bytes = zipSync(zipInput, { level: 6 });
  } else {
    bytes = strToU8(entries[0]!.content ?? "");
  }

  if (bytes.byteLength > MAX_BYTES) {
    return { ok: false, message: "Le fichier généré est trop volumineux (5 Mo max)." };
  }

  const extension = name.split(".").pop()?.toLowerCase() ?? "txt";
  const path = `${userId}/${crypto.randomUUID()}/${name}`;

  const { error: uploadError } = await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, {
    contentType: MIME[extension] ?? "application/octet-stream",
  });
  if (uploadError) {
    console.error("[file upload]", uploadError);
    return { ok: false, message: "Impossible d'enregistrer le fichier." };
  }

  const { data: signed, error: signError } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUrl(path, TEN_YEARS, { download: name });
  if (signError || !signed?.signedUrl) {
    return { ok: false, message: "Impossible de partager le fichier." };
  }

  return { ok: true, url: signed.signedUrl, filename: name, size: bytes.byteLength };
}
