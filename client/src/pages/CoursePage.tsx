import { ExportDialog } from "@/components/ExportDialog";
import { ShareDialog } from "@/components/ShareDialog";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import {
  ArrowLeft,
  Brain,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Mic,
  RotateCcw,
  ClipboardList,
  Download,
  FileText,
  Globe2,
  GraduationCap,
  Loader2,
  NotebookPen,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  User2,
  Wand2,
  PenLine,
} from "lucide-react";
import type { Course, StudySet } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { apiRequest, audioUrl, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/useRecorder";
import { formatDate, StatusBadge } from "@/components/CourseCard";
import { NotesView, SheetView, ExercisesView, ExamView } from "@/components/StudyViews";
import { ClassExercisesView } from "@/components/ClassExercises";
import { useDocImport, DocImportProgress, docBlock, summarizeDocs } from "@/components/DocImport";
import { DOC_ACCEPT } from "@/lib/docImport";
import { autoAnalyze } from "./RecordPage";
import { HomeworkTypesDialog } from "@/components/HomeworkTypesDialog";

type Kind = "notes" | "class" | "sheet" | "exercises" | "exam";
const contentOf = (c: Course, k: Kind) => (k === "class" ? c.classExercises : c[k]);
type Tab = Kind | "transcript";

const TABS: { id: Tab; label: string; icon: any }[] = [
  { id: "notes", label: "Notes", icon: NotebookPen },
  { id: "sheet", label: "Fiche de révision", icon: Brain },
  { id: "class", label: "En classe", icon: PenLine },
  { id: "exercises", label: "Exercices", icon: ClipboardList },
  { id: "exam", label: "Examen blanc", icon: GraduationCap },
  { id: "transcript", label: "Transcription", icon: FileText },
];

const GEN_INFO: Record<Kind, { title: string; text: string; cta: string }> = {
  notes: {
    title: "Analyse du cours",
    text: "L'IA extrait l'essentiel : idée centrale, plan, définitions, formules, exemples et réponses utiles aux questions d'élèves. Les hésitations et digressions sont écartées.",
    cta: "Analyser le cours",
  },
  class: {
    title: "Exercices faits en classe",
    text: "Chaque exercice traité en cours, avec son énoncé et la correction du prof remise au propre.",
    cta: "Retrouver les exercices",
  },
  sheet: {
    title: "Fiche de révision approfondie",
    text: "Points incontournables, flashcards, erreurs à éviter, astuces de mémorisation et checklist avant l'examen.",
    cta: "Créer la fiche",
  },
  exercises: {
    title: "Exercices corrigés",
    text: "15 exercices progressifs sur le thème du cours : QCM, vrai/faux, questions de cours, applications et 4 cas pratiques chiffrés, avec corrigés détaillés vérifiés. Chaque nouvelle série propose des cas différents.",
    cta: "Générer une série d'exercices",
  },
  exam: {
    title: "Examen blanc noté sur 20",
    text: "Un sujet complet d'au moins 14 questions : QCM, questions de cours et cas pratiques sur le thème du cours, corrigés selon un barème. Chaque nouvel examen est différent du précédent.",
    cta: "Générer un examen blanc",
  },
};

export default function CoursePage({ id, publicView }: { id: number; publicView?: boolean }) {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { data: course, isLoading, error } = useQuery<Course>({ queryKey: ["/api/courses", id] });
  const [tab, setTab] = useState<Tab>("notes");
  const [pending, setPending] = useState<Set<Kind>>(new Set());
  const [genError, setGenError] = useState<Partial<Record<Kind, string>>>({});
  const [draft, setDraft] = useState<string | null>(null);
  const [savingText, setSavingText] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const autoRan = useRef(false);
  // Série affichée pour les exercices et les examens (null = la plus récente).
  const [picked, setPicked] = useState<{ exercises: number | null; exam: number | null }>({ exercises: null, exam: null });
  const [confirmSet, setConfirmSet] = useState<StudySet<unknown> | null>(null);

  const owner = !!course?.isOwner && !publicView;

  const [typesAsk, setTypesAsk] = useState<{ resolve: (t: string[] | null) => void } | null>(null);
  function askTypes() {
    return new Promise<string[] | null>((resolve) => setTypesAsk({ resolve }));
  }
  function answerTypes(t: string[] | null) {
    typesAsk?.resolve(t);
    setTypesAsk(null);
  }
  async function genSet(kind: Kind) {
    const t = await askTypes();
    if (t) generate(kind, t);
  }

  async function generate(kind: Kind, types?: string[]) {
    setPending((p) => new Set(p).add(kind));
    setGenError((e) => ({ ...e, [kind]: undefined }));
    try {
      const res = await apiRequest("POST", `/api/courses/${id}/generate/${kind}`, types ? { types } : undefined);
      const updated: Course = await res.json();
      queryClient.setQueryData(["/api/courses", id], updated);
      if (kind === "exercises" || kind === "exam") setPicked((p) => ({ ...p, [kind]: null }));
      queryClient.invalidateQueries({ queryKey: ["/api/courses"], exact: true });
      queryClient.invalidateQueries({ queryKey: ["/api/library"] });
    } catch (e: any) {
      setGenError((s) => ({ ...s, [kind]: e.message }));
    } finally {
      setPending((p) => {
        const n = new Set(p);
        n.delete(kind);
        return n;
      });
    }
  }

  const docs = useDocImport();
  const docNames = Array.from(new Set(Array.from((course?.transcript ?? "").matchAll(/^\[Document : (.+)\]$/gm), (m) => m[1])));
  async function addDocuments(files: File[]) {
    if (!files.length || !course) return;
    const { docs: list, note } = await docs.run(files, [course.subject, course.title].filter(Boolean).join(" — "), course.transcript);
    if (!list.length) return;
    // Relit le cours juste avant d'écrire, pour ne rien écraser
    const fresh: Course = await (await apiRequest("GET", `/api/courses/${course.id}`)).json();
    const transcript = (fresh.transcript.trim() ? fresh.transcript.trimEnd() + "\n\n" : "") + list.map(docBlock).join("\n\n");
    try {
      const r = await apiRequest("PATCH", `/api/courses/${course.id}`, { transcript });
      queryClient.setQueryData(["/api/courses", id], await r.json());
      queryClient.invalidateQueries({ queryKey: ["/api/courses"] });
      toast({
        title: list.length > 1 ? "Documents ajoutés au cours" : "Document ajouté au cours",
        description: `${summarizeDocs(list)} ${fresh.notes ? "Clique sur « Mettre à jour » pour en tenir compte dans les notes, la fiche, les exercices et l'examen." : "Lance l'analyse pour générer les notes."}${note ? ` ${note}` : ""}`,
      });
    } catch (e: any) {
      toast({ title: "Ajout impossible", description: e.message, variant: "destructive" });
    }
  }

  async function generateAll() {
    const lat0 = queryClient.getQueryData<Course>(["/api/courses", id]) ?? course;
    const needSets = !lat0?.exercises || !lat0?.exam;
    const types = needSets ? await askTypes() : [];
    if (!types) return;
    if (!course?.notes) await generate("notes");
    const latest = queryClient.getQueryData<Course>(["/api/courses", id]);
    if (!latest?.notes) return;
    if (!latest.classExercises) await generate("class");
    await Promise.all((["sheet", "exercises", "exam"] as Kind[]).filter((k) => !latest[k as "sheet"]).map((k) => generate(k, types)));
  }

  useEffect(() => {
    if (course && owner && autoAnalyze.id === id && !autoRan.current) {
      autoRan.current = true;
      autoAnalyze.id = null;
      generateAll();
    }
  }, [course, owner]);

  async function regenerateAll() {
    const types = await askTypes();
    if (!types) return;
    await generate("notes");
    const latest = queryClient.getQueryData<Course>(["/api/courses", id]);
    if (!latest?.notes || latest.analysisStale) return;
    await generate("class");
    await Promise.all((["sheet", "exercises", "exam"] as Kind[]).map((k) => generate(k, types)));
  }

  async function patch(data: Record<string, unknown>) {
    const res = await apiRequest("PATCH", `/api/courses/${id}`, data);
    const updated: Course = await res.json();
    queryClient.setQueryData(["/api/courses", id], updated);
    queryClient.invalidateQueries({ queryKey: ["/api/courses"], exact: true });
    queryClient.invalidateQueries({ queryKey: ["/api/library"] });
    return updated;
  }

  async function togglePublic(v: boolean) {
    try {
      await patch({ isPublic: v });
      toast({
        title: v ? "Cours publié" : "Cours retiré de la bibliothèque",
        description: v ? "Tous les utilisateurs de CoursScribe peuvent maintenant le consulter." : "Il n'est plus visible que par toi.",
      });
    } catch (e: any) {
      toast({ title: "Modification impossible", description: e.message, variant: "destructive" });
    }
  }

  async function saveTranscript() {
    if (draft === null) return;
    setSavingText(true);
    try {
      await patch({ transcript: draft });
      setDraft(null);
      toast({ title: "Transcription enregistrée", description: "Relance l'analyse pour mettre à jour les notes." });
    } catch (e: any) {
      toast({ title: "Enregistrement impossible", description: e.message, variant: "destructive" });
    } finally {
      setSavingText(false);
    }
  }

  async function remove() {
    try {
      await apiRequest("DELETE", `/api/courses/${id}`);
      queryClient.invalidateQueries({ queryKey: ["/api/courses"] });
      queryClient.invalidateQueries({ queryKey: ["/api/library"] });
      navigate("/");
    } catch (e: any) {
      toast({ title: "Suppression impossible", description: e.message, variant: "destructive" });
    }
  }

  if (isLoading)
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="h-40 animate-pulse rounded-2xl bg-muted/60" />
      </div>
    );
  if (error || !course)
    return (
      <div className="py-16 text-center">
        <p className="text-sm text-muted-foreground">{(error as Error)?.message || "Cours introuvable."}</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href={publicView ? "/library" : "/"}>Retour</Link>
        </Button>
      </div>
    );

  const words = course.transcript.trim() ? course.transcript.trim().split(/\s+/).length : 0;
  const anyPending = pending.size > 0;
  const missing = (["notes", "class", "sheet", "exercises", "exam"] as Kind[]).filter((k) => !contentOf(course, k));
  const setsOf = (k: "exercises" | "exam"): StudySet<any>[] => (k === "exam" ? course.examSets : course.exerciseSets) || [];
  const currentSet = (k: "exercises" | "exam") => {
    const sets = setsOf(k);
    return sets.find((x) => x.id === picked[k]) ?? sets.at(-1) ?? null;
  };
  const canGenerate = (k: Kind) => owner || k === "exercises" || k === "exam";

  async function deleteSet(set: StudySet<unknown>) {
    try {
      const res = await apiRequest("DELETE", `/api/courses/${id}/sets/${set.id}`);
      queryClient.setQueryData(["/api/courses", id], await res.json());
      setPicked({ exercises: null, exam: null });
      toast({ title: "Série supprimée" });
    } catch (e: any) {
      toast({ title: "Suppression impossible", description: e.message, variant: "destructive" });
    }
  }

  function SetBar({ k }: { k: "exercises" | "exam" }) {
    const sets = setsOf(k);
    const cur = currentSet(k);
    const label = k === "exam" ? "Examen" : "Série";
    const busy = pending.has(k);
    return (
      <div className="no-print mb-4 rounded-2xl border border-card-border bg-card p-3" data-testid={`setbar-${k}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            {sets.length} {k === "exam" ? (sets.length > 1 ? "examens blancs" : "examen blanc") : sets.length > 1 ? "séries d'exercices" : "série d'exercices"} sur ce cours
          </p>
          <div className="flex items-center gap-1">
            {cur && (cur.isMine || owner) && (
              <Button variant="ghost" size="sm" onClick={() => setConfirmSet(cur)} aria-label={`Supprimer ${label} ${cur.n}`} data-testid={`button-delete-set-${k}`}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
            {words >= 40 && (
              <Button size="sm" variant="secondary" onClick={() => genSet(k)} disabled={busy} data-testid={`button-new-set-${k}`}>
                {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
                {k === "exam" ? "Nouvel examen" : "Nouvelle série"}
              </Button>
            )}
          </div>
        </div>
        {sets.length > 1 && (
          <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
            {sets.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => setPicked((p) => ({ ...p, [k]: x.id }))}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1 text-xs transition-colors",
                  cur?.id === x.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground/80 hover:border-primary/50",
                )}
                title={`${x.isMine ? "Toi" : x.authorName} · ${formatDate(x.createdAt)}`}
                data-testid={`chip-set-${k}-${x.n}`}
              >
                {label} {x.n} · {x.isMine ? "toi" : x.authorName.split(" ")[0]}
              </button>
            ))}
          </div>
        )}
        {busy && (
          <p className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground" data-testid={`status-generating-${k}`}>
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" /> Nouvelle {k === "exam" ? "copie d'examen" : "série"} en préparation : génération puis vérification de chaque corrigé (1 à 3 minutes).
          </p>
        )}
        {genError[k] && (
          <p role="alert" className="mt-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {genError[k]}
          </p>
        )}
      </div>
    );
  }

  function renderTab() {
    if (!course) return null;
    if (tab === "transcript")
      return (
        <div className="rounded-2xl border border-card-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
            <span className="text-xs text-muted-foreground">{words.toLocaleString("fr-FR")} mots · texte brut du cours</span>
            {owner && draft !== null && (
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
                  Annuler
                </Button>
                <Button size="sm" onClick={saveTranscript} disabled={savingText} data-testid="button-save-transcript">
                  {savingText ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                  Enregistrer
                </Button>
              </div>
            )}
          </div>
          {owner ? (
            <Textarea
              value={draft ?? course.transcript}
              onChange={(e) => setDraft(e.target.value)}
              className="min-h-[480px] resize-y rounded-none border-0 px-5 py-4 text-base leading-7 md:text-[15px] shadow-none focus-visible:ring-0"
              data-testid="textarea-course-transcript"
            />
          ) : (
            <p className="whitespace-pre-line px-5 py-4 text-[15px] leading-7 text-foreground/85">{course.transcript || "Pas de transcription."}</p>
          )}
        </div>
      );

    const kind = tab as Kind;
    if (kind === "class")
      return (
        <ClassExercisesView
          course={course}
          owner={owner}
          pending={pending.has("class") || (pending.has("notes") && !course.notes)}
          error={genError.class}
          onGenerate={() => generate("class")}
        />
      );
    const content = contentOf(course, kind);
    const isSetKind = kind === "exercises" || kind === "exam";
    const isPending = (pending.has(kind) && !(isSetKind && content)) || (owner && kind !== "notes" && pending.has("notes") && !course.notes);
    if (isPending)
      return (
        <div className="flex flex-col items-center rounded-2xl border border-card-border bg-card px-6 py-16 text-center" data-testid={`status-generating-${kind}`}>
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-base font-semibold">{GEN_INFO[kind].title} en cours…</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {isSetKind
              ? "L'IA lit tout le cours, crée les exercices puis vérifie chaque corrigé. Cela prend 1 à 3 minutes."
              : "L'IA lit tout le cours. Cela prend généralement entre 20 secondes et 1 minute selon sa longueur."}
          </p>
        </div>
      );
    if (!content)
      return (
        <div className="rounded-2xl border border-dashed border-primary/30 bg-secondary/30 px-6 py-14 text-center">
          <span className="cs-float mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#7D4FFE] to-[#B05BFF] text-primary-foreground">
            <Sparkles className="h-5 w-5" />
          </span>
          <h3 className="mt-4 text-base font-semibold">{GEN_INFO[kind].title}</h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-muted-foreground">{GEN_INFO[kind].text}</p>
          {genError[kind] && (
            <p role="alert" className="mx-auto mt-4 max-w-md rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {genError[kind]}
            </p>
          )}
          {canGenerate(kind) ? (
            words < 40 ? (
              <p className="mt-5 text-sm text-muted-foreground">
                La transcription contient {words} mots : il en faut au moins 40.{owner ? " Complète-la dans l'onglet Transcription." : ""}
              </p>
            ) : (
              <Button className="mt-6" onClick={() => (kind === "exercises" || kind === "exam" ? genSet(kind) : generate(kind))} data-testid={`button-generate-${kind}`}>
                <Wand2 className="mr-2 h-4 w-4" /> {genError[kind] ? "Réessayer" : GEN_INFO[kind].cta}
              </Button>
            )
          ) : (
            <p className="mt-5 text-sm text-muted-foreground">L'auteur n'a pas encore généré ce contenu.</p>
          )}
        </div>
      );

    return (
      <div>
        {isSetKind && SetBar({ k: kind })}
        {owner && !isSetKind && (
          <div className="no-print mb-4 flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => generate(kind)} data-testid={`button-regenerate-${kind}`}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Régénérer
            </Button>
          </div>
        )}
        {kind === "notes" && course.notes && <NotesView notes={course.notes} />}
        {kind === "sheet" && course.sheet && <SheetView sheet={course.sheet} />}
        {kind === "exercises" && currentSet("exercises") && <ExercisesView key={currentSet("exercises")!.id} exercises={currentSet("exercises")!.data} />}
        {kind === "exercises" && !currentSet("exercises") && course.exercises && <ExercisesView exercises={course.exercises} />}
        {kind === "exam" && currentSet("exam") && <ExamView key={currentSet("exam")!.id} exam={currentSet("exam")!.data} courseId={course.id} setId={currentSet("exam")!.id} />}
        {kind === "exam" && !currentSet("exam") && course.exam && <ExamView exam={course.exam} courseId={course.id} />}
      </div>
    );
  }

  return (
    <div>
      <HomeworkTypesDialog open={!!typesAsk} onConfirm={answerTypes} onCancel={() => answerTypes(null)} />
      <Link
        href={publicView ? "/library" : "/"}
        className="no-print mb-5 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        data-testid="link-back"
      >
        <ArrowLeft className="h-4 w-4" /> {publicView ? "Bibliothèque" : "Mes cours"}
      </Link>

      <header className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {course.subject &&
              (owner && course.subjectId ? (
                <Link href={`/subject/${course.subjectId}`} className="font-semibold uppercase tracking-wider text-primary hover:underline" data-testid="link-subject">
                  {course.subject}
                </Link>
              ) : (
                <span className="font-semibold uppercase tracking-wider text-primary">{course.subject}</span>
              ))}
            {course.chapterNumber && <span className="font-semibold uppercase tracking-wider text-muted-foreground">· Chapitre {course.chapterNumber}</span>}
            {owner && <StatusBadge status={course.status} />}
            {course.level && <span className="rounded-md bg-muted px-2 py-0.5 text-muted-foreground">{course.level}</span>}
          </div>
          <h1 className="cs-title mt-1.5 break-anywhere font-display text-xl font-bold leading-tight" data-testid="text-course-title">
            {course.title}
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {!owner && (
              <span className="inline-flex items-center gap-1">
                <User2 className="h-3.5 w-3.5" /> {course.ownerName}
              </span>
            )}
            {!owner && (
              <span className="inline-flex items-center rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground" data-testid="badge-readonly">
                Lecture seule
              </span>
            )}
            <span>
              {formatDate(course.createdAt)}
              {course.sessions.length > 1 && formatDate(course.sessions[course.sessions.length - 1].startedAt) !== formatDate(course.createdAt)
                ? ` → ${formatDate(course.sessions[course.sessions.length - 1].startedAt)}`
                : ""}
            </span>
            {course.sessions.length > 1 && <span>{course.sessions.length} séances</span>}
            {course.durationSec > 0 && <span>{formatDuration(course.durationSec)} d'enregistrement</span>}
            <span>{words.toLocaleString("fr-FR")} mots</span>
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {owner && (
            <Button asChild data-testid="button-continue">
              <Link href={`/record/continue/${course.id}`}>
                <Mic className="mr-2 h-4 w-4" /> Continuer le cours
              </Link>
            </Button>
          )}
          {owner && (
            <Button variant="outline" asChild disabled={!!docs.state} data-testid="button-add-docs">
              <label className={cn("cursor-pointer", docs.state && "pointer-events-none opacity-50")}>
                <FileText className="mr-2 h-4 w-4" /> Ajouter des documents
                <input
                  type="file"
                  multiple
                  accept={DOC_ACCEPT}
                  className="sr-only"
                  onChange={(e) => {
                    const fs = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    addDocuments(fs);
                  }}
                  data-testid="input-add-docs"
                />
              </label>
            </Button>
          )}
          <ExportDialog course={course} exSet={currentSet("exercises")?.id} examSet={currentSet("exam")?.id} />
          {owner && <ShareDialog course={course} />}
          {owner && (
            <>
            <Button
              variant="outline"
              onClick={() => patch({ status: course.status === "termine" ? "en_cours" : "termine" })}
              data-testid="button-toggle-status"
              title={course.status === "termine" ? "Rouvrir ce chapitre" : "Marquer ce chapitre comme terminé"}
            >
              {course.status === "termine" ? <RotateCcw className="mr-2 h-4 w-4" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
              {course.status === "termine" ? "Rouvrir" : "Terminé"}
            </Button>
            <label
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2",
                course.isPublic ? "border-[#FE277E]/30 bg-[#FE277E]/5" : "border-border bg-card",
              )}
            >
              <Globe2 className={cn("h-4 w-4", course.isPublic ? "text-[#C3155D]" : "text-muted-foreground")} />
              <span className="text-sm font-medium">{course.isPublic ? "Publié" : "Publier"}</span>
              <Switch checked={course.isPublic} onCheckedChange={togglePublic} data-testid="switch-public" aria-label="Publier dans la bibliothèque" />
            </label>
            <Button variant="outline" size="icon" className="hidden sm:inline-flex" onClick={() => window.print()} aria-label="Imprimer" title="Imprimer ou enregistrer en PDF" data-testid="button-print">
              <Printer className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setConfirmDelete(true)}
              aria-label="Supprimer le cours"
              className="text-[#8A0D1E] hover:bg-[#8A0D1E]/5"
              data-testid="button-delete"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
            </>
          )}
        </div>
      </header>

      {owner && docNames.length > 0 && (
        <p className="no-print -mt-2 mb-6 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground" data-testid="list-docs">
          <FileText className="h-3.5 w-3.5 text-primary" />
          <span className="font-medium text-foreground">{docNames.length > 1 ? `${docNames.length} documents inclus :` : "Document inclus :"}</span>
          {docNames.map((n) => (
            <span key={n} className="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">
              {n}
            </span>
          ))}
        </p>
      )}

      {docs.state && (
        <div className="no-print mb-6">
          <DocImportProgress state={docs.state} onCancel={docs.cancel} />
        </div>
      )}

      {owner && course.analysisStale && course.notes && (
        <div className="no-print mb-6 flex flex-col gap-3 rounded-2xl border border-[#FE277E]/30 bg-[#FE277E]/5 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5" data-testid="banner-stale">
          <div>
            <p className="text-sm font-semibold text-[#8A0D1E]">Le cours a évolué depuis la dernière analyse</p>
            <p className="text-sm text-muted-foreground">De nouvelles séances ou de nouveaux documents ont été ajoutés. Mets à jour les notes, la fiche, les exercices et l'examen pour couvrir tout le chapitre.</p>
          </div>
          <Button onClick={regenerateAll} disabled={anyPending} className="shrink-0" data-testid="button-update-analysis">
            {anyPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            {anyPending ? "Mise à jour…" : "Mettre à jour"}
          </Button>
        </div>
      )}

      {owner && (course.sessions.length > 0 || course.hasAudio) && (
        <div className="no-print mb-6 rounded-2xl border border-card-border bg-card p-3">
          {course.sessions.length > 0 ? (
            <ul className="divide-y divide-border">
              {course.sessions.map((s) => (
                <li key={s.id} className="flex flex-col gap-2 py-2.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:gap-4" data-testid={`row-session-${s.idx}`}>
                  <div className="flex shrink-0 items-center gap-2.5 sm:w-56">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-secondary text-xs font-bold text-secondary-foreground">{s.idx}</span>
                    <div className="min-w-0 text-sm">
                      <p className="font-medium">
                        <CalendarDays className="mr-1 inline h-3.5 w-3.5 text-muted-foreground" />
                        {new Date(s.startedAt).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDuration(s.durationSec)} · {s.wordCount.toLocaleString("fr-FR")} mots
                      </p>
                    </div>
                  </div>
                  {s.hasAudio || (course.sessions.length === 1 && course.hasAudio) ? (
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <audio controls preload="none" src={s.hasAudio ? audioUrl(course.id, false, s.id) : audioUrl(course.id)} className="h-9 w-full min-w-0 flex-1" data-testid={`audio-session-${s.idx}`} />
                      <Button variant="ghost" size="icon" asChild>
                        <a href={s.hasAudio ? audioUrl(course.id, true, s.id) : audioUrl(course.id, true)} target="_blank" rel="noopener noreferrer" aria-label="Télécharger l'audio">
                          <Download className="h-4 w-4" />
                        </a>
                      </Button>
                    </div>
                  ) : (
                    <p className="flex-1 text-xs text-muted-foreground">Pas d'audio pour cette séance.</p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <audio controls preload="none" src={audioUrl(course.id)} className="h-10 w-full min-w-0 flex-1" data-testid="audio-player" />
              <Button variant="ghost" size="sm" asChild>
                <a href={audioUrl(course.id, true)} target="_blank" rel="noopener noreferrer" data-testid="link-download-audio">
                  <Download className="mr-1.5 h-4 w-4" /> Audio
                </a>
              </Button>
            </div>
          )}
        </div>
      )}

      {owner && missing.length > 0 && words >= 40 && (
        <div className="no-print mb-6 flex flex-col gap-3 rounded-2xl bg-[linear-gradient(110deg,#7D4FFE,#9466FF_45%,#B05BFF_70%,#7D4FFE)] bg-[length:220%_100%] p-4 text-primary-foreground shadow-[0_14px_34px_-16px_rgba(125,79,254,.8)] [animation:cs-gradient-pan_8s_ease-in-out_infinite] sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <p className="text-sm font-semibold">{anyPending ? "Génération en cours…" : "Tout préparer en un clic"}</p>
            <p className="text-sm text-white/80">
              {anyPending ? "Tu peux parcourir les onglets pendant ce temps." : "Notes, fiche de révision, exercices et examen blanc à partir de ce cours."}
            </p>
          </div>
          <Button variant="secondary" onClick={generateAll} disabled={anyPending} className="shrink-0" data-testid="button-generate-all">
            {anyPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
            {anyPending ? "En cours" : "Tout générer"}
          </Button>
        </div>
      )}

      <div className="no-print -mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="flex w-max min-w-full gap-1 border-b border-border">
          {TABS.map((t) => {
            const ready = t.id === "transcript" || !!contentOf(course, t.id as Kind);
            const busy = t.id !== "transcript" && pending.has(t.id as Kind);
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                data-testid={`tab-${t.id}`}
                className={cn(
                  "cs-tab -mb-px inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-t-lg border-b-2 px-3.5 py-2.5 text-sm font-medium",
                  tab === t.id ? "border-primary bg-secondary/50 text-foreground" : "border-transparent text-muted-foreground hover:bg-secondary/30 hover:text-foreground",
                )}
              >
                <t.icon className={cn("h-4 w-4", tab === t.id && "text-primary")} />
                {t.label}
                {busy ? (
                  <Loader2 className="h-3 w-3 animate-spin text-primary" />
                ) : (
                  t.id !== "transcript" && <span className={cn("h-1.5 w-1.5 rounded-full", ready ? "bg-primary" : "bg-border")} aria-hidden />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {renderTab()}

      {(() => {
        const i = course.siblings.findIndex((x) => x.id === course.id);
        if (i < 0 || course.siblings.length < 2) return null;
        const prev = course.siblings[i - 1];
        const next = course.siblings[i + 1];
        const base = publicView ? "/public/" : "/course/";
        return (
          <nav className="no-print mt-10 grid gap-3 border-t border-border pt-6 sm:grid-cols-2" aria-label="Chapitres">
            {prev ? (
              <Link href={`${base}${prev.id}`} className="group rounded-xl border border-card-border bg-card p-4 hover:border-primary/40" data-testid="link-prev-chapter">
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <ChevronLeft className="h-3.5 w-3.5" /> {prev.chapterNumber ? `Chapitre ${prev.chapterNumber}` : "Précédent"}
                </p>
                <p className="mt-1 truncate text-sm font-semibold group-hover:text-primary">{prev.title}</p>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link href={`${base}${next.id}`} className="group rounded-xl border border-card-border bg-card p-4 text-right hover:border-primary/40" data-testid="link-next-chapter">
                <p className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                  {next.chapterNumber ? `Chapitre ${next.chapterNumber}` : "Suivant"} <ChevronRight className="h-3.5 w-3.5" />
                </p>
                <p className="mt-1 truncate text-sm font-semibold group-hover:text-primary">{next.title}</p>
              </Link>
            )}
          </nav>
        );
      })()}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce cours ?</AlertDialogTitle>
            <AlertDialogDescription>
              La transcription, l'audio, les notes, la fiche, les exercices et l'examen seront définitivement supprimés
              {course.isPublic ? ", et le cours disparaîtra de la bibliothèque publique" : ""}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-[#8A0D1E] hover:bg-[#740b19]" data-testid="button-confirm-delete">
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmSet} onOpenChange={(o) => !o && setConfirmSet(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette série ?</AlertDialogTitle>
            <AlertDialogDescription>Elle disparaîtra pour toutes les personnes qui consultent ce cours. Les autres séries sont conservées.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmSet) deleteSet(confirmSet);
                setConfirmSet(null);
              }}
              className="bg-[#8A0D1E] hover:bg-[#740b19]"
              data-testid="button-confirm-delete-set"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
