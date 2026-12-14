"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import Turnstile from "@/components/Turnstile";

// eslint-disable-next-line @next/next/no-img-element
const logo = <img src="/logo.png" alt="Cioffi's Meat Market & Deli" />;

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  useEffect(() => { supabase?.auth.getSession().then(({ data }) => { if (data.session) router.replace("/store-ops"); }); }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!turnstileToken) {
      setError("Please complete the security check before logging in.");
      return;
    }
    setBusy(true); setError("");
    try { await signIn(username, password, turnstileToken); router.replace("/store-ops"); }
    catch (err) {
      console.error("Sign-in failed:", err);
      setError((err as { code?: string })?.code === "invalid_credentials" ? "Incorrect email, username or password." : "Couldn’t sign in. Please check the connection and try again.");
      setTurnstileResetKey((key) => key + 1);
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-main">
        {supabase ? (
          <form className="login-card" onSubmit={submit}>
            {logo}
            <h1>Log in to Store Operations</h1>
            <label><span>Email or username</span><input required autoFocus inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} /></label>
            <label><span>Password</span><input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            <Turnstile onToken={setTurnstileToken} resetKey={turnstileResetKey} />
            {error && <p className="login-error" role="alert">{error}</p>}
            <button className="submit" disabled={busy || !turnstileToken}>{busy ? "Logging in…" : "Log in"}</button>
            <p className="login-help">Need an account? Ask a manager to set one up.</p>
          </form>
        ) : (
          <div className="login-card">
            {logo}
            <h1>Demo mode</h1>
            <p className="login-help">Logging in is turned off. <Link className="text-link" href="/store-ops">Go to the app</Link></p>
          </div>
        )}
      </div>
      <div className="login-photo" aria-hidden="true" />
    </main>
  );
}
