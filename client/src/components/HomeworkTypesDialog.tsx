import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const HOMEWORK_TYPES = [
  { id: "qcm", label: "QCM", hint: "Une seule bonne réponse parmi quatre" },
  { id: "vrai_faux", label: "Vrai ou faux", hint: "Affirmations à valider" },
  { id: "ouverte", label: "Questions de cours", hint: "Réponses rédigées" },
  { id: "application", label: "Exercices d'application", hint: "Calculs et méthodes du cours" },
  { id: "cas_pratique", label: "Cas pratiques", hint: "Situations complètes avec données" },
];

export function HomeworkTypesDialog({ open, onConfirm, onCancel }: { open: boolean; onConfirm: (types: string[]) => void; onCancel: () => void }) {
  const [sel, setSel] = useState<string[]>(HOMEWORK_TYPES.map((t) => t.id));
  useEffect(() => {
    if (open) setSel(HOMEWORK_TYPES.map((t) => t.id));
  }, [open]);
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Quel type de devoir prévoit ton prof ?</DialogTitle>
          <DialogDescription>
            Coche ce que ton prof a annoncé : les exercices et l'examen blanc seront du même type. Sans précision, laisse tout coché ou choisis ce que tu préfères.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2" data-testid="homework-types">
          {HOMEWORK_TYPES.map((t) => (
            <label key={t.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 hover:bg-muted/50">
              <Checkbox checked={sel.includes(t.id)} onCheckedChange={() => toggle(t.id)} className="mt-0.5" data-testid={`checkbox-type-${t.id}`} />
              <span>
                <span className="block text-sm font-medium">{t.label}</span>
                <span className="block text-xs text-muted-foreground">{t.hint}</span>
              </span>
            </label>
          ))}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={() => setSel(HOMEWORK_TYPES.map((t) => t.id))} data-testid="button-types-all">
            Pas de précision : tout
          </Button>
          <Button onClick={() => onConfirm(sel)} disabled={!sel.length} data-testid="button-types-confirm">
            Générer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
