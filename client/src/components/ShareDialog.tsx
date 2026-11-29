import { useEffect, useState } from "react";
import { Check, Copy, Link2, Loader2, Mail, MessageCircle, RefreshCw, Send, Share2 } from "lucide-react";
import type { Course } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export function shareUrl(token: string) {
  return `${window.location.origin}/#/s/${token}`;
}

export function ShareDialog({ course }: { course: Course }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = token ? shareUrl(token) : "";
  const message = `Voici mon cours « ${course.title} » sur CoursScribe : ${url}`;
  const canNative = typeof navigator !== "undefined" && typeof (navigator as any).share === "function";

  useEffect(() => {
    if (!open) return;
    setBusy(true);
    apiRequest("GET", `/api/courses/${course.id}/share`)
      .then((r) => r.json())
      .then((d) => setToken(d.token))
      .catch(() => {})
      .finally(() => setBusy(false));
  }, [open, course.id]);

  async function call(method: "POST" | "DELETE", body?: unknown) {
    setBusy(true);
    try {
      const r = await apiRequest(method, `/api/courses/${course.id}/share`, body);
      setToken((await r.json()).token);
    } catch (e: any) {
      toast({ title: "Partage impossible", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const el = document.getElementById("share-url") as HTMLInputElement | null;
      el?.select();
      document.execCommand("copy");
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function nativeShare() {
    try {
      await (navigator as any).share({ title: course.title, text: `Mon cours « ${course.title} » sur CoursScribe`, url });
    } catch {
      /* annulé */
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" data-testid="button-share">
          <Share2 className="mr-2 h-4 w-4" /> Partager
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Partager ce cours</DialogTitle>
          <DialogDescription>
            Toute personne qui a le lien peut lire les notes, la fiche et les exercices, sans compte. Elle ne voit ni la transcription ni tes pièces jointes, et ne peut rien modifier.
          </DialogDescription>
        </DialogHeader>

        {!token ? (
          <Button onClick={() => call("POST")} disabled={busy} data-testid="button-create-share">
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}
            Créer le lien de partage
          </Button>
        ) : (
          <div className="space-y-4">
            <div className="flex gap-2">
              <Input id="share-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} data-testid="input-share-url" />
              <Button onClick={copy} variant="outline" aria-label="Copier le lien" data-testid="button-copy-share">
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {canNative && (
                <Button variant="outline" onClick={nativeShare} className="col-span-2" data-testid="button-native-share">
                  <Share2 className="mr-2 h-4 w-4" /> Envoyer via une application
                </Button>
              )}
              <Button variant="outline" asChild>
                <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" data-testid="link-share-whatsapp">
                  <MessageCircle className="mr-2 h-4 w-4" /> WhatsApp
                </a>
              </Button>
              <Button variant="outline" asChild>
                <a href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`Mon cours « ${course.title} »`)}`} target="_blank" rel="noopener noreferrer" data-testid="link-share-telegram">
                  <Send className="mr-2 h-4 w-4" /> Telegram
                </a>
              </Button>
              <Button variant="outline" asChild className="col-span-2">
                <a href={`mailto:?subject=${encodeURIComponent(`Cours : ${course.title}`)}&body=${encodeURIComponent(message)}`} data-testid="link-share-mail">
                  <Mail className="mr-2 h-4 w-4" /> Par e-mail
                </a>
              </Button>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-3">
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => call("POST", { regenerate: true })} data-testid="button-regenerate-share">
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Nouveau lien
              </Button>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => call("DELETE")} className="text-[#8A0D1E] hover:bg-[#8A0D1E]/5" data-testid="button-disable-share">
                Désactiver le lien
              </Button>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">Un nouveau lien ou la désactivation coupe l'accès de l'ancien lien immédiatement.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
