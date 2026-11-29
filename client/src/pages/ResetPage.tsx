import { useEffect, useState } from "react";
import { Loader2, KeyRound, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { apiRequest, queryClient, setAuthToken } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/PasswordInput";
import { ContactLink } from "@/components/ContactLink";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/AppShell";

export function resetTokenFromHash(): string | null {
  const m = window.location.hash.match(/^#\/reinitialiser\?(?:.*&)?token=([a-f0-9]+)/);
  return m ? m[1] : null;
}

export default function ResetPage({ token }: { token: string }) {
  const { setUser } = useAuth();
  const [valid, setValid] = useState<boolean | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiRequest("GET", `/api/auth/reset/check?token=${token}`)
      .then((r) => r.json())
      .then((d) => setValid(!!d.valid))
      .catch(() => setValid(false));
  }, [token]);

  function leave() {
    window.location.hash = "#/";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (pw !== pw2) return setError("Les deux mots de passe ne sont pas identiques.");
    setLoading(true);
    try {
      const data = await (await apiRequest("POST", "/api/auth/reset", { token, password: pw })).json();
      setAuthToken(data.token);
      queryClient.clear();
      window.location.hash = "#/";
      setUser(data.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-5 py-10">
      <div className="cs-blob pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#7D4FFE] opacity-20 blur-3xl" />
      <div className="cs-blob-2 pointer-events-none absolute -bottom-32 -left-10 h-72 w-72 rounded-full bg-[#FE277E] opacity-10 blur-3xl" />
      <div className="cs-page relative w-full max-w-sm">
        <BrandMark className="mb-8" />
        {valid === null ? (
          <p className="text-sm text-muted-foreground">Vérification du lien…</p>
        ) : !valid ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5" data-testid="reset-invalid">
            <ShieldAlert className="h-6 w-6 text-destructive" />
            <p className="mt-3 text-sm font-semibold">Ce lien n'est plus valable</p>
            <p className="mt-1 text-sm text-muted-foreground">Il a expiré ou il a déjà servi. Refais une demande depuis l'écran de connexion.</p>
            <Button className="mt-4" onClick={leave}>Retour à la connexion</Button>
          </div>
        ) : (
          <>
            <KeyRound className="h-6 w-6 text-primary" />
            <h2 className="mt-3 font-display text-xl font-bold">Choisis ton nouveau mot de passe</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">8 caractères minimum. Tu seras connecté directement ensuite.</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="npw">Nouveau mot de passe</Label>
                <PasswordInput id="npw" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required minLength={8} data-testid="input-new-password" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="npw2">Confirme le mot de passe</Label>
                <PasswordInput id="npw2" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" required minLength={8} data-testid="input-new-password2" />
              </div>
              {error && (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>
              )}
              <Button type="submit" className="w-full" size="lg" disabled={loading} data-testid="button-reset">
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Enregistrer et me connecter
              </Button>
            </form>
          </>
        )}
        <p className="mt-8 text-xs text-muted-foreground">
          Un problème avec ce lien ? Écris au support : <ContactLink subject="Mot de passe : besoin d'aide" />
        </p>
      </div>
    </div>
  );
}
