import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Download, ImageOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { downloadImage } from "@/lib/download-image";
import { listGalleryImages, type GalleryImage } from "@/lib/images-db";

export const Route = createFileRoute("/images")({
  head: () => ({
    meta: [
      { title: "Galerie d'images IA — Aurora Chat" },
      {
        name: "description",
        content:
          "Retrouve toutes les images générées par l'IA dans Aurora Chat, avec leur description et un accès à la discussion d'origine.",
      },
      { property: "og:title", content: "Galerie d'images IA — Aurora Chat" },
      {
        property: "og:description",
        content: "Toutes tes créations d'images IA réunies dans une galerie.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ImagesPage,
});

function ImagesPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [active, setActive] = useState<GalleryImage | null>(null);

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/auth", replace: true });
  }, [loading, session, navigate]);

  const images = useQuery({
    queryKey: ["gallery"],
    queryFn: listGalleryImages,
    enabled: Boolean(session),
  });

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="mb-6 flex items-center gap-3">
        <Button variant="ghost" size="icon-sm" asChild aria-label="Retour au chat">
          <Link to="/">
            <ArrowLeft />
          </Link>
        </Button>
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Galerie d'images</h1>
          <p className="text-sm text-muted-foreground">
            Toutes les images créées avec Aurora, de la plus récente à la plus ancienne.
          </p>
        </div>
      </div>

      {images.isLoading ? (
        <Shimmer className="text-sm">Chargement de la galerie…</Shimmer>
      ) : (images.data ?? []).length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-border py-16 text-center">
          <ImageOff className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Aucune image pour le moment. Active le mode Image dans le chat pour en créer une.
          </p>
          <Button asChild size="sm">
            <Link to="/">Créer une image</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {(images.data ?? []).map((image) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setActive(image)}
              className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted"
            >
              <img
                src={image.url}
                alt={image.prompt}
                loading="lazy"
                className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-background/80 px-2 py-1 text-left text-[11px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
                {image.prompt}
              </span>
            </button>
          ))}
        </div>
      )}

      <Dialog open={Boolean(active)} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="max-w-3xl">
          {active && (
            <div className="space-y-3">
              <DialogTitle className="text-sm font-normal text-muted-foreground">
                {active.prompt}
              </DialogTitle>
              <img
                src={active.url}
                alt={active.prompt}
                className="max-h-[70vh] w-full rounded-lg object-contain"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() =>
                    downloadImage(
                      active.url,
                      `aurora-${active.prompt.slice(0, 40).replace(/\s+/g, "-")}.png`,
                    ).catch(() => toast.error("Téléchargement impossible."))
                  }
                >
                  <Download />
                  Télécharger
                </Button>
                <Button size="sm" variant="ghost" asChild>
                  <Link to="/c/$id" params={{ id: active.conversationId }}>
                    Voir la discussion
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
