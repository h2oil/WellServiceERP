import { Droplets } from "lucide-react";
import { COMPANY } from "@/lib/constants";
import { SignInButtons } from "./signin-buttons";

export const metadata = { title: "Sign in" };

export default function SignInPage({
  searchParams,
}: {
  searchParams: { error?: string; callbackUrl?: string };
}) {
  const googleEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
  const demoEnabled = process.env.ALLOW_DEMO_LOGIN === "true";

  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-900 p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center text-white">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600">
            <Droplets className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold">{COMPANY.name} ERP</h1>
          <p className="mt-1 text-sm text-ink-400">{COMPANY.tagline}</p>
        </div>

        <div className="card p-6">
          <SignInButtons
            googleEnabled={googleEnabled}
            demoEnabled={demoEnabled}
            error={searchParams.error}
            callbackUrl={searchParams.callbackUrl ?? "/dashboard"}
          />
          {!googleEnabled && !demoEnabled && (
            <p className="text-sm text-ink-500">
              No sign-in methods are configured. Set <code>GOOGLE_CLIENT_ID</code> /{" "}
              <code>GOOGLE_CLIENT_SECRET</code> or <code>ALLOW_DEMO_LOGIN=true</code> in your{" "}
              <code>.env</code> file.
            </p>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-ink-500">
          Quotes · Dispatch · Field Tickets · Invoicing · Equipment · Reports
        </p>
      </div>
    </main>
  );
}
