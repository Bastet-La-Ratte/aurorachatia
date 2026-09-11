export type PlanTier = "free" | "pro" | "ultra";

export type PlanInfo = {
  id: PlanTier;
  name: string;
  price: string;
  priceNote: string;
  messagesPerDay: number | null;
  imagesPerDay: number | null;
  uploadsPerDay: number | null;
  features: string[];
};

export const PLANS: Record<PlanTier, PlanInfo> = {
  free: {
    id: "free",
    name: "Gratuit",
    price: "0 €",
    priceNote: "pour toujours",
    messagesPerDay: 1000,
    imagesPerDay: 1,
    uploadsPerDay: 10,
    features: [
      "1 000 messages par jour",
      "1 image générée par jour",
      "10 fichiers envoyés à l'IA par jour",
      "Historique de discussions sauvegardé",
      "Personnalisation de l'IA",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    price: "4,99 €",
    priceNote: "par mois",
    messagesPerDay: 10000,
    imagesPerDay: 50,
    uploadsPerDay: 200,
    features: [
      "10 000 messages par jour",
      "50 images générées par jour",
      "200 fichiers envoyés à l'IA par jour",
      "Réponses prioritaires",
      "Personnalisation avancée de l'IA",
    ],
  },
  ultra: {
    id: "ultra",
    name: "Ultra",
    price: "9,99 €",
    priceNote: "par mois",
    messagesPerDay: null,
    imagesPerDay: null,
    uploadsPerDay: null,
    features: [
      "Messages illimités",
      "Images illimitées",
      "Fichiers envoyés à l'IA illimités",
      "Réponses prioritaires",
      "Toutes les options de personnalisation",
    ],
  },
};

export const PLAN_ORDER: PlanTier[] = ["free", "pro", "ultra"];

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
