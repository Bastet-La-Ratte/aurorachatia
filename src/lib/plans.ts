export type PlanTier = "free" | "plus" | "pro" | "ultra" | "titan";
export type PlanInfo = { id: PlanTier; name: string; price: string; priceNote: string; creditsPerDay: number | null; imagesPerDay: number | null; uploadsPerDay: number | null; features: string[] };
export const PLANS: Record<PlanTier, PlanInfo> = {
  free: {"id": "free", "name": "Gratuit", "price": "0 €", "priceNote": "pour toujours", "creditsPerDay": 100, "imagesPerDay": 1, "uploadsPerDay": 10, "features": ["100 crédits de chat par jour", "Modèles légers inclus", "1 images par jour", "10 fichiers par jour", "Historique sauvegardé et IA personnalisable"]},
  plus: {"id": "plus", "name": "Plus", "price": "4,99 €", "priceNote": "par mois", "creditsPerDay": 800, "imagesPerDay": 30, "uploadsPerDay": 150, "features": ["800 crédits de chat par jour", "Les 37 modèles de chat inclus", "30 images par jour", "150 fichiers par jour", "Historique sauvegardé et IA personnalisable"]},
  pro: {"id": "pro", "name": "Pro", "price": "12,99 €", "priceNote": "par mois", "creditsPerDay": 2500, "imagesPerDay": 200, "uploadsPerDay": 1000, "features": ["2 500 crédits de chat par jour", "Les 37 modèles de chat inclus", "200 images par jour", "1 000 fichiers par jour", "Historique sauvegardé et IA personnalisable"]},
  ultra: {"id": "ultra", "name": "Ultra", "price": "19,99 €", "priceNote": "par mois", "creditsPerDay": 5000, "imagesPerDay": 500, "uploadsPerDay": null, "features": ["5 000 crédits de chat par jour", "Les 37 modèles de chat inclus", "500 images HD/jour + standard illimité", "Fichiers illimités", "Historique sauvegardé et IA personnalisable"]},
  titan: {"id": "titan", "name": "Titan", "price": "30,99 €", "priceNote": "par mois", "creditsPerDay": null, "imagesPerDay": null, "uploadsPerDay": null, "features": ["Crédits de chat illimités", "Les 37 modèles de chat inclus", "Images illimitées", "Fichiers illimités", "Historique sauvegardé et IA personnalisable", "GPT-6 Astra et Fable 5.1 : 1 000 messages/jour chacun"]},
};
export const PLAN_ORDER: PlanTier[] = ["free", "plus", "pro", "ultra", "titan"];

export function formatQuota(limit: number | null): string {
  return limit === null ? "illimité" : limit.toLocaleString("fr-FR");
}

export const AI_TONES = [
  { id: "equilibre", label: "Équilibré" },
  { id: "amical", label: "Amical et chaleureux" },
  { id: "direct", label: "Direct et concis" },
  { id: "expert", label: "Expert et technique" },
  { id: "pedagogue", label: "Pédagogue" },
  { id: "humour", label: "Avec de l'humour" },
] as const;

export const AI_LENGTHS = [
  { id: "court", label: "Réponses courtes" },
  { id: "moyen", label: "Réponses équilibrées" },
  { id: "detaille", label: "Réponses détaillées" },
] as const;
