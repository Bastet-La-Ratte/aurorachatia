export async function downloadImage(url: string, filename?: string) {
  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) {
    throw new Error(`Impossible de récupérer l'image (${response.status})`);
  }
  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename || "image-aurora.png";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
}
