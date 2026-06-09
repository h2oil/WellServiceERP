"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";

const ERROR_MESSAGES: Record<string, string> = {
  CredentialsSignin: "Invalid email or password.",
  AccessDenied: "This account is not permitted to sign in.",
  OAuthAccountNotLinked: "This email is already linked to a different sign-in method.",
  default: "Sign-in failed. Please try again.",
};

export function SignInButtons({
  googleEnabled,
  demoEnabled,
  error,
  callbackUrl,
}: {
  googleEnabled: boolean;
  demoEnabled: boolean;
  error?: string;
  callbackUrl: string;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-md border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-700">
          {ERROR_MESSAGES[error] ?? ERROR_MESSAGES.default}
        </div>
      )}

      {googleEnabled && (
        <button
          type="button"
          onClick={() => signIn("google", { callbackUrl })}
          className="btn-secondary w-full py-2.5"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.43.34-2.1V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.07.56 4.21 1.65l3.16-3.16A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
            />
          </svg>
          Sign in with Google
        </button>
      )}

      {googleEnabled && demoEnabled && (
        <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-ink-400">
          <div className="h-px flex-1 bg-ink-200" />
          or
          <div className="h-px flex-1 bg-ink-200" />
        </div>
      )}

      {demoEnabled && (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmitting(true);
            await signIn("demo", { email, password, callbackUrl });
            setSubmitting(false);
          }}
        >
          <div>
            <label className="label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              className="input"
              placeholder="admin@h2oil.co.uk"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              className="input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
            {submitting ? "Signing in…" : "Sign in"}
          </button>
          <p className="text-center text-xs text-ink-400">
            Demo accounts are created by <code>npm run db:seed</code> (password:{" "}
            <code>h2oil-demo</code>).
          </p>
        </form>
      )}
    </div>
  );
}
