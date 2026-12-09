import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reset-password")({
  component: ResetPasswordPage,
  head: () => ({ meta: [
    { title: "Reset password — StudyBuddy" },
    { name: "description", content: "Set a new password for your StudyBuddy account using your email recovery link." },
    { property: "og:title", content: "Reset password — StudyBuddy" },
    { property: "og:description", content: "Securely reset your StudyBuddy account password." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});

function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    async function verifyRecovery() {
      try {
        const { data, error: authError } = await supabase.auth.getUser();
        if (!active) return;
        setReady(!authError && Boolean(data.user));
        setChecking(false);
      } catch {
        if (active) setChecking(false);
      }
    }
    // A normal signed-in session is not a password-recovery link.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") void verifyRecovery();
    });
    if (hash.get("type") === "recovery" && !hash.has("error")) void verifyRecovery();
    else setChecking(false);
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    setError(null);
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirmation) return setError("Passwords don't match.");
    setBusy(true);
    try {
      // Recovery sessions do not require the forgotten current password.
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) return setError(updateError.message);
      setDone(true);
      setPassword("");
      setConfirmation("");
      await supabase.auth.signOut();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const inputClass = "mt-1 w-full rounded-md border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <h1 className="mb-8 text-center text-3xl font-bold text-primary">StudyBuddy</h1>
        <section className="rounded-lg border bg-card p-6 text-card-foreground shadow-sm sm:p-8">
          <h2 className="text-2xl font-bold">Reset password</h2>
          {checking ? <p role="status" className="mt-4 text-muted-foreground">Checking your reset link…</p>
            : done ? <p role="status" className="mt-4 text-primary">Your password has been changed. Sign in with your new password.</p>
            : !ready ? <p role="alert" className="mt-4 text-muted-foreground">This reset link is invalid or expired. Request a new link from the sign-in page.</p>
            : <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="new-password" className="text-sm font-medium">New password</label>
                <input id="new-password" type="password" autoComplete="new-password" required minLength={8}
                  value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="confirm-new-password" className="text-sm font-medium">Confirm new password</label>
                <input id="confirm-new-password" type="password" autoComplete="new-password" required
                  value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className={inputClass} />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={busy} className="w-full">
                {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
                {busy ? "Saving…" : "Save new password"}
              </Button>
            </form>}
          <Button asChild variant="link" className="mt-4 w-full"><Link to="/auth">Back to sign in</Link></Button>
        </section>
      </div>
    </main>
  );
}