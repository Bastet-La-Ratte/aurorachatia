import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { getProfile, getUsage, updateProfile, type Profile } from "@/lib/account-db";
import { supabase } from "@/integrations/supabase/client";
import { AI_LENGTHS, AI_TONES, formatQuota, PLANS } from "@/lib/plans";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Paramètres du compte — Aurora Chat" },
      {
        name: "description",
        content:
          "Gère ton compte Aurora Chat : nom affiché, formule, quotas quotidiens et façon dont l'IA te parle.",
      },
      { property: "og:title", content: "Paramètres du compte — Aurora Chat" },
      {
        property: "og:description",
        content: "Personnalise le ton de l'IA, tes instructions et consulte tes quotas du jour.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Omit<Profile, "id" | "plan" | "chat_model"> | null>(null);
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/auth", replace: true });
  }, [loading, session, navigate]);

  const profile = useQuery({ queryKey: ["profile"], queryFn: getProfile, enabled: !!session });
  const usage = useQuery({ queryKey: ["usage"], queryFn: getUsage, enabled: !!session });

  useEffect(() => {
    if (profile.data && !form) {
      const { display_name, ai_name, ai_tone, ai_length, custom_instructions } = profile.data;
      setForm({ display_name, ai_name, ai_tone, ai_length, custom_instructions });
    }
  }, [profile.data, form]);

  const save = useMutation({
    mutationFn: async (patch: Partial<Profile>) => updateProfile(patch),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Paramètres enregistrés.");
    },
    onError: () => toast.error("Enregistrement impossible."),
  });

  const changePassword = async () => {
    if (password.length < 6) {
      toast.error("6 caractères minimum.");
      return;
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      toast.error(error.message);
      return;
    }
    setPassword("");
    toast.success("Mot de passe mis à jour.");
  };

  if (loading || !session || !profile.data || !form) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <Shimmer className="text-sm">Chargement de ton compte…</Shimmer>
      </main>
    );
  }

  const plan = PLANS[profile.data.plan];
  const used = usage.data ?? { messages: 0, chat_credits: 0, images: 0, uploads: 0 };

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="mb-8 flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/">
            <ArrowLeft />
            Retour au chat
          </Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link to="/plans">
            <Sparkles />
            Formules
          </Link>
        </Button>
      </div>

      <h1 className="font-display text-2xl font-semibold tracking-tight">Paramètres du compte</h1>
      <p className="mt-1 text-sm text-muted-foreground">{session.user.email}</p>

      <section className="mt-8 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-lg font-semibold">Formule {plan.name}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {plan.price} · {plan.priceNote}
        </p>

        <div className="mt-5 space-y-4">
          <QuotaBar label="Crédits de chat utilisés aujourd’hui" used={used.chat_credits} limit={plan.creditsPerDay} />
          <p className="text-xs text-muted-foreground">{plan.creditsPerDay === null ? "Crédits illimités" : `${Math.max(0, plan.creditsPerDay - used.chat_credits).toLocaleString("fr-FR")} crédits restants`}. Remise à zéro à 00 h UTC. Images et fichiers ne consomment pas ces crédits.</p>
          <QuotaBar label={profile.data.plan === "ultra" ? "Images HD aujourd’hui (standard illimité)" : "Images aujourd’hui"} used={used.images} limit={plan.imagesPerDay} />
          <QuotaBar
            label="Fichiers envoyés aujourd'hui"
            used={used.uploads}
            limit={plan.uploadsPerDay}
          />
        </div>

        <Button className="mt-5 w-full" asChild>
          <Link to="/plans">Changer de formule</Link>
        </Button>
      </section>

      <section className="mt-6 space-y-4 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-lg font-semibold">Profil</h2>
        <div className="space-y-2">
          <Label htmlFor="display_name">Nom affiché</Label>
          <Input
            id="display_name"
            value={form.display_name}
            onChange={(event) => setForm({ ...form, display_name: event.target.value })}
            placeholder="Ton prénom"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Nouveau mot de passe</Label>
          <div className="flex gap-2">
            <Input
              id="password"
              type="password"
              value={password}
              minLength={6}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
            />
            <Button variant="outline" onClick={changePassword} disabled={!password}>
              Mettre à jour
            </Button>
          </div>
        </div>
      </section>

      <section className="mt-6 space-y-4 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-lg font-semibold">Comment l'IA te parle</h2>

        <div className="space-y-2">
          <Label htmlFor="ai_name">Nom de l'assistant</Label>
          <Input
            id="ai_name"
            value={form.ai_name}
            onChange={(event) => setForm({ ...form, ai_name: event.target.value })}
            placeholder="Aurora"
          />
        </div>

        <div className="space-y-2">
          <Label>Ton</Label>
          <Select
            value={form.ai_tone}
            onValueChange={(value) => setForm({ ...form, ai_tone: value })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AI_TONES.map((tone) => (
                <SelectItem key={tone.id} value={tone.id}>
                  {tone.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Longueur des réponses</Label>
          <Select
            value={form.ai_length}
            onValueChange={(value) => setForm({ ...form, ai_length: value })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AI_LENGTHS.map((length) => (
                <SelectItem key={length.id} value={length.id}>
                  {length.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="custom_instructions">Instructions personnalisées</Label>
          <Textarea
            id="custom_instructions"
            rows={5}
            value={form.custom_instructions}
            onChange={(event) => setForm({ ...form, custom_instructions: event.target.value })}
            placeholder="Ex : tutoie-moi, réponds toujours en français, donne des exemples en TypeScript…"
          />
        </div>

        <Button className="w-full" onClick={() => save.mutate(form)} disabled={save.isPending}>
          Enregistrer
        </Button>
      </section>
    </main>
  );
}

function QuotaBar({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number | null;
}) {
  const value = limit === null ? 8 : Math.min(100, (used / limit) * 100);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground">
          {used.toLocaleString("fr-FR")} / {formatQuota(limit)}
        </span>
      </div>
      <Progress value={value} />
    </div>
  );
}
