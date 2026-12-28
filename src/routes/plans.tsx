import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { getProfile, updateProfile } from "@/lib/account-db";
import { PLANS, PLAN_ORDER, type PlanTier } from "@/lib/plans";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/plans")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Formules et tarifs — Aurora Chat" },
      {
        name: "description",
        content:
          "Gratuit : 100 crédits/jour. Plus : 800. Pro : 2 500. Ultra : 5 000. Titan : illimité. Compare les cinq formules Aurora.",
      },
      { property: "og:title", content: "Formules et tarifs — Aurora Chat" },
      {
        property: "og:description",
        content: "Gratuit, Plus à 4,99 €, Pro à 12,99 €, Ultra à 19,99 € et Titan à 30,99 € par mois.",
      },
    ],
  }),
  component: PlansPage,
});

function PlansPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/auth", replace: true });
  }, [loading, session, navigate]);

  const profile = useQuery({ queryKey: ["profile"], queryFn: getProfile, enabled: !!session });

  const choose = useMutation({
    mutationFn: (plan: PlanTier) => updateProfile({ plan }),
    onSuccess: async (_data, plan) => {
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success(`Formule ${PLANS[plan].name} activée.`);
    },
    onError: () => toast.error("Changement de formule impossible."),
  });

  if (loading || !session || !profile.data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <Shimmer className="text-sm">Chargement des formules…</Shimmer>
      </main>
    );
  }

  const current = profile.data.plan;

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/settings">
          <ArrowLeft />
          Paramètres du compte
        </Link>
      </Button>

      <header className="mt-6 text-center">
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          Choisis ta formule Aurora
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Toutes les formules incluent l'historique sauvegardé et la personnalisation de l'IA.
        </p>
      </header>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {PLAN_ORDER.map((id) => {
          const plan = PLANS[id];
          const active = id === current;
          return (
            <section
              key={id}
              className={cn(
                "flex flex-col rounded-2xl border bg-card p-6",
                active ? "border-primary shadow-glow" : "border-border",
                id === "ultra" && !active && "border-primary/40",
              )}
            >
              <h2 className="font-display text-lg font-semibold">{plan.name}</h2>
              <p className="mt-2">
                <span className="font-display text-3xl font-semibold">{plan.price}</span>{" "}
                <span className="text-sm text-muted-foreground">{plan.priceNote}</span>
              </p>

              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                className="mt-6 w-full"
                variant={active ? "outline" : id === "free" ? "secondary" : "default"}
                disabled={active || choose.isPending}
                onClick={() => choose.mutate(id)}
              >
                {active ? "Formule actuelle" : `Choisir ${plan.name}`}
              </Button>
            </section>
          );
        })}
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">1 à 25 crédits par message selon le modèle. GPT-6 Luna par défaut : 1 crédit. Tous les modèles dès Plus. Remise à zéro quotidienne à 00 h UTC.</p>
      <p className="mt-8 text-center text-xs text-muted-foreground">
        Le paiement en ligne n'est pas encore branché : les formules payantes s'activent
        immédiatement sur ton compte le temps de la phase de test.
      </p>
    </main>
  );
}
