import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ClipboardList, GraduationCap, Loader2, NotebookPen } from "lucide-react";
import type { Course } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { NotesView, SheetView, ExercisesView } from "@/components/StudyViews";
import { cn } from "@/lib/utils";

type Tab = "notes" | "sheet" | "exercises";

export function sharedTokenFromHash() {
  const m = window.location.hash.match(/^#\/s\/([A-Za-z0-9_-]{16,64})/);
  return m ? m[1] : null;
}

export default function SharedPage({ token }: { token: string }) {
  const { data: course, isLoading, error } = useQuery<Course>({
    queryKey: ["/api/shared", token],
    queryFn: async () => {
      const r = await fetch(`/api/shared/${token}`);
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || "Lien invalide ou désactivé.");
      return r.json();
    },
    retry: false,
  });
  const [tab, setTab] = useState<Tab | null>(null);

  const goHome = () => {
    window.location.hash = "#/";
  };

  if (isLoading)
    return (
      <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  if (error || !course)
    return (
      <div className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <p className="font-display text-xl font-bold">Ce lien n'est plus actif</p>
          <p className="mt-2 text-sm text-muted-foreground">{(error as Error)?.message ?? "Le cours n'est plus partagé."}</p>
          <Button className="mt-5" onClick={goHome}>Découvrir CoursScribe</Button>
        </div>
      </div>
    );

  const latestExercises = [...(course.exerciseSets ?? [])].sort((a, b) => b.n - a.n)[0]?.data ?? course.exercises;
  const tabs: { id: Tab; label: string; icon: typeof BookOpen; ok: boolean }[] = [
    { id: "notes", label: "Notes", icon: NotebookPen, ok: !!course.notes },
    { id: "sheet", label: "Fiche de révision", icon: ClipboardList, ok: !!course.sheet },
    { id: "exercises", label: "Exercices", icon: GraduationCap, ok: !!latestExercises },
  ];
  const available = tabs.filter((t) => t.ok);
  const current: Tab | null = tab && available.some((t) => t.id === tab) ? tab : available[0]?.id ?? null;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <span className="font-display text-lg font-extrabold text-primary">CoursScribe</span>
          <Button size="sm" onClick={goHome} data-testid="button-shared-signup">
            Créer mon compte
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8" data-testid="view-shared">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
          {[course.subject, course.level].filter(Boolean).join(" · ") || "Cours partagé"}
        </p>
        <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl" data-testid="text-shared-title">
          {course.title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Partagé par {course.ownerName}, en lecture seule.</p>

        {available.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Ce cours n'a pas encore de notes, de fiche ni d'exercices à afficher.
          </p>
        ) : (
          <>
            <div className="mt-6 flex flex-wrap gap-2">
              {available.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  data-testid={`shared-tab-${t.id}`}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium",
                    current === t.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  <t.icon className="h-4 w-4" /> {t.label}
                </button>
              ))}
            </div>
            <div className="mt-6">
              {current === "notes" && course.notes && <NotesView notes={course.notes} />}
              {current === "sheet" && course.sheet && <SheetView sheet={course.sheet} />}
              {current === "exercises" && latestExercises && <ExercisesView exercises={latestExercises} />}
            </div>
          </>
        )}

        <div className="mt-10 rounded-2xl bg-[#1A1033] p-6 text-white sm:p-8">
          <p className="font-display text-xl font-bold">Tu écoutes. CoursScribe rédige.</p>
          <p className="mt-1 text-sm text-white/70">Enregistre ton cours et obtiens tes notes, ta fiche, tes exercices et ton examen blanc. 1 h gratuite pour commencer.</p>
          <Button className="mt-4" onClick={goHome}>Essayer gratuitement</Button>
        </div>
      </main>
    </div>
  );
}
